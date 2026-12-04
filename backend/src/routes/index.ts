import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { AuthController } from '../controllers/authController.ts';
import { CustomerController } from '../controllers/customerController.ts';
import {
  AdminController,
  ProviderController,
  SupportController,
} from '../controllers/operationsController.ts';
import { requireRole } from '../middlewares/auth.ts';
import { createRateLimiter } from '../middlewares/security.ts';

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export interface RouteControllers {
  auth: AuthController;
  customer: CustomerController;
  provider: ProviderController;
  support: SupportController;
  admin: AdminController;
  authenticate: RequestHandler;
  healthCheck: RequestHandler;
}

export function createApiRouter(c: RouteControllers): Router {
  const router = Router();

  const authRateLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });
  const publicRateLimit = createRateLimiter({ windowMs: 60 * 1000, max: 120, keyPrefix: 'pub' });

  // Health
  router.get('/health', asyncHandler(c.healthCheck));

  // Auth
  router.post('/auth/register', authRateLimit, asyncHandler(c.auth.register));
  router.post('/auth/register-provider', authRateLimit, asyncHandler(c.auth.registerProvider));
  router.post('/auth/login', authRateLimit, asyncHandler(c.auth.login));
  router.post('/auth/refresh', authRateLimit, asyncHandler(c.auth.refresh));
  router.post('/auth/logout', asyncHandler(c.auth.logout));
  router.post('/auth/forgot-password', authRateLimit, asyncHandler(c.auth.forgotPassword));
  router.post('/auth/reset-password', authRateLimit, asyncHandler(c.auth.resetPassword));

  // Public Discovery
  router.get('/listings', publicRateLimit, asyncHandler(c.customer.searchListings));
  router.get('/listings/:id', publicRateLimit, asyncHandler(c.customer.getListingDetail));
  router.get('/listings/:id/reviews', publicRateLimit, asyncHandler(c.customer.listReviews));

  // Webhooks (HMAC signature auth, no JWT)
  router.post('/webhooks/payments', asyncHandler(c.customer.paymentWebhook));

  // Authenticated User Profile
  router.get('/users/me', c.authenticate, asyncHandler(c.customer.getMe));
  router.patch('/users/me', c.authenticate, asyncHandler(c.customer.updateMe));

  // Customer Vehicles, Bookings, Payments, Reviews
  router.get('/vehicles', c.authenticate, requireRole('customer'), asyncHandler(c.customer.listVehicles));
  router.post('/vehicles', c.authenticate, requireRole('customer'), asyncHandler(c.customer.addVehicle));
  router.delete('/vehicles/:id', c.authenticate, requireRole('customer'), asyncHandler(c.customer.deleteVehicle));

  router.post('/listings/:id/reviews', c.authenticate, requireRole('customer'), asyncHandler(c.customer.addReview));

  router.get('/bookings', c.authenticate, requireRole('customer'), asyncHandler(c.customer.listBookings));
  router.get('/bookings/:id', c.authenticate, requireRole('customer'), asyncHandler(c.customer.getBooking));
  router.post('/bookings/holds', c.authenticate, requireRole('customer'), asyncHandler(c.customer.createHold));
  router.post('/bookings/:id/cancel', c.authenticate, requireRole('customer'), asyncHandler(c.customer.cancelBooking));

  router.post('/payments/checkout', c.authenticate, requireRole('customer'), asyncHandler(c.customer.checkoutPayment));

  // Support Cases (any authenticated user)
  router.get('/support-cases', c.authenticate, asyncHandler(c.support.listCases));
  router.post('/support-cases', c.authenticate, asyncHandler(c.support.createCase));

  // Provider Portal (strict tenant scope)
  router.get('/provider/profile', c.authenticate, requireRole('provider'), asyncHandler(c.provider.getProfile));
  router.get('/provider/listings', c.authenticate, requireRole('provider'), asyncHandler(c.provider.listListings));
  router.post('/provider/listings', c.authenticate, requireRole('provider'), asyncHandler(c.provider.createListing));
  router.patch('/provider/listings/:id', c.authenticate, requireRole('provider'), asyncHandler(c.provider.updateListing));
  router.get('/provider/blocks', c.authenticate, requireRole('provider'), asyncHandler(c.provider.listBlocks));
  router.post('/provider/blocks', c.authenticate, requireRole('provider'), asyncHandler(c.provider.createBlock));
  router.delete('/provider/blocks/:id', c.authenticate, requireRole('provider'), asyncHandler(c.provider.deleteBlock));
  router.get('/provider/bookings', c.authenticate, requireRole('provider'), asyncHandler(c.provider.listBookings));
  router.patch(
    '/provider/bookings/:id/status',
    c.authenticate,
    requireRole('provider'),
    asyncHandler(c.provider.updateBookingStatus)
  );

  // Admin Console (platform-wide, audited)
  router.get('/admin/overview', c.authenticate, requireRole('admin'), asyncHandler(c.admin.getOverview));
  router.get('/admin/search', c.authenticate, requireRole('admin'), asyncHandler(c.admin.search));
  router.post('/admin/providers/:id/review', c.authenticate, requireRole('admin'), asyncHandler(c.admin.reviewProvider));
  router.post('/admin/listings/:id/review', c.authenticate, requireRole('admin'), asyncHandler(c.admin.reviewListing));
  router.post(
    '/admin/listings/:id/suspension',
    c.authenticate,
    requireRole('admin'),
    asyncHandler(c.admin.toggleListingSuspension)
  );
  router.post(
    '/admin/users/:id/suspension',
    c.authenticate,
    requireRole('admin'),
    asyncHandler(c.admin.toggleUserSuspension)
  );
  router.post(
    '/admin/support-cases/:id/resolve',
    c.authenticate,
    requireRole('admin'),
    asyncHandler(c.admin.resolveSupportCase)
  );
  router.post(
    '/admin/bookings/:id/reconcile',
    c.authenticate,
    requireRole('admin'),
    asyncHandler(c.admin.reconcileBooking)
  );
  router.get('/admin/audit-events', c.authenticate, requireRole('admin'), asyncHandler(c.admin.listAuditEvents));

  return router;
}

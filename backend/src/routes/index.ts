import { Router } from 'express';
import { AuthController } from '../controllers/authController.ts';
import { CustomerController } from '../controllers/customerController.ts';
import {
  AdminController,
  ProviderController,
  SupportController,
} from '../controllers/operationsController.ts';
import { requireRole } from '../middlewares/auth.ts';
import { createRateLimiter } from '../middlewares/security.ts';

export interface RouteControllers {
  auth: AuthController;
  customer: CustomerController;
  provider: ProviderController;
  support: SupportController;
  admin: AdminController;
  authenticate: ReturnType<typeof import('../middlewares/auth.ts').createAuthenticateMiddleware>;
  healthCheck: (req: import('express').Request, res: import('express').Response) => void;
}

export function createApiRouter(c: RouteControllers): Router {
  const router = Router();

  const authRateLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });
  const publicRateLimit = createRateLimiter({ windowMs: 60 * 1000, max: 120, keyPrefix: 'pub' });

  // Health
  router.get('/health', c.healthCheck);

  // Auth
  router.post('/auth/register', authRateLimit, c.auth.register);
  router.post('/auth/register-provider', authRateLimit, c.auth.registerProvider);
  router.post('/auth/login', authRateLimit, c.auth.login);
  router.post('/auth/refresh', authRateLimit, c.auth.refresh);
  router.post('/auth/logout', c.auth.logout);
  router.post('/auth/forgot-password', authRateLimit, c.auth.forgotPassword);
  router.post('/auth/reset-password', authRateLimit, c.auth.resetPassword);

  // Public Discovery
  router.get('/listings', publicRateLimit, c.customer.searchListings);
  router.get('/listings/:id', publicRateLimit, c.customer.getListingDetail);
  router.get('/listings/:id/reviews', publicRateLimit, c.customer.listReviews);

  // Webhooks (HMAC signature auth, no JWT)
  router.post('/webhooks/payments', c.customer.paymentWebhook);

  // Authenticated User Profile
  router.get('/users/me', c.authenticate, c.customer.getMe);
  router.patch('/users/me', c.authenticate, c.customer.updateMe);

  // Customer Vehicles, Bookings, Payments, Reviews
  router.get('/vehicles', c.authenticate, requireRole('customer'), c.customer.listVehicles);
  router.post('/vehicles', c.authenticate, requireRole('customer'), c.customer.addVehicle);
  router.delete('/vehicles/:id', c.authenticate, requireRole('customer'), c.customer.deleteVehicle);

  router.post('/listings/:id/reviews', c.authenticate, requireRole('customer'), c.customer.addReview);

  router.get('/bookings', c.authenticate, requireRole('customer'), c.customer.listBookings);
  router.get('/bookings/:id', c.authenticate, requireRole('customer'), c.customer.getBooking);
  router.post('/bookings/holds', c.authenticate, requireRole('customer'), c.customer.createHold);
  router.post('/bookings/:id/cancel', c.authenticate, requireRole('customer'), c.customer.cancelBooking);

  router.post('/payments/checkout', c.authenticate, requireRole('customer'), c.customer.checkoutPayment);

  // Support Cases (any authenticated user)
  router.get('/support-cases', c.authenticate, c.support.listCases);
  router.post('/support-cases', c.authenticate, c.support.createCase);

  // Provider Portal (strict tenant scope)
  router.get('/provider/profile', c.authenticate, requireRole('provider'), c.provider.getProfile);
  router.get('/provider/listings', c.authenticate, requireRole('provider'), c.provider.listListings);
  router.post('/provider/listings', c.authenticate, requireRole('provider'), c.provider.createListing);
  router.patch('/provider/listings/:id', c.authenticate, requireRole('provider'), c.provider.updateListing);
  router.get('/provider/blocks', c.authenticate, requireRole('provider'), c.provider.listBlocks);
  router.post('/provider/blocks', c.authenticate, requireRole('provider'), c.provider.createBlock);
  router.delete('/provider/blocks/:id', c.authenticate, requireRole('provider'), c.provider.deleteBlock);
  router.get('/provider/bookings', c.authenticate, requireRole('provider'), c.provider.listBookings);
  router.patch(
    '/provider/bookings/:id/status',
    c.authenticate,
    requireRole('provider'),
    c.provider.updateBookingStatus
  );

  // Admin Console (platform-wide, audited)
  router.get('/admin/overview', c.authenticate, requireRole('admin'), c.admin.getOverview);
  router.get('/admin/search', c.authenticate, requireRole('admin'), c.admin.search);
  router.post('/admin/providers/:id/review', c.authenticate, requireRole('admin'), c.admin.reviewProvider);
  router.post('/admin/listings/:id/review', c.authenticate, requireRole('admin'), c.admin.reviewListing);
  router.post(
    '/admin/listings/:id/suspension',
    c.authenticate,
    requireRole('admin'),
    c.admin.toggleListingSuspension
  );
  router.post(
    '/admin/users/:id/suspension',
    c.authenticate,
    requireRole('admin'),
    c.admin.toggleUserSuspension
  );
  router.post(
    '/admin/support-cases/:id/resolve',
    c.authenticate,
    requireRole('admin'),
    c.admin.resolveSupportCase
  );
  router.post(
    '/admin/bookings/:id/reconcile',
    c.authenticate,
    requireRole('admin'),
    c.admin.reconcileBooking
  );
  router.get('/admin/audit-events', c.authenticate, requireRole('admin'), c.admin.listAuditEvents);

  return router;
}

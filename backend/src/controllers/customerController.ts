import { Request, Response } from 'express';
import { BookingService } from '../services/bookingService.ts';
import { PaymentService } from '../services/paymentService.ts';
import { SearchService } from '../services/searchService.ts';
import { UserService } from '../services/userService.ts';
import {
  validateAddVehicle,
  validateCheckoutPayment,
  validateCreateHold,
  validateReview,
  validateUpdateProfile,
} from '../validators/schemas.ts';

export class CustomerController {
  constructor(
    private readonly userService: UserService,
    private readonly searchService: SearchService,
    private readonly bookingService: BookingService,
    private readonly paymentService: PaymentService
  ) {}

  getMe = (req: Request, res: Response): void => {
    const data = this.userService.getMe(req.auth!);
    res.status(200).json({ success: true, data });
  };

  updateMe = (req: Request, res: Response): void => {
    const { name, phone } = validateUpdateProfile(req.body);
    const user = this.userService.updateProfile(req.auth!, name, phone);
    res.status(200).json({ success: true, data: { user } });
  };

  listVehicles = (req: Request, res: Response): void => {
    const vehicles = this.userService.listVehicles(req.auth!);
    res.status(200).json({ success: true, data: { vehicles } });
  };

  addVehicle = (req: Request, res: Response): void => {
    const payload = validateAddVehicle(req.body);
    const vehicle = this.userService.addVehicle(req.auth!, payload);
    res.status(201).json({ success: true, data: { vehicle } });
  };

  deleteVehicle = (req: Request, res: Response): void => {
    this.userService.removeVehicle(req.auth!, String(req.params.id));
    res.status(204).end();
  };

  searchListings = (req: Request, res: Response): void => {
    const q = req.query;
    const maxPrice = q.maxPriceInr ? Number(q.maxPriceInr) : undefined;
    const allListings = this.searchService.searchListings({
      query: typeof q.query === 'string' ? q.query : undefined,
      area: typeof q.area === 'string' ? q.area : undefined,
      arrivalIso: typeof q.arrivalIso === 'string' ? q.arrivalIso : undefined,
      departureIso: typeof q.departureIso === 'string' ? q.departureIso : undefined,
      vehicleType:
        q.vehicleType === 'two_wheeler' || q.vehicleType === 'sedan' || q.vehicleType === 'suv'
          ? q.vehicleType
          : undefined,
      maxPriceInr: Number.isFinite(maxPrice) ? maxPrice : undefined,
      onlyCovered: q.onlyCovered === 'true',
      sortBy:
        q.sortBy === 'price_asc' || q.sortBy === 'distance_asc' ? q.sortBy : 'recommended',
    });

    const page = q.page ? Math.max(1, Math.floor(Number(q.page) || 1)) : 1;
    const limit = q.limit ? Math.min(100, Math.max(1, Math.floor(Number(q.limit) || 20))) : allListings.length || 20;
    const start = (page - 1) * limit;
    const listings = q.page || q.limit ? allListings.slice(start, start + limit) : allListings;

    res.status(200).json({
      success: true,
      data: {
        listings,
        pagination: {
          page,
          limit,
          total: allListings.length,
          totalPages: Math.max(1, Math.ceil(allListings.length / limit)),
        },
      },
    });
  };

  getListingDetail = (req: Request, res: Response): void => {
    const arrivalIso = typeof req.query.arrivalIso === 'string' ? req.query.arrivalIso : undefined;
    const departureIso = typeof req.query.departureIso === 'string' ? req.query.departureIso : undefined;
    const data = this.searchService.getListingDetail(
      String(req.params.id),
      arrivalIso,
      departureIso
    );
    res.status(200).json({ success: true, data });
  };

  listReviews = (req: Request, res: Response): void => {
    const reviews = this.searchService.listReviews(String(req.params.id));
    res.status(200).json({ success: true, data: { reviews } });
  };

  addReview = (req: Request, res: Response): void => {
    const payload = validateReview(req.body);
    const review = this.searchService.addReview(req.auth!, String(req.params.id), payload);
    res.status(201).json({ success: true, data: { review } });
  };

  listBookings = (req: Request, res: Response): void => {
    const bookings = this.bookingService.listMyBookings(req.auth!);
    res.status(200).json({ success: true, data: { bookings } });
  };

  getBooking = (req: Request, res: Response): void => {
    const booking = this.bookingService.getMyBooking(req.auth!, String(req.params.id));
    res.status(200).json({ success: true, data: { booking } });
  };

  createHold = (req: Request, res: Response): void => {
    const body = validateCreateHold(req.body);
    const headerKey = req.header('idempotency-key');
    const result = this.bookingService.createHoldBooking(req.auth!, {
      ...body,
      idempotencyKey: body.idempotencyKey || headerKey || undefined,
    });
    res.status(result.replayed ? 200 : 201).json({
      success: true,
      data: { booking: result.booking, replayed: result.replayed },
    });
  };

  cancelBooking = (req: Request, res: Response): void => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    const booking = this.bookingService.cancelBooking(req.auth!, String(req.params.id), reason);
    res.status(200).json({ success: true, data: { booking } });
  };

  checkoutPayment = (req: Request, res: Response): void => {
    const body = validateCheckoutPayment(req.body);
    const result = this.paymentService.processCheckout(req.auth!, body);
    const statusCode = result.booking.status === 'payment_failed' ? 402 : 200;
    res.status(statusCode).json({
      success: statusCode === 200,
      ...(result.outcomeMessage ? { message: result.outcomeMessage } : {}),
      data: { booking: result.booking, payment: result.payment },
    });
  };

  paymentWebhook = (req: Request, res: Response): void => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signature = req.header('x-parkease-signature');
    const result = this.paymentService.handleWebhook({
      rawBody,
      signatureHeader: signature,
      correlationId: req.correlationId,
    });
    res.status(200).json({ success: true, data: result });
  };
}

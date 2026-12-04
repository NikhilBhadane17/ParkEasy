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

  getMe = async (req: Request, res: Response): Promise<void> => {
    const data = await this.userService.getMe(req.auth!);
    res.status(200).json({ success: true, data });
  };

  updateMe = async (req: Request, res: Response): Promise<void> => {
    const { name, phone } = validateUpdateProfile(req.body);
    const user = await this.userService.updateProfile(req.auth!, name, phone);
    res.status(200).json({ success: true, data: { user } });
  };

  listVehicles = async (req: Request, res: Response): Promise<void> => {
    const vehicles = await this.userService.listVehicles(req.auth!);
    res.status(200).json({ success: true, data: { vehicles } });
  };

  addVehicle = async (req: Request, res: Response): Promise<void> => {
    const payload = validateAddVehicle(req.body);
    const vehicle = await this.userService.addVehicle(req.auth!, payload);
    res.status(201).json({ success: true, data: { vehicle } });
  };

  deleteVehicle = async (req: Request, res: Response): Promise<void> => {
    await this.userService.removeVehicle(req.auth!, String(req.params.id));
    res.status(204).end();
  };

  searchListings = async (req: Request, res: Response): Promise<void> => {
    const q = req.query;
    const maxPrice = q.maxPriceInr ? Number(q.maxPriceInr) : undefined;
    const allListings = await this.searchService.searchListings({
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
    const limit = q.limit
      ? Math.min(100, Math.max(1, Math.floor(Number(q.limit) || 20)))
      : allListings.length || 20;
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

  getListingDetail = async (req: Request, res: Response): Promise<void> => {
    const arrivalIso = typeof req.query.arrivalIso === 'string' ? req.query.arrivalIso : undefined;
    const departureIso = typeof req.query.departureIso === 'string' ? req.query.departureIso : undefined;
    const data = await this.searchService.getListingDetail(
      String(req.params.id),
      arrivalIso,
      departureIso
    );
    res.status(200).json({ success: true, data });
  };

  listReviews = async (req: Request, res: Response): Promise<void> => {
    const reviews = await this.searchService.listReviews(String(req.params.id));
    res.status(200).json({ success: true, data: { reviews } });
  };

  addReview = async (req: Request, res: Response): Promise<void> => {
    const payload = validateReview(req.body);
    const review = await this.searchService.addReview(req.auth!, String(req.params.id), payload);
    res.status(201).json({ success: true, data: { review } });
  };

  listBookings = async (req: Request, res: Response): Promise<void> => {
    const bookings = await this.bookingService.listMyBookings(req.auth!);
    res.status(200).json({ success: true, data: { bookings } });
  };

  getBooking = async (req: Request, res: Response): Promise<void> => {
    const booking = await this.bookingService.getMyBooking(req.auth!, String(req.params.id));
    res.status(200).json({ success: true, data: { booking } });
  };

  createHold = async (req: Request, res: Response): Promise<void> => {
    const body = validateCreateHold(req.body);
    const headerKey = req.header('idempotency-key');
    const result = await this.bookingService.createHoldBooking(req.auth!, {
      ...body,
      idempotencyKey: body.idempotencyKey || headerKey || undefined,
    });
    res.status(result.replayed ? 200 : 201).json({
      success: true,
      data: { booking: result.booking, replayed: result.replayed },
    });
  };

  cancelBooking = async (req: Request, res: Response): Promise<void> => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    const booking = await this.bookingService.cancelBooking(req.auth!, String(req.params.id), reason);
    res.status(200).json({ success: true, data: { booking } });
  };

  checkoutPayment = async (req: Request, res: Response): Promise<void> => {
    const body = validateCheckoutPayment(req.body);
    const result = await this.paymentService.processCheckout(req.auth!, body);
    const statusCode = result.booking.status === 'payment_failed' ? 402 : 200;
    res.status(statusCode).json({
      success: statusCode === 200,
      ...(result.outcomeMessage ? { message: result.outcomeMessage } : {}),
      data: { booking: result.booking, payment: result.payment },
    });
  };

  paymentWebhook = async (req: Request, res: Response): Promise<void> => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signature = req.header('x-parkease-signature');
    const result = await this.paymentService.handleWebhook({
      rawBody,
      signatureHeader: signature,
      correlationId: req.correlationId,
    });
    res.status(200).json({ success: true, data: result });
  };
}

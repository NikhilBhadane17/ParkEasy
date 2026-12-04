import { ParkingListing, RequestContext, Review, VehicleType } from '../models/types.ts';
import {
  IBookingRepository,
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
} from '../repositories/interfaces.ts';
import {
  AvailabilityResult,
  computeListingAvailability,
  computePriceBreakdown,
  PriceBreakdown,
} from '../utils/availability.ts';
import { generateId } from '../utils/crypto.ts';
import { ConflictError, NotFoundError } from '../utils/errors.ts';

export interface SearchListingItem extends ParkingListing {
  availability?: AvailabilityResult;
  priceBreakdown?: PriceBreakdown;
}

export class SearchService {
  constructor(
    private readonly db: IDatabase,
    private readonly providerRepo: IProviderListingRepository,
    private readonly bookingRepo: IBookingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  async searchListings(params: {
    query?: string;
    area?: string;
    arrivalIso?: string;
    departureIso?: string;
    vehicleType?: VehicleType;
    maxPriceInr?: number;
    onlyCovered?: boolean;
    sortBy?: 'recommended' | 'price_asc' | 'distance_asc';
  }): Promise<SearchListingItem[]> {
    const listings = await this.providerRepo.listApprovedActive();
    const listingIds = listings.map((l) => l.id);
    const [bookings, blocks] = await Promise.all([
      this.bookingRepo.listOccupyingBookingsForListings(listingIds),
      this.providerRepo.listBlocksForListings(listingIds),
    ]);

    const q = (params.query || '').trim().toLowerCase();
    const areaFilter = (params.area || '').trim();
    const hasWindow = Boolean(params.arrivalIso && params.departureIso);

    let results: SearchListingItem[] = listings.map((listing) => {
      const availability = hasWindow
        ? computeListingAvailability(
            listing,
            params.arrivalIso!,
            params.departureIso!,
            bookings,
            blocks
          )
        : undefined;
      const priceBreakdown =
        hasWindow && availability?.validWindow
          ? computePriceBreakdown(listing, params.arrivalIso!, params.departureIso!)
          : undefined;
      return {
        ...listing,
        ...(availability ? { availability } : {}),
        ...(priceBreakdown ? { priceBreakdown } : {}),
      };
    });

    if (q) {
      results = results.filter((l) => {
        const hay = `${l.name} ${l.area} ${l.address} ${l.landmark} ${l.city}`.toLowerCase();
        return q.split(/[\s,]+/).some((term) => term.length > 1 && hay.includes(term));
      });
    }

    if (areaFilter && areaFilter !== 'All') {
      results = results.filter((l) => l.area.toLowerCase() === areaFilter.toLowerCase());
    }

    if (params.vehicleType) {
      results = results.filter((l) => l.supportedVehicles.includes(params.vehicleType!));
    }

    if (typeof params.maxPriceInr === 'number' && Number.isFinite(params.maxPriceInr)) {
      results = results.filter((l) => l.pricePerHourInr <= params.maxPriceInr!);
    }

    if (params.onlyCovered) {
      results = results.filter((l) => l.facilityKind !== 'shaded_courtyard');
    }

    if (hasWindow) {
      results = results.filter((l) => l.availability?.validWindow && l.availability.availableSpaces > 0);
    }

    const sortBy = params.sortBy || 'recommended';
    results.sort((a, b) => {
      if (sortBy === 'price_asc') return a.pricePerHourInr - b.pricePerHourInr;
      if (sortBy === 'distance_asc') return a.distanceMeters - b.distanceMeters;
      return b.rating - a.rating || a.distanceMeters - b.distanceMeters;
    });

    return results;
  }

  async getListingDetail(
    listingId: string,
    arrivalIso?: string,
    departureIso?: string
  ): Promise<{ listing: SearchListingItem; reviews: Review[] }> {
    const listing = await this.providerRepo.findApprovedActiveById(listingId);
    if (!listing) {
      throw new NotFoundError('Parking listing not found or not currently active.');
    }

    let availability: AvailabilityResult | undefined;
    let priceBreakdown: PriceBreakdown | undefined;

    if (arrivalIso && departureIso) {
      const [bookings, blocks] = await Promise.all([
        this.bookingRepo.listOccupyingBookingsForListing(listing.id),
        this.providerRepo.listBlocksForListing(listing.id),
      ]);
      availability = computeListingAvailability(listing, arrivalIso, departureIso, bookings, blocks);
      if (availability.validWindow) {
        priceBreakdown = computePriceBreakdown(listing, arrivalIso, departureIso);
      }
    }

    const reviews = await this.supportRepo.listReviewsByListing(listing.id);
    return {
      listing: {
        ...listing,
        ...(availability ? { availability } : {}),
        ...(priceBreakdown ? { priceBreakdown } : {}),
      },
      reviews,
    };
  }

  async listReviews(listingId: string): Promise<Review[]> {
    const listing = await this.providerRepo.findApprovedActiveById(listingId);
    if (!listing) throw new NotFoundError('Parking listing not found.');
    return this.supportRepo.listReviewsByListing(listingId);
  }

  async addReview(
    ctx: RequestContext,
    listingId: string,
    payload: { bookingId: string; rating: number; comment: string }
  ): Promise<Review> {
    return this.db.runInTransaction(async () => {
      const listing = await this.providerRepo.findApprovedActiveById(listingId);
      if (!listing) throw new NotFoundError('Parking listing not found.');

      const booking = await this.bookingRepo.findByIdForCustomer(payload.bookingId, ctx.userId);
      if (!booking || booking.listingId !== listingId) {
        throw new NotFoundError('Eligible booking not found.');
      }
      if (booking.status !== 'completed') {
        throw new ConflictError('Only completed bookings can be reviewed.');
      }
      if (await this.supportRepo.findReviewByBookingId(booking.id)) {
        throw new ConflictError('A review has already been submitted for this booking.');
      }

      const review: Review = {
        id: generateId('rev'),
        listingId,
        bookingId: booking.id,
        customerId: ctx.userId,
        customerName: ctx.userName,
        rating: payload.rating,
        comment: payload.comment,
        createdAt: new Date().toISOString(),
      };

      await this.supportRepo.createReview(review);

      const newCount = listing.reviewCount + 1;
      const newRating = Number(
        (((listing.rating * listing.reviewCount) + payload.rating) / newCount).toFixed(1)
      );
      await this.providerRepo.updateListingRating(listingId, newRating, newCount);

      return review;
    });
  }
}

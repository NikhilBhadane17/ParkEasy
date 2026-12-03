import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  Star,
  Truck,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { VehicleType } from '../types/parkease';
import {
  computeListingAvailability,
  computePriceBreakdown,
  formatInr,
  formatInrExact,
  toLocalInputValue,
  VEHICLE_LABELS,
} from '../utils/availability';
import { FacilityImage } from './FacilityImage';

interface ListingDetailViewProps {
  listingId: string;
}

export const ListingDetailView: React.FC<ListingDetailViewProps> = ({ listingId }) => {
  const {
    listings,
    bookings,
    blocks,
    reviews,
    filters,
    setFilters,
    currentUser,
    createHoldBooking,
    navigate,
  } = useParkEase();

  const listing = listings.find((l) => l.id === listingId);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedVehicle: VehicleType = useMemo(() => {
    if (!listing) return filters.vehicleType;
    if (listing.supportedVehicles.includes(filters.vehicleType)) {
      return filters.vehicleType;
    }
    return listing.supportedVehicles[0] || 'sedan';
  }, [listing, filters.vehicleType]);

  const availability = useMemo(() => {
    if (!listing) return null;
    return computeListingAvailability(
      listing,
      filters.arrivalIso,
      filters.departureIso,
      bookings,
      blocks
    );
  }, [listing, filters.arrivalIso, filters.departureIso, bookings, blocks]);

  const breakdown = useMemo(() => {
    if (!listing) return null;
    return computePriceBreakdown(listing, filters.arrivalIso, filters.departureIso);
  }, [listing, filters.arrivalIso, filters.departureIso]);

  const listingReviews = useMemo(
    () => reviews.filter((r) => r.listingId === listingId),
    [reviews, listingId]
  );

  if (!listing || !availability || !breakdown) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-12 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-error" />
        <h1 className="font-display text-xl font-semibold text-on-surface">Listing not found</h1>
        <p className="text-sm text-on-surface-muted">
          This parking facility may have been removed or is not publicly available.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'search' })}
          className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Back to Search
        </button>
      </div>
    );
  }

  const isBookable =
    listing.approvalStatus === 'approved' &&
    listing.isActive &&
    availability.validWindow &&
    availability.availableSpaces > 0;

  const handleContinueToCheckout = async () => {
    setErrorMsg(null);
    if (!currentUser) {
      navigate({ page: 'auth', redirectTo: 'listing' });
      return;
    }
    if (currentUser.role !== 'customer') {
      setErrorMsg('Switch to a Driver / Customer account to create a parking reservation.');
      return;
    }

    setSubmitting(true);
    const result = await createHoldBooking({
      listingId: listing.id,
      arrivalIso: filters.arrivalIso,
      departureIso: filters.departureIso,
      vehicleType: selectedVehicle,
    });
    setSubmitting(false);

    if (!result.ok || !result.data) {
      setErrorMsg(result.error || 'Could not hold a space for this time window.');
      return;
    }
    navigate({ page: 'checkout', bookingId: result.data.id });
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      {/* Contextual Sub-header */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-outline-variant">
        <button
          type="button"
          onClick={() => navigate({ page: 'search' })}
          className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface hover:text-primary transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Search</span>
        </button>
        <span className="font-mono text-xs text-on-surface-muted tabular-nums">
          Ref: {listing.refCode} · Managed by {listing.providerName}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Facility Info & Rules (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="aspect-video rounded-2xl overflow-hidden border border-outline-variant bg-surface-muted">
            <FacilityImage
              src={listing.imageUrl}
              alt={`${listing.facilityLabel} at ${listing.name}`}
              title={listing.name}
            />
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {listing.approvalStatus === 'approved' && listing.isActive ? (
                <span className="inline-flex items-center gap-1.5 text-success">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Admin Approved</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-warning">
                  <AlertCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Not publicly bookable ({listing.approvalStatus.replace('_', ' ')})</span>
                </span>
              )}
              <span aria-hidden="true" className="text-outline">·</span>
              <span className="text-on-surface-muted">{listing.facilityLabel}</span>
              {listing.reviewCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-outline">·</span>
                  <span className="inline-flex items-center gap-1 text-on-surface tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-secondary text-secondary" aria-hidden="true" />
                    <span>
                      {listing.rating.toFixed(1)} ({listing.reviewCount} reviews)
                    </span>
                  </span>
                </>
              )}
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface">
                {listing.name}
              </h1>
              <p className="text-base text-on-surface-muted mt-1">{listing.address}</p>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-sm text-on-surface-muted">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>
                  ~{listing.distanceMeters} m from {listing.landmark} (approx.)
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>{listing.operatingHours.label}</span>
              </span>
            </div>

            <p className="text-sm text-on-surface leading-relaxed pt-1">{listing.description}</p>
          </section>

          {/* Facility Details & Rules */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
            <h2 className="font-display text-lg font-semibold text-on-surface">
              Facility details &amp; rules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Supported vehicles</span>
                <span className="text-sm text-on-surface">
                  {listing.supportedVehicles.map((v) => VEHICLE_LABELS[v]).join(', ')}
                  {listing.maxHeightMeters ? ` (Max height ${listing.maxHeightMeters}m)` : ''}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">
                  Bookable capacity for window
                </span>
                <span className="text-sm text-on-surface tabular-nums">
                  {availability.validWindow
                    ? `${availability.availableSpaces} of ${availability.totalCapacity} spaces available`
                    : availability.windowError}
                  {availability.blockedSpaces > 0
                    ? ` (${availability.blockedSpaces} maintenance blocked)`
                    : ''}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Access instructions</span>
                <span className="text-sm text-on-surface leading-relaxed">
                  {listing.accessInstructions}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Cancellation policy</span>
                <span className="text-sm text-on-surface leading-relaxed">
                  {breakdown.cancellationPolicyText}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-outline-variant flex items-start gap-2.5 text-xs text-on-surface-muted leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-on-surface-muted shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong className="font-semibold text-on-surface">Security disclosure:</strong>{' '}
                {listing.securityNotes}
              </p>
            </div>
          </section>

          {/* Driver Reviews */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-on-surface">Driver feedback</h2>
              <span className="text-xs text-on-surface-muted tabular-nums">
                {listingReviews.length} verified review{listingReviews.length === 1 ? '' : 's'}
              </span>
            </div>

            {listingReviews.length === 0 ? (
              <p className="text-sm text-on-surface-muted">
                No driver reviews recorded for this facility yet.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-outline-variant">
                {listingReviews.map((rev) => (
                  <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-on-surface">{rev.customerName}</span>
                      <span className="text-on-surface-muted tabular-nums">
                        {rev.rating}/5 ·{' '}
                        {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-on-surface-muted">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Column: Reservation & Transparent Price Card (5 cols) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-outline-variant">
              <div>
                <span className="font-display text-2xl font-bold text-on-surface tabular-nums">
                  {formatInr(listing.pricePerHourInr)}
                </span>
                <span className="text-sm text-on-surface-muted"> / hour</span>
              </div>
              <span className="text-xs font-semibold text-success">
                {listing.instantConfirm ? 'Instant confirmation' : 'Provider confirmed'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Arrival</span>
                <input
                  type="datetime-local"
                  value={toLocalInputValue(filters.arrivalIso)}
                  onChange={(e) => {
                    if (e.target.value) {
                      setFilters((prev) => ({
                        ...prev,
                        arrivalIso: new Date(e.target.value).toISOString(),
                      }));
                    }
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Departure</span>
                <input
                  type="datetime-local"
                  value={toLocalInputValue(filters.departureIso)}
                  onChange={(e) => {
                    if (e.target.value) {
                      setFilters((prev) => ({
                        ...prev,
                        departureIso: new Date(e.target.value).toISOString(),
                      }));
                    }
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-on-surface-muted">Vehicle type</span>
              <div className="flex flex-wrap gap-2">
                {(['sedan', 'two_wheeler', 'suv'] as VehicleType[]).map((vType) => {
                  const supported = listing.supportedVehicles.includes(vType);
                  const active = selectedVehicle === vType;
                  return (
                    <button
                      key={vType}
                      type="button"
                      disabled={!supported}
                      onClick={() => setFilters((prev) => ({ ...prev, vehicleType: vType }))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                        !supported
                          ? 'bg-surface-muted text-outline border-outline-variant opacity-60 cursor-not-allowed'
                          : active
                          ? 'bg-primary text-on-primary border-primary cursor-pointer'
                          : 'bg-surface-card text-on-surface border-outline-variant hover:bg-surface-muted cursor-pointer'
                      }`}
                    >
                      {vType === 'sedan' && <Car className="w-3.5 h-3.5" aria-hidden="true" />}
                      {vType === 'two_wheeler' && <Bike className="w-3.5 h-3.5" aria-hidden="true" />}
                      {vType === 'suv' && <Truck className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{VEHICLE_LABELS[vType]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Window Availability Callout */}
            <div
              className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-2 ${
                !availability.validWindow || availability.availableSpaces === 0
                  ? 'bg-error-bg text-error-fg'
                  : availability.availableSpaces <= 3
                  ? 'bg-warning-bg text-warning-fg'
                  : 'bg-success-bg text-success-fg'
              }`}
            >
              <span className="font-medium">
                {!availability.validWindow
                  ? availability.windowError
                  : availability.availableSpaces === 0
                  ? 'No spaces available in this window'
                  : `${availability.availableSpaces} of ${availability.totalCapacity} spaces open`}
              </span>
              {availability.validWindow && (
                <span className="font-mono text-xs tabular-nums">
                  {availability.bookedSpaces} booked · {availability.heldSpaces} held
                </span>
              )}
            </div>

            {/* Transparent Price Breakdown */}
            <div className="bg-surface-muted rounded-xl p-4 flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>
                  Parking ({breakdown.durationHours} hr{breakdown.durationHours === 1 ? '' : 's'} ×{' '}
                  {formatInr(breakdown.hourlyRate)})
                </span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(breakdown.baseAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>Platform service fee</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(breakdown.platformFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>GST (18% on fee)</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(breakdown.gstAmount)}
                </span>
              </div>
              <div className="pt-2.5 border-t border-outline-variant flex items-center justify-between">
                <span className="font-display font-semibold text-on-surface">Total payable</span>
                <span className="font-mono text-base font-bold text-primary tabular-nums">
                  {formatInrExact(breakdown.totalAmount)}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg bg-error-bg text-error-fg px-3.5 py-2.5 text-sm font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!isBookable || submitting}
              onClick={handleContinueToCheckout}
              className="w-full inline-flex items-center justify-center gap-2 bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 rounded-lg text-sm font-semibold transition-colors duration-150 cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Creating temporary hold...'
                  : currentUser
                  ? 'Continue to Checkout'
                  : 'Sign In to Reserve'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <p className="text-xs text-on-surface-muted text-center">
              {breakdown.cancellationPolicyText}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

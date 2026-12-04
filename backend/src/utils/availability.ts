import { config } from '../config/env.ts';
import { AvailabilityBlock, Booking, ParkingListing } from '../models/types.ts';

export interface AvailabilityResult {
  validWindow: boolean;
  windowError?: string;
  totalCapacity: number;
  bookedSpaces: number;
  heldSpaces: number;
  blockedSpaces: number;
  availableSpaces: number;
}

export interface PriceBreakdown {
  durationHours: number;
  hourlyRate: number;
  baseAmount: number;
  platformFee: number;
  gstAmount: number;
  totalAmount: number;
  cancellationPolicyText: string;
}

export function intervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

export function isBookingOccupyingCapacity(booking: Booking, nowMs: number): boolean {
  if (booking.status === 'confirmed' || booking.status === 'in_progress') {
    return true;
  }
  if (booking.status === 'held' || booking.status === 'payment_pending') {
    if (!booking.holdExpiresAt) return true;
    return new Date(booking.holdExpiresAt).getTime() > nowMs;
  }
  return false;
}

export function computeListingAvailability(
  listing: ParkingListing,
  arrivalIso: string,
  departureIso: string,
  bookings: Booking[],
  blocks: AvailabilityBlock[],
  excludeBookingId?: string,
  nowMs: number = Date.now()
): AvailabilityResult {
  const startMs = new Date(arrivalIso).getTime();
  const endMs = new Date(departureIso).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return {
      validWindow: false,
      windowError: 'Departure time must be after arrival time.',
      totalCapacity: listing.totalCapacity,
      bookedSpaces: 0,
      heldSpaces: 0,
      blockedSpaces: 0,
      availableSpaces: 0,
    };
  }

  const durationHours = (endMs - startMs) / (1000 * 60 * 60);
  if (durationHours < 0.5) {
    return {
      validWindow: false,
      windowError: 'Minimum booking duration is 30 minutes.',
      totalCapacity: listing.totalCapacity,
      bookedSpaces: 0,
      heldSpaces: 0,
      blockedSpaces: 0,
      availableSpaces: 0,
    };
  }

  const startDate = new Date(startMs);
  const endDate = new Date(endMs);
  const { openHour, closeHour, label } = listing.operatingHours;
  const is24Hours = openHour === 0 && closeHour === 24;

  if (!is24Hours) {
    const startHourDecimal = startDate.getHours() + startDate.getMinutes() / 60;
    const endHourDecimal = endDate.getHours() + endDate.getMinutes() / 60;
    const spansMultipleDays =
      startDate.toDateString() !== endDate.toDateString() &&
      !(endHourDecimal === 0 && endDate.getTime() - startDate.getTime() <= 24 * 3600 * 1000);

    if (
      spansMultipleDays ||
      startHourDecimal < openHour ||
      (endHourDecimal > closeHour && closeHour < 24)
    ) {
      return {
        validWindow: false,
        windowError: `Outside operating hours (${label}).`,
        totalCapacity: listing.totalCapacity,
        bookedSpaces: 0,
        heldSpaces: 0,
        blockedSpaces: 0,
        availableSpaces: 0,
      };
    }
  }

  let bookedSpaces = 0;
  let heldSpaces = 0;

  for (const booking of bookings) {
    if (booking.id === excludeBookingId) continue;
    if (booking.listingId !== listing.id) continue;
    if (!isBookingOccupyingCapacity(booking, nowMs)) continue;

    const bStart = new Date(booking.startIso).getTime();
    const bEnd = new Date(booking.endIso).getTime();
    if (intervalsOverlap(startMs, endMs, bStart, bEnd)) {
      if (booking.status === 'confirmed' || booking.status === 'in_progress') {
        bookedSpaces += 1;
      } else {
        heldSpaces += 1;
      }
    }
  }

  let blockedSpaces = 0;
  for (const block of blocks) {
    if (block.listingId !== listing.id) continue;
    const blStart = new Date(block.startIso).getTime();
    const blEnd = new Date(block.endIso).getTime();
    if (intervalsOverlap(startMs, endMs, blStart, blEnd)) {
      blockedSpaces += block.blockedSpaces;
    }
  }

  const used = bookedSpaces + heldSpaces + blockedSpaces;
  const availableSpaces = Math.max(0, listing.totalCapacity - used);

  return {
    validWindow: true,
    totalCapacity: listing.totalCapacity,
    bookedSpaces,
    heldSpaces,
    blockedSpaces,
    availableSpaces,
  };
}

export function computePriceBreakdown(
  listing: ParkingListing,
  arrivalIso: string,
  departureIso: string
): PriceBreakdown {
  const startMs = new Date(arrivalIso).getTime();
  const endMs = new Date(departureIso).getTime();
  const rawHours = Math.max(1, (endMs - startMs) / (1000 * 60 * 60));
  const durationHours = Math.round(rawHours * 2) / 2;
  const baseAmount = Math.round(durationHours * listing.pricePerHourInr * 100) / 100;
  const platformFee = config.platformFeeInr;
  const gstAmount = Math.round(platformFee * config.gstRate * 100) / 100;
  const totalAmount = Math.round((baseAmount + platformFee + gstAmount) * 100) / 100;

  const cancellationPolicyText =
    listing.cancellationCutoffHours > 0
      ? `Free cancellation up to ${listing.cancellationCutoffHours} hour${listing.cancellationCutoffHours > 1 ? 's' : ''} before arrival. Late cancellations are non-refundable.`
      : 'Non-refundable once confirmed.';

  return {
    durationHours,
    hourlyRate: listing.pricePerHourInr,
    baseAmount,
    platformFee,
    gstAmount,
    totalAmount,
    cancellationPolicyText,
  };
}

export function evaluateCancellationEligibility(
  booking: Booking,
  nowMs: number = Date.now()
): { eligibleForRefund: boolean; cutoffTimeLabel: string; summary: string } {
  const arrivalMs = new Date(booking.startIso).getTime();
  const cutoffMs = arrivalMs - booking.cancellationCutoffHours * 60 * 60 * 1000;
  const cutoffDate = new Date(cutoffMs);
  const cutoffTimeLabel = cutoffDate.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (booking.cancellationCutoffHours <= 0) {
    return {
      eligibleForRefund: false,
      cutoffTimeLabel,
      summary: 'Non-refundable booking per policy accepted at checkout.',
    };
  }

  if (nowMs <= cutoffMs) {
    return {
      eligibleForRefund: true,
      cutoffTimeLabel,
      summary: `Eligible for full refund (₹${booking.totalAmount.toFixed(2)}) if cancelled before ${cutoffTimeLabel}.`,
    };
  }

  return {
    eligibleForRefund: false,
    cutoffTimeLabel,
    summary: `Cancellation cutoff (${cutoffTimeLabel}) has passed. Cancelling now releases the space without a refund.`,
  };
}

export function validateIndianRegNumber(reg: string): boolean {
  const normalized = reg.trim().toUpperCase().replace(/\s+/g, ' ');
  return /^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{3,4}$/.test(normalized);
}

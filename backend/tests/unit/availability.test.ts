import assert from 'node:assert/strict';
import test from 'node:test';
import { ParkingListing, Booking, AvailabilityBlock } from '../../src/models/types.ts';
import {
  computeListingAvailability,
  computePriceBreakdown,
  evaluateCancellationEligibility,
  validateIndianRegNumber,
} from '../../src/utils/availability.ts';
import {
  hashPassword,
  signAccessToken,
  signHmacHex,
  verifyAccessToken,
  verifyHmacHex,
  verifyPassword,
} from '../../src/utils/crypto.ts';

const sampleListing: ParkingListing = {
  id: 'lst_test',
  refCode: 'LST-9001',
  providerId: 'prov_1',
  providerName: 'Test Ops',
  name: 'Test Lot',
  area: 'Indiranagar',
  address: '100ft Rd, Bengaluru',
  city: 'Bengaluru',
  landmark: 'Metro',
  distanceMeters: 200,
  mapPosition: { x: 50, y: 50 },
  facilityKind: 'covered_basement',
  facilityLabel: 'Covered',
  description: 'Desc',
  totalCapacity: 3,
  pricePerHourInr: 60,
  operatingHours: { openHour: 6, closeHour: 22, label: '6:00 AM – 10:00 PM' },
  supportedVehicles: ['sedan', 'two_wheeler'],
  cancellationCutoffHours: 1,
  accessInstructions: 'Gate 1',
  securityNotes: 'CCTV',
  highlights: [],
  imageUrl: '/img.jpg',
  approvalStatus: 'approved',
  isActive: true,
  instantConfirm: true,
  rating: 4.5,
  reviewCount: 2,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

test('crypto helpers: password hash, JWT, and HMAC verification', () => {
  const hash = hashPassword('SuperSecret123');
  assert.equal(verifyPassword('SuperSecret123', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const jwt = signAccessToken({ sub: 'usr_1', role: 'customer', tokenVersion: 1 }, 'sec-1', 60);
  const decoded = verifyAccessToken(jwt, 'sec-1');
  assert.equal(decoded?.sub, 'usr_1');
  assert.equal(verifyAccessToken(jwt, 'wrong-sec'), null);

  const payload = JSON.stringify({ eventId: 'evt_1', status: 'paid' });
  const sig = signHmacHex(payload, 'wh-sec');
  assert.equal(verifyHmacHex(payload, sig, 'wh-sec'), true);
  assert.equal(verifyHmacHex(payload, 'bad-sig', 'wh-sec'), false);
});

test('availability calculation accounts for operating hours, active holds, confirmed bookings, and blocks', () => {
  const arrival = new Date(2026, 11, 5, 10, 0, 0).toISOString();
  const departure = new Date(2026, 11, 5, 12, 0, 0).toISOString();
  const nowMs = new Date(2026, 11, 5, 9, 0, 0).getTime();

  const bookings: Booking[] = [
    {
      id: 'b1',
      reference: 'PK-1',
      customerId: 'c1',
      customerName: 'C1',
      listingId: 'lst_test',
      providerId: 'prov_1',
      listingName: 'Test Lot',
      listingArea: 'Indiranagar',
      listingAddress: 'Addr',
      listingImageUrl: '/img.jpg',
      vehicleType: 'sedan',
      vehicleReg: 'KA 01 AB 1234',
      startIso: arrival,
      endIso: departure,
      durationHours: 2,
      hourlyRate: 60,
      baseAmount: 120,
      platformFee: 15,
      gstAmount: 2.7,
      totalAmount: 137.7,
      cancellationPolicyText: 'Free',
      cancellationCutoffHours: 1,
      accessInstructions: 'Gate',
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: 'upi',
      paymentReference: 'P1',
      idempotencyKey: 'k1',
      createdAt: arrival,
    },
    {
      id: 'b2',
      reference: 'PK-2',
      customerId: 'c2',
      customerName: 'C2',
      listingId: 'lst_test',
      providerId: 'prov_1',
      listingName: 'Test Lot',
      listingArea: 'Indiranagar',
      listingAddress: 'Addr',
      listingImageUrl: '/img.jpg',
      vehicleType: 'sedan',
      vehicleReg: 'KA 01 AB 5678',
      startIso: arrival,
      endIso: departure,
      durationHours: 2,
      hourlyRate: 60,
      baseAmount: 120,
      platformFee: 15,
      gstAmount: 2.7,
      totalAmount: 137.7,
      cancellationPolicyText: 'Free',
      cancellationCutoffHours: 1,
      accessInstructions: 'Gate',
      status: 'held',
      paymentStatus: 'pending',
      paymentMethod: 'upi',
      paymentReference: 'P2',
      idempotencyKey: 'k2',
      holdExpiresAt: new Date(nowMs - 60_000).toISOString(), // expired hold should NOT occupy capacity
      createdAt: arrival,
    },
  ];

  const blocks: AvailabilityBlock[] = [
    {
      id: 'blk_1',
      listingId: 'lst_test',
      providerId: 'prov_1',
      startIso: arrival,
      endIso: departure,
      blockedSpaces: 1,
      reason: 'Maintenance',
      createdAt: arrival,
    },
  ];

  const res = computeListingAvailability(sampleListing, arrival, departure, bookings, blocks, undefined, nowMs);
  assert.equal(res.validWindow, true);
  assert.equal(res.bookedSpaces, 1);
  assert.equal(res.heldSpaces, 0);
  assert.equal(res.blockedSpaces, 1);
  assert.equal(res.availableSpaces, 1);

  const outsideHours = computeListingAvailability(
    sampleListing,
    new Date(2026, 11, 5, 4, 0, 0).toISOString(),
    new Date(2026, 11, 5, 8, 0, 0).toISOString(),
    [],
    []
  );
  assert.equal(outsideHours.validWindow, false);
});

test('price breakdown, cancellation cutoff, and Indian registration validation', () => {
  const arrival = new Date(2026, 11, 5, 10, 0, 0).toISOString();
  const departure = new Date(2026, 11, 5, 13, 0, 0).toISOString();
  const price = computePriceBreakdown(sampleListing, arrival, departure);
  assert.equal(price.durationHours, 3);
  assert.equal(price.baseAmount, 180);
  assert.equal(price.platformFee, 15);
  assert.equal(price.gstAmount, 2.7);
  assert.equal(price.totalAmount, 197.7);

  const beforeCutoff = evaluateCancellationEligibility(
    { startIso: arrival, cancellationCutoffHours: 1, totalAmount: 197.7 } as Booking,
    new Date(2026, 11, 5, 8, 30, 0).getTime()
  );
  assert.equal(beforeCutoff.eligibleForRefund, true);

  const afterCutoff = evaluateCancellationEligibility(
    { startIso: arrival, cancellationCutoffHours: 1, totalAmount: 197.7 } as Booking,
    new Date(2026, 11, 5, 9, 30, 0).getTime()
  );
  assert.equal(afterCutoff.eligibleForRefund, false);

  assert.equal(validateIndianRegNumber('KA 03 MG 4821'), true);
  assert.equal(validateIndianRegNumber('INVALID'), false);
});

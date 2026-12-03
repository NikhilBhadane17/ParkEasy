export type UserRole = 'visitor' | 'customer' | 'provider' | 'admin';

export type VehicleType = 'two_wheeler' | 'sedan' | 'suv';

export type AccountStatus = 'active' | 'suspended';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Exclude<UserRole, 'visitor'>;
  status: AccountStatus;
  providerId?: string;
  mfaVerified?: boolean;
}

export type ProviderStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface ProviderProfile {
  id: string;
  userId: string;
  businessName: string;
  ownerName: string;
  contactPhone: string;
  contactEmail: string;
  facilityType: 'commercial' | 'residential';
  status: ProviderStatus;
  submittedAt: string;
  reviewReason?: string;
}

export type ListingApprovalStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'suspended';

export type FacilityKind =
  | 'covered_basement'
  | 'shaded_courtyard'
  | 'multi_level'
  | 'solar_carport'
  | 'residential_stilt';

export interface ParkingListing {
  id: string;
  refCode: string;
  providerId: string;
  providerName: string;
  name: string;
  area: string;
  address: string;
  city: string;
  landmark: string;
  distanceMeters: number;
  mapPosition: { x: number; y: number };
  facilityKind: FacilityKind;
  facilityLabel: string;
  description: string;
  totalCapacity: number;
  pricePerHourInr: number;
  operatingHours: {
    openHour: number;
    closeHour: number;
    label: string;
  };
  supportedVehicles: VehicleType[];
  maxHeightMeters?: number;
  cancellationCutoffHours: number;
  accessInstructions: string;
  securityNotes: string;
  highlights: string[];
  imageUrl: string;
  approvalStatus: ListingApprovalStatus;
  reviewReason?: string;
  isActive: boolean;
  instantConfirm: boolean;
  rating: number;
  reviewCount: number;
}

export interface AvailabilityBlock {
  id: string;
  listingId: string;
  providerId: string;
  startIso: string;
  endIso: string;
  blockedSpaces: number;
  reason: string;
  createdAt: string;
}

export interface SavedVehicle {
  id: string;
  customerId: string;
  type: VehicleType;
  registrationNumber: string;
  nickname: string;
}

export type BookingStatus =
  | 'held'
  | 'payment_pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'payment_failed'
  | 'reconciliation_required'
  | 'expired';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refund_pending'
  | 'refunded';

export type PaymentMethod = 'upi' | 'card';

export interface Booking {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  listingId: string;
  providerId: string;
  listingName: string;
  listingArea: string;
  listingAddress: string;
  listingImageUrl: string;
  vehicleType: VehicleType;
  vehicleReg: string;
  startIso: string;
  endIso: string;
  durationHours: number;
  hourlyRate: number;
  baseAmount: number;
  platformFee: number;
  gstAmount: number;
  totalAmount: number;
  cancellationPolicyText: string;
  cancellationCutoffHours: number;
  accessInstructions: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  idempotencyKey: string;
  holdExpiresAt?: string;
  createdAt: string;
  checkInAt?: string;
  checkInActor?: string;
  completedAt?: string;
  completedActor?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  refundEligibility?: string;
}

export interface Review {
  id: string;
  listingId: string;
  bookingId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type SupportCategory =
  | 'space_unavailable'
  | 'access_issue'
  | 'payment_dispute'
  | 'listing_inaccuracy'
  | 'other';

export interface SupportCase {
  id: string;
  trackingRef: string;
  bookingReference?: string;
  listingId?: string;
  reporterId: string;
  reporterName: string;
  category: SupportCategory;
  message: string;
  status: 'open' | 'investigating' | 'resolved';
  resolutionNotes?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: Exclude<UserRole, 'visitor'>;
  action: string;
  target: string;
  reason: string;
  correlationId: string;
}

export interface SearchFilters {
  query: string;
  area: string;
  arrivalIso: string;
  departureIso: string;
  vehicleType: VehicleType;
  maxPriceInr: number | null;
  onlyCovered: boolean;
  sortBy: 'recommended' | 'price_asc' | 'distance_asc';
}

export type AppRoute =
  | { page: 'search' }
  | { page: 'listing'; listingId: string }
  | { page: 'checkout'; bookingId?: string }
  | { page: 'bookings' }
  | { page: 'profile' }
  | { page: 'provider' }
  | { page: 'admin' }
  | { page: 'auth'; redirectTo?: AppRoute['page'] };

export type SimulatedGatewayMode =
  | 'verified_success'
  | 'gateway_pending'
  | 'gateway_failed'
  | 'paid_conflict';

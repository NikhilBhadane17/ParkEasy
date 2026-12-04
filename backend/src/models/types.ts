export type UserRole = 'customer' | 'provider' | 'admin';
export type VehicleType = 'two_wheeler' | 'sedan' | 'suv';
export type AccountStatus = 'active' | 'suspended';
export type ProviderStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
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
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refund_pending' | 'refunded';
export type PaymentMethod = 'upi' | 'card';
export type SimulatedGatewayMode =
  | 'verified_success'
  | 'gateway_pending'
  | 'gateway_failed'
  | 'paid_conflict';
export type SupportCategory =
  | 'space_unavailable'
  | 'access_issue'
  | 'payment_dispute'
  | 'listing_inaccuracy'
  | 'other';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  providerId?: string;
  mfaVerified?: boolean;
  tokenVersion: number;
  failedLoginAttempts: number;
  lockedUntil?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: AccountStatus;
  providerId?: string;
  mfaVerified?: boolean;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string;
  replacedById?: string;
  createdAt: string;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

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
  createdAt: string;
  updatedAt: string;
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
  createdAt: string;
}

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

export interface PaymentRecord {
  id: string;
  bookingId: string;
  customerId: string;
  providerId: string;
  method: PaymentMethod;
  amountInr: number;
  status: PaymentStatus;
  gatewayOrderId: string;
  gatewayPaymentRef?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookEventRecord {
  id: string;
  gatewayEventId: string;
  provider: string;
  eventType: string;
  payloadHash: string;
  status: 'processed' | 'ignored';
  processedAt: string;
}

export interface Review {
  id: string;
  listingId: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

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
  actorRole: UserRole;
  action: string;
  target: string;
  reason: string;
  correlationId: string;
}

export interface NotificationLogRecord {
  id: string;
  eventType: string;
  recipientUserId: string;
  channel: 'email' | 'in_app';
  referenceId: string;
  status: 'queued' | 'sent' | 'failed';
  error?: string;
  createdAt: string;
}

export interface RequestContext {
  userId: string;
  role: UserRole;
  tenantId: string | null;
  userName: string;
  correlationId: string;
}

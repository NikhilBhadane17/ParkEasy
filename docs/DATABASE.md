# ParkEase — Database Design

Aligned with PRD Section 14, Architecture Diagram 4, and `src/types/parkease.ts`.

## Entities & Ownership Scope

### Platform Data
1. **`users`**
   - `id` (PK), `name`, `email` (unique, lowercase), `phone`, `passwordHash`, `role` (`customer|provider|admin`), `status` (`active|suspended`), `providerId` (nullable), `mfaVerified` (bool), `tokenVersion` (int), `failedLoginAttempts` (int), `lockedUntil` (ISO nullable), `createdAt`, `updatedAt`.
2. **`refresh_tokens`**
   - `id` (PK), `userId` (FK -> users), `familyId`, `tokenHash` (unique), `expiresAt`, `revokedAt` (nullable), `replacedById` (nullable), `createdAt`.
3. **`password_resets`**
   - `id` (PK), `userId` (FK -> users), `tokenHash` (unique), `expiresAt`, `usedAt` (nullable), `createdAt`.
4. **`provider_profiles`** (defines tenant)
   - `id` (PK), `userId` (unique FK -> users), `businessName`, `ownerName`, `contactPhone`, `contactEmail`, `facilityType` (`commercial|residential`), `status` (`pending|approved|rejected|suspended`), `submittedAt`, `reviewReason`.
5. **`audit_events`** (append-only; no updates or deletes)
   - `id` (PK), `timestamp`, `actorId`, `actorName`, `actorRole`, `action`, `target`, `reason`, `correlationId`.
6. **`support_cases`**
   - `id` (PK), `trackingRef` (unique), `bookingReference`, `listingId`, `reporterId`, `reporterName`, `category`, `message`, `status` (`open|investigating|resolved`), `resolutionNotes`, `assignedTo`, `createdAt`, `updatedAt`.
7. **`webhook_events`**
   - `id` (PK), `gatewayEventId` (unique), `provider`, `eventType`, `payloadHash`, `status` (`processed|ignored`), `processedAt`.
8. **`notification_log`**
   - `id` (PK), `eventType`, `recipientUserId`, `channel`, `referenceId`, `status` (`queued|sent|failed`), `error`, `createdAt`.

### Tenant-Scoped Data (partitioned by `providerId`)
9. **`parking_listings`**
   - `id` (PK), `refCode` (unique), `providerId` (indexed), `providerName`, `name`, `area`, `address`, `city`, `landmark`, `distanceMeters`, `mapPosition` (`{x,y}`), `facilityKind`, `facilityLabel`, `description`, `totalCapacity`, `pricePerHourInr`, `operatingHours` (`{openHour,closeHour,label}`), `supportedVehicles` (array), `maxHeightMeters`, `cancellationCutoffHours`, `accessInstructions`, `securityNotes`, `highlights` (array), `imageUrl`, `approvalStatus`, `reviewReason`, `isActive`, `instantConfirm`, `rating`, `reviewCount`, `createdAt`, `updatedAt`.
   - Indexes: `(providerId, approvalStatus)`, `(approvalStatus, isActive, area)`.
10. **`availability_blocks`**
    - `id` (PK), `listingId` (indexed), `providerId` (indexed), `startIso`, `endIso`, `blockedSpaces`, `reason`, `createdAt`.

### Customer-Owned & Dual-Key Transactional Data
11. **`vehicles`** (`customerId` scoped)
    - `id` (PK), `customerId` (indexed), `type`, `registrationNumber`, `nickname`, `createdAt`.
12. **`bookings`** (`customerId` + `providerId` dual-key)
    - `id` (PK), `reference` (unique), `customerId` (indexed), `customerName`, `listingId` (indexed), `providerId` (indexed), `listingName`, `listingArea`, `listingAddress`, `listingImageUrl`, `vehicleType`, `vehicleReg`, `startIso`, `endIso`, `durationHours`, `hourlyRate`, `baseAmount`, `platformFee`, `gstAmount`, `totalAmount`, `cancellationPolicyText`, `cancellationCutoffHours`, `accessInstructions`, `status`, `paymentStatus`, `paymentMethod`, `paymentReference`, `idempotencyKey`, `holdExpiresAt`, `createdAt`, `checkInAt`, `checkInActor`, `completedAt`, `completedActor`, `cancelledAt`, `cancelledBy`, `cancellationReason`, `refundEligibility`.
    - Unique index: `(customerId, idempotencyKey)`.
    - Query indexes: `(listingId, status, startIso, endIso)`, `(providerId, createdAt)`, `(customerId, createdAt)`.
13. **`payments`** (`bookingId`, `customerId`, `providerId`)
    - `id` (PK), `bookingId` (indexed), `customerId`, `providerId`, `method`, `amountInr`, `status`, `gatewayOrderId`, `gatewayPaymentRef` (unique when set), `idempotencyKey`, `createdAt`, `updatedAt`.
14. **`reviews`** (`customerId` + `listingId`)
    - `id` (PK), `listingId` (indexed), `bookingId` (unique per booking), `customerId`, `customerName`, `rating`, `comment`, `createdAt`.

## Deletion & Audit Policy
- `audit_events` is strictly append-only.
- Bookings, payments, and listings are never hard-deleted (status transitions such as `cancelled` / `suspended` preserve operational and financial traceability).
- Vehicles and availability blocks can be deleted by their verified owner/tenant.

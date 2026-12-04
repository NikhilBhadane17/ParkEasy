# ParkEase — Business Rules

All business rules are enforced server-side in backend services.

- **BR-001 (Public Discovery Scope):** Only listings with `approvalStatus === 'approved'` AND `isActive === true` appear in public search/listing endpoints.
- **BR-002 (Operating Hours):** Requested arrival/departure windows must be at least 30 minutes (`>= 0.5h`), `departure > arrival`, and fall within the listing's `operatingHours` (unless `0–24` 24-hour facility).
- **BR-003 (Vehicle Support):** Bookings are rejected if `vehicleType` is not in `listing.supportedVehicles`.
- **BR-004 (Time-Window Capacity):** Available spaces = `max(0, totalCapacity - (confirmed + in_progress + active_non_expired_holds + blockedSpaces))` for overlapping intervals (`aStart < bEnd && bStart < aEnd`).
- **BR-005 (Atomic Over-Capacity Prevention):** Concurrent hold or confirmation requests for the final available space execute inside a serialized ACID transaction; at most one succeeds and conflicting requests receive `409 Conflict`.
- **BR-006 (Hold TTL):** New booking holds expire 10 minutes after creation (`holdExpiresAt`). Expired holds no longer occupy capacity and are transitioned to `expired` by the background sweep job.
- **BR-007 (Pricing & Policy Snapshot):** `durationHours` is `max(1, roundHalfHour(hours))`; `baseAmount = round2(durationHours * pricePerHourInr)`; `platformFee = 15`; `gstAmount = round2(platformFee * 0.18)`; `totalAmount = round2(baseAmount + platformFee + gstAmount)`. Pricing and `cancellationCutoffHours` are snapshotted onto the booking at hold creation.
- **BR-008 (Server-Side Payment Authority):** Browser redirects never confirm bookings. Only verified server-side payment verification or HMAC-signed gateway webhooks transition `paymentStatus` to `paid` and `status` to `confirmed`.
- **BR-009 (Paid-but-Unconfirmable Reconciliation):** If a verified payment arrives after hold expiry or when capacity is no longer available, the booking transitions to `reconciliation_required` with `paymentStatus: 'paid'` — never silently cancelled or double-charged.
- **BR-010 (Cancellation & Refund Eligibility):** Only `held`, `payment_pending`, or `confirmed` bookings can be cancelled by the owning customer. If `now <= startIso - cutoffHours`, paid bookings become eligible for full refund (`refunded` in sandbox/auto-refund or `refund_pending` pending gateway webhook). After cutoff, space is released with no refund.
- **BR-011 (Provider Listing Governance):** New listings start as `pending_review` (`isActive: false`). Material edits (`name` or `accessInstructions`) to an `approved` listing revert `approvalStatus` to `pending_review` and `isActive` to `false`.
- **BR-012 (Capacity & Block Safety):** Providers cannot reduce `totalCapacity` below currently committed (`confirmed`, `in_progress`, non-expired `held`/`payment_pending`) bookings, and cannot create `AvailabilityBlock` exceeding currently unbooked spaces in that window.
- **BR-013 (Provider Booking Isolation & Check-In):** Providers can view and update (`in_progress`, `completed`) only bookings for listings belonging to their own `providerId`.
- **BR-014 (Admin Mandatory Reasons & Audit):** Every admin review, suspension/reactivation, support resolution, and payment reconciliation requires a non-empty `reason`/`notes` and writes an append-only `AuditEvent` in the same transaction.
- **BR-015 (Suspended Accounts):** Suspended users cannot sign in or use existing tokens; suspended listings immediately disappear from public discovery.

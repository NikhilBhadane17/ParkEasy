# ParkEase — API Contract (`/api/v1`)

All JSON responses follow:
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "message": "...", "code": "...", "errors": [] }`

## Health
- `GET /api/v1/health` — Public. Returns service status, storage driver, timestamp.

## Auth (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Public. Body: `{ name, email, phone, password }`. Returns `201 { accessToken, user }`, sets `refreshToken` httpOnly cookie.
- `POST /api/v1/auth/register-provider` — Public. Body: `{ ownerName, businessName, email, phone, facilityType, password }`. Returns `201 { accessToken, user, providerProfile }`.
- `POST /api/v1/auth/login` — Public. Body: `{ email, password }`. Returns `200 { accessToken, user, providerProfile? }`, sets `refreshToken` cookie.
- `POST /api/v1/auth/refresh` — Public (cookie). Rotates refresh token; returns `200 { accessToken, user, providerProfile? }`.
- `POST /api/v1/auth/logout` — Authenticated/cookie. Revokes refresh token family; clears cookie. Returns `204`.
- `POST /api/v1/auth/forgot-password` — Public. Body: `{ email }`. Always returns `200` generic confirmation (token returned only in non-prod test/dev header/field when configured).
- `POST /api/v1/auth/reset-password` — Public. Body: `{ token, newPassword }`. Returns `200`.

## Users & Vehicles
- `GET /api/v1/users/me` — Auth required. Returns `{ user, providerProfile? }`.
- `PATCH /api/v1/users/me` — Auth required. Body: `{ name, phone }`. Returns updated `{ user }`.
- `GET /api/v1/vehicles` — Customer. Returns `SavedVehicle[]` scoped to `customerId`.
- `POST /api/v1/vehicles` — Customer. Body: `{ type, registrationNumber, nickname }`. Returns `201 SavedVehicle`.
- `DELETE /api/v1/vehicles/:id` — Customer. Owner-scoped delete. Returns `204`.

## Public Discovery (`/api/v1/listings`)
- `GET /api/v1/listings` — Public. Query: `query?, area?, arrivalIso?, departureIso?, vehicleType?, maxPriceInr?, onlyCovered?, sortBy?, page?, limit?`. Returns approved + active listings with computed `availability`, `priceBreakdown` (if window provided), and `pagination` metadata.
- `GET /api/v1/listings/:id` — Public. Query: `arrivalIso?, departureIso?`. Returns single approved + active listing (`404` otherwise) with availability, reviews.
- `GET /api/v1/listings/:id/reviews` — Public. Returns `Review[]`.
- `POST /api/v1/listings/:id/reviews` — Customer. Body: `{ bookingId, rating, comment }`. Requires completed booking owned by customer. Returns `201 Review`.

## Customer Bookings & Checkout (`/api/v1/bookings`)
- `GET /api/v1/bookings` — Customer. Returns customer's bookings ordered newest first.
- `GET /api/v1/bookings/:id` — Customer. Owner-scoped (`404` if not owner).
- `POST /api/v1/bookings/holds` — Customer. Headers: optional `Idempotency-Key`. Body: `{ listingId, arrivalIso, departureIso, vehicleType, vehicleReg?, idempotencyKey? }`. Atomically creates `held` booking (10-min TTL). Returns `201 Booking` (or `200` on idempotent replay; `409` on capacity conflict).
- `POST /api/v1/bookings/:id/cancel` — Customer. Body: `{ reason? }`. Evaluates cutoff snapshot; transitions to `cancelled` + sets refund status. Returns `200 Booking`.

## Payments & Webhooks (`/api/v1/payments`, `/api/v1/webhooks`)
- `POST /api/v1/payments/checkout` — Customer. Body: `{ bookingId, vehicleReg, paymentMethod, acceptedPolicy, gatewayMode? }`. Creates server-side `Payment` attempt; in pilot sandbox mode verifies/processes via gateway adapter (or returns `payment_pending` / `payment_failed` / `reconciliation_required`).
- `POST /api/v1/webhooks/payments` — Public (HMAC `x-parkease-signature`, raw body, no JWT). Body: `{ eventId, bookingId, paymentReference, status, amount }`. Idempotently transitions payment + booking inside a transaction.

## Support Cases (`/api/v1/support-cases`)
- `GET /api/v1/support-cases` — Customer/Provider (own reported cases) or Admin (all).
- `POST /api/v1/support-cases` — Authenticated. Body: `{ bookingReference?, listingId?, category, message }`. Returns `201 SupportCase`.

## Provider Portal (`/api/v1/provider`) — Role `provider`, Tenant-scoped (`providerId`)
- `GET /api/v1/provider/profile` — Returns own `ProviderProfile`.
- `GET /api/v1/provider/listings` — Returns own listings (all statuses).
- `POST /api/v1/provider/listings` — Creates listing (`approvalStatus: 'pending_review'`, `isActive: false`). Returns `201 ParkingListing`.
- `PATCH /api/v1/provider/listings/:id` — Updates own listing (`404` if other tenant). Material edits revert `approved` -> `pending_review`. Capacity cannot drop below committed bookings (`409`).
- `GET /api/v1/provider/blocks` — Returns own availability blocks.
- `POST /api/v1/provider/blocks` — Creates block if `blockedSpaces <= unbookedSpaces` (`409` otherwise). Returns `201 AvailabilityBlock`.
- `DELETE /api/v1/provider/blocks/:id` — Deletes own block (`404` if other tenant). Returns `204`.
- `GET /api/v1/provider/bookings` — Returns bookings for own listings (provider summary projection).
- `PATCH /api/v1/provider/bookings/:id/status` — Body: `{ status: 'in_progress' | 'completed' }`. Updates own listing booking with actor + timestamp.

## Admin Console (`/api/v1/admin`) — Role `admin`
- `GET /api/v1/admin/overview` — Returns pending providers, pending listings, open support cases, reconciliation bookings, users, listings, audit events.
- `GET /api/v1/admin/search?q=...` — Audited cross-tenant search across users, listings, bookings, payment references.
- `POST /api/v1/admin/providers/:id/review` — Body: `{ decision: 'approved'|'rejected', reason }`.
- `POST /api/v1/admin/listings/:id/review` — Body: `{ decision: 'approved'|'rejected'|'changes_requested', reason }`.
- `POST /api/v1/admin/listings/:id/suspension` — Body: `{ suspend: boolean, reason }`.
- `POST /api/v1/admin/users/:id/suspension` — Body: `{ suspend: boolean, reason }`.
- `POST /api/v1/admin/support-cases/:id/resolve` — Body: `{ notes }`.
- `POST /api/v1/admin/bookings/:id/reconcile` — Body: `{ action: 'confirm'|'refund', reason }`.
- `GET /api/v1/admin/audit-events` — Returns append-only audit events.

# ParkEase — Backend Requirements

Derived from [ParkEase PRD v1.0](file:///c:/Users/Student/Downloads/zip/public/assets/aistudio/ParkEase_MERN_Product_Requirements_Document_8c0d263b.pdf) and existing frontend contracts.

## Functional Requirements

| ID | Description | Source | Priority | Backend Impact | Status |
|---|---|---|---|---|---|
| REQ-001 | Visitor registers as customer with unique email, name, phone, password (min 6 chars). | PRD FR-AUTH-01 | P0 | `POST /api/v1/auth/register`, `User` model, password hashing | Done |
| REQ-002 | Registered user signs in and signs out; invalid creds return generic error; suspended accounts blocked. | PRD FR-AUTH-02 | P0 | `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `RefreshToken` | Done |
| REQ-003 | Provider registers with owner/business details; profile starts `pending` until admin approval. | PRD FR-AUTH-03 | P0 | `POST /api/v1/auth/register-provider`, `ProviderProfile` model | Done |
| REQ-004 | Protected routes enforce server-side RBAC and resource ownership; unauthenticated -> 401, wrong role -> 403, cross-tenant -> 404. | PRD FR-AUTH-04 | P0 | Auth, RBAC, tenant-context middlewares, scoped repositories | Done |
| REQ-005 | Password reset request issues single-use time-limited token; reset invalidates refresh tokens. | PRD FR-AUTH-05 | P1 | `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`, `PasswordReset` | Done |
| REQ-006 | Authenticated customer views and updates permitted profile fields (`name`, `phone`); immutable fields ignored/rejected. | PRD FR-USER-01 | P0 | `GET /api/v1/users/me`, `PATCH /api/v1/users/me` | Done |
| REQ-007 | Customer manages saved vehicles (type, Indian registration format validation, nickname); never exposed publicly. | PRD FR-USER-02 | P1 | `GET/POST/DELETE /api/v1/vehicles`, `SavedVehicle` model | Done |
| REQ-008 | Search approved & active listings by query, area, arrival/departure window, vehicle type, max price, covered filter, sort; returns computed available spaces. | PRD FR-SEARCH-01..05 | P0/P1 | `GET /api/v1/listings`, `GET /api/v1/listings/:id`, availability computation | Done |
| REQ-009 | Provider creates listings (`pending_review`, `isActive=false`) with capacity (>0 int), price (>0), hours, supported vehicles, instructions. | PRD FR-LIST-01..03 | P0 | `POST /api/v1/provider/listings`, validation | Done |
| REQ-010 | Provider updates own listing; material changes (`name`, `accessInstructions`) return approved listing to `pending_review`; capacity cannot drop below committed bookings. | PRD FR-LIST-04 | P0 | `PATCH /api/v1/provider/listings/:id` | Done |
| REQ-011 | Provider manages availability blocks on own listings; cannot block more spaces than currently unbooked in window. | PRD FR-LIST-04 | P0 | `GET/POST/DELETE /api/v1/provider/blocks`, `AvailabilityBlock` | Done |
| REQ-012 | Provider views upcoming and historical bookings for own listings only (summary projection). | PRD FR-LIST-05 | P0 | `GET /api/v1/provider/bookings` | Done |
| REQ-013 | System calculates bookable capacity for requested window from operating hours, total capacity, active holds, confirmed/in-progress bookings, and blocks. | PRD FR-BOOK-01 | P0 | Availability domain service | Done |
| REQ-014 | Authenticated customer creates a 10-minute atomic hold booking with idempotency key; prevents over-capacity under concurrent requests. | PRD FR-BOOK-02..03 | P0 | `POST /api/v1/bookings/holds`, transactional slot/booking reservation | Done |
| REQ-015 | Booking stores price breakdown snapshot (`durationHours`, `hourlyRate`, `baseAmount`, `platformFee`, `gstAmount`, `totalAmount`) and cancellation policy snapshot. | PRD FR-BOOK-04..05 | P0 | Booking quote & snapshot service | Done |
| REQ-016 | Customer cancels eligible booking; server evaluates cutoff policy and sets refund eligibility/status (`refund_pending`/`refunded` or non-refundable). | PRD FR-BOOK-06 | P0 | `POST /api/v1/bookings/:id/cancel` | Done |
| REQ-017 | Provider updates own listing booking status (`in_progress` check-in, `completed`) recording actor and timestamp. | PRD FR-BOOK-07 | P1 | `PATCH /api/v1/provider/bookings/:id/status` | Done |
| REQ-018 | Customer initiates payment attempt for held/pending booking; server records `Payment` attempt linked to booking. | PRD FR-PAY-01 | P0 | `POST /api/v1/payments/checkout` | Done |
| REQ-019 | Payment outcome verified server-side via signed webhook (`HMAC`) or trusted gateway verification; deduped by unique gateway event ID. | PRD FR-PAY-02..04 | P0 | `POST /api/v1/webhooks/payments`, `WebhookEvent`, `Payment` | Done |
| REQ-020 | Paid-but-unconfirmable capacity conflicts enter `reconciliation_required` without double-charging. | PRD s10, FR-PAY-03 | P0 | Booking/Payment reconciliation state | Done |
| REQ-021 | Customer views own current, past, and cancelled booking history with live server status. | PRD FR-NOTIF-01, FR-HIST-01 | P0 | `GET /api/v1/bookings`, `GET /api/v1/bookings/:id` | Done |
| REQ-022 | Notification events queued on state transitions; delivery failures logged and never roll back bookings. | PRD FR-NOTIF-02 | P1 | `NotificationLog`, outbox/worker notification handler | Done |
| REQ-023 | Customer submits support case linked to booking/listing and receives tracking reference (`SUP-2026-XXX`). | PRD FR-SUP-01 | P1 | `POST /api/v1/support-cases`, `GET /api/v1/support-cases` | Done |
| REQ-024 | Customer submits review for eligible completed booking; updates listing rating/reviewCount. | PRD s13/s14 | P1 | `POST /api/v1/listings/:id/reviews`, `GET /api/v1/listings/:id/reviews` | Done |
| REQ-025 | Admin reviews provider applications and listings (`approved`, `rejected`, `changes_requested`) with mandatory reason and audit event. | PRD FR-ADM-01 | P0 | `GET /api/v1/admin/overview`, `POST /api/v1/admin/providers/:id/review`, `POST /api/v1/admin/listings/:id/review` | Done |
| REQ-026 | Admin searches users, listings, bookings, and payment references (permissioned, audited). | PRD FR-ADM-02 | P0 | `GET /api/v1/admin/search` | Done |
| REQ-027 | Admin suspends/reactivates users or listings with mandatory reason and audit event. | PRD FR-ADM-03 | P0 | `POST /api/v1/admin/users/:id/suspension`, `POST /api/v1/admin/listings/:id/suspension` | Done |
| REQ-028 | Admin resolves support cases and reconciles `reconciliation_required` bookings (`confirm` or `refund`) with audit trail. | PRD FR-ADM-04, s10 | P1/P0 | `POST /api/v1/admin/support-cases/:id/resolve`, `POST /api/v1/admin/bookings/:id/reconcile` | Done |
| REQ-029 | Append-only `AuditEvent` recorded for sensitive auth, listing, booking, payment, and admin actions. | PRD FR-ADM-05, s18 | P0 | `AuditEvent` repository + `GET /api/v1/admin/audit-events` | Done |
| REQ-030 | Scheduled hold-expiry sweep releases expired `held` / `payment_pending` holds idempotently. | PRD s11.5 | P0 | Background worker `holdExpiryJob` | Done |
| REQ-031 | **ASSUMPTION:** Demo/pilot endpoints (`quick-switch` dev helper or `reset-demo` gated to non-production) if enabled for AI Studio UI parity. | Frontend `AuthView.tsx` | P1 | `POST /api/v1/dev/reset` (disabled in `NODE_ENV=production`) | Done |

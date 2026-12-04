# ParkEase — Technical Architecture

Derived from [ParkEase SaaS Architecture](file:///c:/Users/Student/Downloads/zip/public/assets/aistudio/ParkEase_SaaS_Architecture_81f3deab.pdf) (Diagrams 1–7).

## System Overview

- **Style:** Modular monolith (Express API + Background Worker sharing one codebase and one transactional boundary).
- **Tenancy model:** Shared database, shared schema, logical isolation via `providerId` (for Provider tenants) and `customerId` (for Customer-owned records).
- **API prefix:** `/api/v1`

## Request & Data Flow

```text
React SPA / Webhook Caller
   ↓
Middleware Pipeline
  (Request ID + JSON Logger -> Security Headers + CORS -> Rate Limiter -> Body Parser / Raw Body for Webhooks)
   ↓
AuthN + Tenant Context Middleware
  (Verify JWT Bearer -> Load User & ProviderProfile from DB -> Build RequestContext { userId, role, tenantId })
   ↓
RBAC & Ownership Policy + Input Validation
   ↓
Controller (HTTP mapping only)
   ↓
Service (Business rules, state machine, pricing, transactions)
   ↓
Scoped Repository (Injects providerId / customerId filter automatically)
   ↓
Database (MongoDB Atlas replica set in prod; node:sqlite ACID adapter in local zero-dependency mode)
```

## Domain Modules

1. `auth` — Registration, login, token rotation, logout, password reset (`P1`).
2. `users` — Customer profile & saved vehicles.
3. `providers` — Provider onboarding profile (`pending` -> `approved`/`rejected`).
4. `listings` — Public approved search/detail + provider listing CRUD & material-change re-review.
5. `availability` — Operating hours check, overlapping bookings/holds/blocks capacity math, provider blocks.
6. `bookings` — Atomic 10-min hold creation, idempotency, state machine, cancellation & refund eligibility.
7. `payments` — Payment initiation, HMAC webhook verification, idempotent event deduplication, reconciliation state.
8. `support` — Support cases & customer reviews.
9. `admin` — Review queues, suspensions, cross-tenant lookup, reconciliation override, append-only `AuditEvent`.
10. `jobs` — Background worker loops: hold-expiry sweep, pending-payment reconciliation, notification delivery log.

## Tenant Isolation Boundary (Diagram 4)

- Client-supplied `providerId`, `customerId`, `userId`, or `role` in body/query/headers are **ignored** for authorization.
- `tenantId` (`providerId`) is resolved server-side from the authenticated user's record.
- `ScopedRepository` enforces `{ providerId }` on tenant collections (`parking_listings`, `availability_blocks`, `bookings` for providers) and `{ customerId }` on customer collections (`vehicles`, `bookings` for customers).
- Cross-tenant read/write attempts return `404 Not Found` (no existence leakage) and log a security event.

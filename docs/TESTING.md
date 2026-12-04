# ParkEase — Testing Strategy

Uses Node.js built-in `node:test` and `node:assert/strict` (run via `tsx --test` or `node --test`) against the live Express app with isolated temporary SQLite databases per test suite.

## Test Suites

1. **Unit Tests (`backend/tests/unit/`)**
   - Availability overlap math, operating-hours checks, price breakdown & cancellation cutoff evaluation.
   - Password hashing (`scrypt`), JWT signing/expiry/verification, NoSQL operator sanitization.
2. **Integration & Security Tests (`backend/tests/integration/`)**
   - **Auth & RBAC:** Registration, login, refresh rotation & reuse revocation, logout, suspended user rejection, role gates (`visitor`/`customer`/`provider`/`admin`).
   - **Tenant Isolation:** Provider A attempting to read/edit/block/check-in Provider B's listing, block, or booking receives `404` with zero data leakage. Customer A accessing Customer B's booking/vehicle receives `404`.
   - **Concurrency & Idempotency (PRD Release Gate):**
     - `N` parallel hold requests for a listing with capacity `1` confirm at most `1` hold; all others receive `409 Conflict`.
     - Duplicate `Idempotency-Key` returns the same booking without double-reserving capacity.
   - **Payments & Webhooks:**
     - Client redirect cannot confirm booking; HMAC-signed webhook confirms booking; duplicate webhook `eventId` is idempotently ignored; paid-after-expiry/capacity-conflict transitions to `reconciliation_required`.
   - **Provider & Admin Workflows:**
     - Listing submission (`pending_review`), admin approve/reject/suspend with mandatory audit trail, capacity reduction guard, availability block guard, hold expiry worker job.

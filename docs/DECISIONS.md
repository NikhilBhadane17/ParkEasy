# ParkEase — Architecture & Design Decisions

## DEC-001
- **Decision:** Modular monolith (`Express` API + background worker inside `backend/`) rather than microservices.
- **Why:** Matches Architecture Diagrams 1 & 7 and pilot scale (100 concurrent sessions); booking, availability, and payment share one ACID consistency boundary.
- **Alternatives considered:** Separate microservices for booking/payment/search.
- **Impact:** Single deployable codebase with strict module + scoped-repository boundaries.
- **Date:** 2026-12-04

## DEC-002
- **Decision:** Shared database, shared schema with `providerId` / `customerId` enforced in a Scoped Repository Layer.
- **Why:** Architecture Diagram 4 explicitly selects shared-schema multi-tenancy because customers book across providers and providers are small pilot entities.
- **Alternatives considered:** Database-per-tenant, schema-per-tenant.
- **Impact:** Every tenant/customer repository call requires a server-derived `RequestContext` and injects `providerId` or `customerId` filters.
- **Date:** 2026-12-04

## DEC-003
- **Decision:** Dual storage adapter with `node:sqlite` (`BEGIN IMMEDIATE` ACID transactions) as default local driver when `MONGODB_URI` is not configured, while preserving MongoDB/Atlas-compatible repository boundaries.
- **Why:** Local workspace has Node.js v24.11.1 (`node:sqlite`, `node:test`) and `express` installed, with no local `mongod`/`redis-server`/`docker` and no network `npm install`. Using `node:sqlite` provides real persistent ACID concurrency safety immediately while keeping the repository contract ready for MongoDB Atlas (`STORAGE_DRIVER=mongodb`).
- **Alternatives considered:** In-memory JSON only (not concurrency-safe or persistent across processes), requiring external MongoDB/Redis before code can run or pass tests.
- **Impact:** Full API, concurrency hold tests, and worker jobs run locally out-of-the-box; MongoDB adapter configuration documented for production.
- **Date:** 2026-12-04

## DEC-004
- **Decision:** Adopt frontend pilot commercial/policy defaults for PRD open questions #3, #5, #6, #7, #11.
- **Why:** `src/data/seedData.ts` and `src/utils/availability.ts` already implement both `commercial` and `residential` facilities, full online payment (`UPI`/`Card`), `₹15` platform fee + `18%` GST on fee (`₹2.70`), listing-level `cancellationCutoffHours` (1–2h) with full refund before cutoff, `10-minute` hold TTL, and `instantConfirm: true` after verified payment.
- **Alternatives considered:** Blocking implementation for commercial sign-off.
- **Impact:** Backend pricing, policy snapshots, and checkout match existing frontend behavior; fee/TTL constants live in config for easy adjustment.
- **Date:** 2026-12-04

## DEC-005
- **Decision:** Zero new third-party npm dependencies beyond already installed packages (`express`, `dotenv`, `tsx`, `typescript`, `jws`/`cookie`, Node built-in `crypto`, `sqlite`, `test`).
- **Why:** Follows Prompt Section 26 (dependency rule) and respects the local offline environment where `npm install` cannot run from sandbox.
- **Alternatives considered:** Adding `mongoose`, `zod`, `helmet`, `cors`, `bcryptjs`, `bullmq` to `package.json` without being able to run or test them locally.
- **Impact:** Security headers, CORS, rate limiting, schema validation, scrypt password hashing, JWT (HMAC-SHA256 via `node:crypto`), and background worker queues are implemented cleanly with zero unverified dependencies.
- **Date:** 2026-12-04

## DEC-006
- **Decision:** JWT access token (15 min) in memory / `Authorization: Bearer` + rotating opaque refresh token in `httpOnly`, `SameSite=Lax` (or `Strict`), `Secure` (in prod) cookie.
- **Why:** Matches Architecture Diagram 2. Includes `tokenVersion` check and refresh-token reuse detection.
- **Alternatives considered:** Long-lived JWT in `localStorage`.
- **Impact:** Auth endpoints issue short-lived access tokens and rotate refresh cookies; logout revokes the refresh token family.
- **Date:** 2026-12-04

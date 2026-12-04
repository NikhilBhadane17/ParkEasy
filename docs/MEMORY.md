# PROJECT MEMORY

## Current State
- **Current backend status:** Complete for MVP (P0) and core P1 flows; all typechecks, unit/integration/concurrency tests, and live server smoke checks pass.
- **Current module:** All core modules implemented and verified.
- **Current implementation phase:** Phase 1 (MVP) + core P1 flows ready for pilot/frontend API wiring.

## Completed
- `/docs` context system (15 files including `MEMORY.md`).
- Backend config, structured JSON logger with redaction, `node:sqlite` WAL ACID database & seed (`backend/src/config/`).
- Security middleware pipeline: correlation ID, security headers, strict CORS, NoSQL/prototype sanitization, rate limiting, JWT + server-side tenant resolution (`backend/src/middlewares/`).
- Input validators (`backend/src/validators/schemas.ts`) and typed error envelope (`backend/src/utils/errors.ts`).
- Scoped repositories (`userRepository.ts`, `providerRepository.ts`, `bookingRepository.ts`, `supportRepository.ts`).
- Domain services (`authService`, `userService`, `providerService`, `searchService`, `bookingService`, `paymentService`, `supportService`, `adminService`).
- Controllers & `/api/v1` router (`authController`, `customerController`, `operationsController`, `routes/index.ts`).
- Background worker (`workerJobs.ts`, `worker.ts`) for hold-expiry sweeps and notification dispatch.
- Vite `/api` proxy (`vite.config.ts`) and typed frontend API client (`src/api/parkeaseApi.ts`).
- Unit & integration test suites (`backend/tests/unit/availability.test.ts`, `backend/tests/integration/api.test.ts` — 8/8 passing).

## In Progress
- None (ready for external vendor credentials or optional full frontend context switchover from `localStorage` to `parkeaseApi`).

## Important Decisions
- Modular monolith (`Express` API + worker) with shared-schema tenant scoping (`providerId`, `customerId`).
- `node:sqlite` (`BEGIN IMMEDIATE`) ACID adapter used locally when `MONGODB_URI` is absent; zero extra npm packages added.
- Pilot commercial/policy defaults adopted from frontend (`₹15` platform fee, `18%` GST on fee, `10-min` hold TTL, listing cutoff hours).

## Important Constraints
- No over-capacity confirmed bookings under concurrent requests.
- Browser redirect never confirms payment; HMAC webhook or server-side verification required.
- Client-supplied `providerId` / `customerId` / `role` ignored for authorization; cross-tenant lookups return `404`.
- External payment gateway, maps/geocoding, email/SMS, and S3 object storage vendors remain TBD per PRD open question #9.

## Known Issues
- `ParkEaseContext.tsx` currently uses `localStorage` by default; `src/api/parkeaseApi.ts` and Vite `/api` proxy are ready for wiring when running full-stack.
- External MongoDB Atlas + Redis/BullMQ adapters deferred until cluster/credentials are provisioned.

## Next Actions
- Wire `ParkEaseContext.tsx` actions to `src/api/parkeaseApi.ts` if replacing `localStorage` simulation in browser UI.
- Configure production `.env` secrets and external vendor adapters (payment gateway, email/SMS, S3, MongoDB Atlas) when selected.

## Important Files
- `backend/src/app.ts` — Express bootstrap and DI wiring.
- `backend/src/server.ts` / `backend/src/worker.ts` — API and worker entrypoints.
- `backend/src/config/database.ts` — SQLite schema & `runInTransaction`.
- `backend/src/routes/index.ts` — `/api/v1` route table & RBAC middleware.
- `src/api/parkeaseApi.ts` — Frontend API client for `/api/v1`.

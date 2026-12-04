# ParkEase — Backend TODO

- [x] Inspect PRD, SaaS Architecture PDFs, and existing React frontend
- [x] Create `/docs` AI context documentation (15 files including `MEMORY.md`)
- [x] Backend config, structured logger, error classes, and database schema/seed (`backend/src/config`, `models`, `repositories`)
- [x] Security middleware (headers, CORS, sanitization, rate limit, correlation ID, error handler)
- [x] Identity & Access module (`auth` register/login/refresh/logout/password-reset + RBAC + tenant context)
- [x] Customer profile & saved vehicles module
- [x] Provider profile & listing CRUD + availability blocks module
- [x] Public discovery search, listing detail & reviews module (with pagination & filtering)
- [x] Availability calculator & concurrency-safe atomic booking holds + cancellation
- [x] Payments checkout, HMAC-verified idempotent webhook, reconciliation state
- [x] Support cases & admin console (review queue, suspensions, cross-tenant search, reconcile, audit log)
- [x] Background worker (`holdExpiryJob`, `flushNotificationQueue`)
- [x] Unit, integration, tenant-isolation, validation, and concurrency test suite (8/8 passing)
- [x] Vite `/api` proxy & typed frontend API client (`src/api/parkeaseApi.ts`)
- [ ] Optional: Switch `src/context/ParkEaseContext.tsx` from `localStorage` state to live `parkeaseApi` calls
- [!] External MongoDB Atlas, Redis/BullMQ, Payment Gateway, Maps, Email/SMS, and S3 integrations — waiting for vendor selection & credentials (PRD open question #9)

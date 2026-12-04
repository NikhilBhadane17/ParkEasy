# ParkEase — Project Context

- **Project name:** ParkEase
- **Purpose:** Smart Parking Discovery & Reservation Marketplace (India pilot, Bengaluru) connecting drivers with verified parking providers.
- **Target users:**
  - **Visitor / Driver (`customer`):** Searches approved parking by destination/time/vehicle, holds & pays for slots, views booking history, manages saved vehicles, submits reviews & support cases.
  - **Parking Provider (`provider` — Tenant Admin):** Registers facility profile (pending admin approval), creates/edits listings, manages availability blocks, views own bookings, updates check-in/completion status.
  - **Platform Administrator (`admin`):** Reviews provider applications & listings, suspends/reactivates users & listings, searches cross-tenant records, resolves support cases, reconciles payment/booking exceptions, views append-only audit log.
- **Core modules:**
  1. Identity & Access (`auth`, `users`, `refresh_tokens`, `password_resets`)
  2. Customer Profile & Vehicles (`users`, `vehicles`)
  3. Provider & Listing (`provider_profiles`, `parking_listings`)
  4. Search & Discovery (`search` over approved + active listings)
  5. Availability & Inventory (`availability_blocks`, time-window capacity + atomic holds)
  6. Booking (`bookings`, state machine, cancellation policy snapshot)
  7. Payments & Reconciliation (`payments`, `webhook_events`, idempotent transitions)
  8. Support & Reviews (`support_cases`, `reviews`)
  9. Admin & Audit (`audit_events` append-only, moderation, reconciliation)
  10. Background Worker (`hold-expiry`, `reconcile`, `notifications`, `analytics`)
- **Technology stack:**
  - Frontend: React 19, TypeScript, Tailwind CSS v4, Vite (`src/`)
  - Backend: Node.js + Express (modular monolith + worker process in `backend/`)
  - Database: Target MERN (`MongoDB` Atlas replica set + `Redis` / BullMQ); local dev/test runtime also supports built-in `node:sqlite` ACID adapter when `MONGODB_URI` is absent.
- **Backend architecture:** Modular monolith (`Routes -> Controllers -> Services -> Scoped Repositories -> Database`) with strict tenant (`providerId`) and owner (`customerId`) isolation.
- **Authentication strategy:** Email/password (`scrypt` / `argon2id` hash) + short-lived JWT access token (15m, Bearer header) + rotating opaque `httpOnly` refresh token cookie (7d, hashed in DB, `tokenVersion` revocation).
- **Authorization strategy:** Deny-by-default server-side RBAC + ownership checks; `providerId` derived server-side from `UserAccount`/`ProviderProfile`, never trusted from client payload.
- **Important integrations:** Payment gateway (webhook-verified, sandbox simulator for pilot), Maps/Geocoding (area/address fallback when unconfigured), Email/SMS (queued, non-blocking).
- **Current implementation status:** Frontend complete with `localStorage` simulation (`src/context/ParkEaseContext.tsx`); `/docs` context initialized; `backend/` implementation starting.
- **Current development phase:** Phase 1 (MVP) + core P1 flows supported by existing frontend (`vehicles`, `support_cases`, `reviews`, `check-in/complete`).
- **Important constraints:** No over-capacity confirmed bookings (concurrency-safe atomic holds); browser redirect never confirms payment; no card data stored; audit events append-only; no unrequested npm dependencies in sandboxed local setup.

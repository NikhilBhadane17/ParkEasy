# ParkEase

Smart Parking Discovery & Reservation Marketplace (India Pilot) — React + TypeScript frontend with an Express + Node.js modular-monolith backend.

## Tech Stack
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite (`src/`)
- **Backend:** Node.js (v24+), Express 4, TypeScript (`tsx`), `node:sqlite` ACID store (`backend/`)
- **Target Cloud Stack:** MongoDB Atlas replica set, Redis/BullMQ, S3 object storage (see `docs/ARCHITECTURE.md`)

## Prerequisites
- Node.js `>= 22` (tested on `v24.11.1`)
- npm

## Installation & Environment Setup
1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` and customize secrets as needed (safe development defaults exist for local testing).

## Running Locally
- **Start Backend API (port 4000):** `npm run backend:dev`
- **Start Background Worker:** `npm run backend:worker`
- **Start Frontend (port 3000, proxies `/api` to `:4000`):** `npm run dev`

## Testing & Verification
- **Backend tests (unit, concurrency, tenant isolation, webhooks, admin):** `npm run backend:test`
- **Backend typecheck:** `npm run backend:lint`
- **Frontend typecheck:** `npm run lint`
- **Frontend production build:** `npm run build`

## Documentation & Project Structure
- `docs/` — Persistent AI & engineering context (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `MEMORY.md`, `TODO.md`, etc.)
- `backend/src/` — `config/`, `models/`, `repositories/`, `services/`, `controllers/`, `routes/`, `middlewares/`, `validators/`, `jobs/`, `utils/`, `constants/`, `app.ts`, `server.ts`, `worker.ts`
- `backend/tests/` — `unit/` and `integration/` suites
- `src/` — React SPA + typed API client (`src/api/parkeaseApi.ts`)

## Deployment
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production environment variables, health check (`GET /api/v1/health`), and Atlas/Redis configuration.

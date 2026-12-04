# ParkEase — Deployment & Operations

## Environment Variables (see `.env.example`)
- `PORT`: API server port (default `4000`).
- `NODE_ENV`: `development` | `test` | `production`.
- `APP_URL`: Frontend origin URL (`http://localhost:3000`).
- `CORS_ORIGINS`: Comma-separated allowed origins.
- `JWT_ACCESS_SECRET`: HMAC secret for 15-min access JWTs (required in prod).
- `COOKIE_SECRET`: Secret for signing/securing cookies.
- `PAYMENT_WEBHOOK_SECRET`: HMAC-SHA256 secret for verifying `/api/v1/webhooks/payments`.
- `STORAGE_DRIVER`: `sqlite` (default local/test) or `mongodb` (Atlas replica set).
- `SQLITE_PATH`: Path to local SQLite DB file (default `backend/data/parkease.sqlite`).
- `MONGODB_URI`: MongoDB Atlas replica set URI (used when `STORAGE_DRIVER=mongodb`).
- `REDIS_URL`: Optional Redis connection URL for BullMQ queues/rate limiting.
- `HOLD_TTL_MINUTES`: Default `10`.
- `PLATFORM_FEE_INR`: Default `15`.
- `GST_RATE`: Default `0.18`.

## Local Development
- Run API server: `npm run backend:dev` (port `4000`)
- Run Background Worker: `npm run backend:worker`
- Run Frontend: `npm run dev` (port `3000`, proxies `/api` to `4000`)
- Run Backend Tests: `npm run backend:test`

## Health Checks & Monitoring
- `GET /api/v1/health` returns `{ status: "ok", db: "connected", driver }`.
- Structured JSON logs include `timestamp`, `level`, `correlationId`, `method`, `path`, `statusCode`, `durationMs`, `actorId`, `providerId`.

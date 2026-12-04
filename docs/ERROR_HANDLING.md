# ParkEase — Error Handling

## Standard Error Envelope

All errors pass through centralized `errorHandler` middleware and return:

```json
{
  "success": false,
  "message": "Human-readable message",
  "code": "MACHINE_READABLE_CODE",
  "errors": [],
  "correlationId": "req_..."
}
```

## Standard Error Codes & HTTP Statuses

| Code | HTTP Status | Usage |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Malformed JSON, missing/invalid fields, format failures |
| `UNAUTHORIZED` | 401 | Missing, expired, or invalid token; invalid credentials |
| `FORBIDDEN` | 403 | Role not permitted, suspended user, unaccepted policy |
| `NOT_FOUND` | 404 | Resource missing or outside tenant/owner scope (no leakage) |
| `CONFLICT` | 409 | Duplicate email, over-capacity, invalid state transition, capacity below committed |
| `UNPROCESSABLE_ENTITY` | 422 | Business rule failure (e.g., outside operating hours, unsupported vehicle) |
| `RATE_LIMITED` | 429 | Too many requests / login lockout |
| `INTERNAL_ERROR` | 500 | Unexpected server failure (stack trace hidden in non-dev) |

## Rules
- Never return raw stack traces, SQL/DB errors, or internal file paths in responses when `NODE_ENV=production`.
- Controllers never build ad-hoc error payloads; they throw typed `AppError` subclasses or pass `next(err)`.

# ResumeTailor AI — Backend

Express + TypeScript + Prisma + PostgreSQL + Redis backend for ResumeTailor AI.

## Stack

- Node.js 20+, TypeScript (strict, NodeNext)
- Express 4
- Prisma 5 + PostgreSQL
- Redis (ioredis) + BullMQ (workers in later phases)
- Zod validation
- Pino logging (pretty in dev)
- Helmet, CORS, rate limiting, cookie-parser
- JWT auth scaffolding (access + refresh, HTTP-only refresh cookie)

## Phase 1 + 2 status

**Phase 1 — Foundation** ✅
- Project structure following the spec (`src/{config,routes,controllers,middlewares,utils,constants,database,types,modules}`).
- Strict Zod-validated env (`src/config/env.ts`) — server refuses to boot on bad config.
- Standardized success/error response envelope (`ApiResponse`) + central error middleware (Zod + Prisma errors normalized).
- Request ID, pino-http logging, Helmet, CORS, rate limiting, cookie-parser, compression.
- Validation middleware (`validate({ body, query, params })`).
- Health endpoints (`/health/live`, `/health/ready`).
- Full Prisma schema for Phase 1 models (User, Session, Resume, ResumeVersion, JobDescription, ResumeAnalysis, ATSScore, BulletSuggestion, AIUsage, CoverLetter, UploadedFile, ResumeExport, Notification) — soft delete, indexes, FKs.

**Phase 2 — Authentication** ✅
- `POST /auth/register` — Zod-validated (strong password), bcrypt(12) hash, issues access + refresh, sends email verification (dev stub logs link).
- `POST /auth/login` — credential verification with constant-time messaging; updates `lastLoginAt`.
- `POST /auth/refresh` — **rotating refresh tokens**: old `Session` row revoked, new one chained via `replacedById`. Replay of a revoked token revokes the entire user session chain (token-theft mitigation).
- `POST /auth/logout` — revokes current session, clears cookie.
- `POST /auth/logout-all` — revokes every active session for the authenticated user.
- `GET /auth/me` — returns current user (requires access token).
- `POST /auth/forgot-password` — always returns 200 (anti-enumeration). Stores hashed reset token, 1-hour TTL.
- `POST /auth/reset-password` — single-use token, hashes new password, revokes all sessions.
- `POST /auth/verify-email` + `POST /auth/resend-verification` — hashed 24-hour tokens.
- New Prisma models: `PasswordResetToken`, `EmailVerificationToken`.
- `requireAuth` middleware + `requireRole('ADMIN')` guard.
- Strict auth rate limiter (20 attempts / 15 min) on login, register, password & verification routes.

> **CSRF**: refresh token cookie uses `httpOnly`, `secure` (prod), `sameSite=lax`, scoped to `/api/v1/auth`. Since the access token lives only in the JS-controlled `Authorization` header (not in cookies), the API is not CSRF-vulnerable for authenticated calls. SameSite=Lax + path scoping protects the `/auth/refresh` endpoint against cross-origin form posts. Move to `sameSite=none` + an explicit CSRF token if you ever serve the frontend on a fully separate registrable domain.

> **Google OAuth** is intentionally stubbed (`TODO(phase-2.1)`) — add when client credentials are configured.

> **Email sending** is a dev stub (`src/modules/auth/email.service.ts`) that logs verification & reset links. Swap in Resend / SES in Phase 11.

Phases 3+ scaffold (modules, services, repositories, workers, queues, ai, prompts) is in place for incremental implementation.

## Getting started

```bash
# 1. Install deps
npm install

# 2. Copy env and fill secrets
cp .env.example .env
#   - set DATABASE_URL to your local Postgres
#   - set REDIS_URL (or skip — server boots without Redis)
#   - generate JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (≥32 chars each)

# 3. Initialize the database
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run db:seed         # creates admin@resumetailor.ai / ChangeMe123!

# 4. Run the dev server
npm run dev
# → http://localhost:4000/api/v1/health/live
```

## Scripts

| Script              | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Watch-mode dev server (tsx)           |
| `npm run build`     | Compile to `dist/`                    |
| `npm start`         | Run compiled server                   |
| `npm run typecheck` | TypeScript no-emit check              |
| `npm run lint`      | ESLint                                |
| `npm run format`    | Prettier write                        |
| `npm run prisma:*`  | Prisma generate / migrate / studio    |
| `npm run db:seed`   | Seed admin user                       |

## Response shape

**Success**

```json
{ "success": true, "message": "OK", "data": {}, "meta": { "requestId": "..." } }
```

**Error**

```json
{ "success": false, "message": "...", "errorCode": "VALIDATION_ERROR", "errors": [{ "field": "email", "message": "Invalid email" }] }
```

All errors are funneled through `src/middlewares/error.middleware.ts`. Throw `ApiError.*` helpers or any `Error`; the middleware normalizes the response.

## Folder map

```
src/
├── app.ts                    # Express app factory
├── server.ts                 # Bootstrap + graceful shutdown
├── config/                   # env, logger
├── constants/                # httpStatus, errorCodes
├── controllers/              # HTTP controllers (Phase 1: health)
├── database/                 # prisma & redis clients
├── middlewares/              # error, validate, requestId, rateLimit, notFound
├── routes/                   # route registration
├── types/                    # global type augmentations
├── utils/                    # ApiError, ApiResponse, asyncHandler
└── modules/ services/ repositories/ workers/ queues/ ai/
    prompts/ interfaces/ validators/ schemas/   # populated in later phases
prisma/
├── schema.prisma
└── seed.ts
```

## Roadmap

- Phase 2.1 — Google OAuth (`/auth/google`, `/auth/google/callback`).
- Phase 3 — Dashboard module APIs, user profile updates.
- Phase 4+ — see the spec.

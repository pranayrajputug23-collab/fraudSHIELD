# FraudShield Backend

FraudShield is a modular REST backend that records financial transactions, evaluates them with configurable deterministic fraud rules, and creates risk assessments and fraud alerts. It is a portfolio project, not a production fraud service: scores are heuristics, not calibrated probabilities, and the project does not include machine learning or payment settlement.

## Live Demo

**[Open the FraudShield dashboard](https://fraudshield-1-bwap.onrender.com)**

- Frontend website: [https://fraudshield-1-bwap.onrender.com](https://fraudshield-1-bwap.onrender.com)
- Backend API: [https://fraudshield-y5l3.onrender.com](https://fraudshield-y5l3.onrender.com)
- Swagger API documentation: [https://fraudshield-y5l3.onrender.com/api/docs](https://fraudshield-y5l3.onrender.com/api/docs)
- Backend health check: [https://fraudshield-y5l3.onrender.com/api/health](https://fraudshield-y5l3.onrender.com/api/health)

## Features

- JWT registration, login, protected user profiles, and role-based access (`USER`, `ANALYST`, `ADMIN`).
- Transaction creation, owner-aware retrieval, pagination, and idempotent requests.
- PostgreSQL persistence through Prisma, with the initial migration in source control.
- Five database-configurable rule thresholds and weights, risk scoring, and risk assessments.
- Fraud rule administration and automatic alert generation for review/block decisions.
- Alert status management and audit history.
- Swagger UI, Docker Compose services for PostgreSQL and Redis, and mocked-Prisma HTTP e2e tests.

## Technology

NestJS 11, TypeScript, PostgreSQL 17, Prisma 6, Redis 7, Passport JWT, Swagger/OpenAPI, Jest, Supertest, and Docker Compose. Redis is provisioned for future use; the current API does not use Redis or BullMQ.

## Architecture

NestJS modules separate API, business logic, and persistence concerns. Controllers validate and route HTTP requests; services implement transaction, risk, alert, and user workflows; PrismaService provides PostgreSQL access. Authentication uses a JWT Passport strategy and reusable role guard/decorator. A global validation pipe rejects unknown request fields. A centralized exception filter returns structured errors without returning stack traces.

```text
src/
  modules/
    auth/             Registration, login, JWT strategy
    users/            Authenticated profile
    health/           Health check
    transactions/     Transaction APIs and DTOs
    risk-engine/      Rule evaluation, scoring, risk assessments
    fraud-rules/      Rule administration and DTOs
    fraud-alerts/     Alert APIs, status changes, audit history
    prisma/           PrismaService and module
  shared/
    auth/             JWT guard, roles guard, @Roles decorator
    filters/          Central exception filter
prisma/
  schema.prisma
  migrations/         Checked-in PostgreSQL migrations
test/                 HTTP e2e tests with mocked Prisma
```

## Requirements

- Windows 11, PowerShell, Node.js 20 or later, and npm.
- Docker Desktop with Docker Compose v2.

## Windows setup

From the project directory in PowerShell:

```powershell
Copy-Item .env.example .env
notepad .env
npm.cmd ci
npx prisma generate
docker compose up -d postgres redis
npx prisma migrate deploy
npm.cmd run start:dev
```

Edit `.env` before starting the services. Set a unique local `POSTGRES_PASSWORD` and a random `JWT_SECRET` of at least 32 characters. The Compose file builds its container connection URL from `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`; use URL-safe password characters (`A-Z`, `a-z`, `0-9`, `_`, `-`, `.`) so reserved URL characters cannot break that URL. For the host-run API, `DATABASE_URL` must use `localhost` and the published PostgreSQL port (`5433` by default).

The checked-in `init_fraudshield` migration is applied by `prisma migrate deploy`. For a fresh database, do not generate a second initial migration. The command preserves existing database contents and does not reset the database.

The API listens at [http://localhost:3100](http://localhost:3100) by default. Health check: `GET /api/health`. Swagger UI: [http://localhost:3100/api/docs](http://localhost:3100/api/docs). Swagger JSON: [http://localhost:3100/api/docs-json](http://localhost:3100/api/docs-json).

## Docker Compose

The example configuration publishes PostgreSQL on host port `5433`, Redis on `6379`, and the API on `3100`. Inside the Compose network the API connects to PostgreSQL at `postgres:5432` and Redis at `redis:6379`.

For the full stack, first prepare `.env`, install the local Prisma CLI, and apply the checked-in migration to the running database:

```powershell
docker compose up -d postgres redis
npm.cmd ci
npx prisma generate
npx prisma migrate deploy
docker compose up --build -d api
```

View service state and logs with `docker compose ps` and `docker compose logs -f api`. Stop containers with `docker compose down`; named database/cache volumes remain intact.

## Environment variables

`.env.example` contains placeholders only. Copy it to `.env` and replace the placeholders locally. Never commit `.env` or real credentials.

| Variable | Purpose | Example default |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode | `development` |
| `PORT` | API port (host and container) | `3100` |
| `POSTGRES_DB` | PostgreSQL database | `fraudshield` |
| `POSTGRES_USER` | PostgreSQL user | `fraudshield` |
| `POSTGRES_PASSWORD` | Local PostgreSQL password | Placeholder; replace locally |
| `POSTGRES_PORT` | Published host port | `5433` |
| `DATABASE_URL` | Host-run Prisma connection URL | Localhost on port `5433` |
| `REDIS_HOST` | Redis host | `localhost` (Compose uses `redis`) |
| `REDIS_PORT` | Redis port | `6379` |
| `JWT_SECRET` | JWT signing secret | Placeholder; replace with a random secret |
| `JWT_EXPIRES_IN` | JWT lifetime | `15m` |

Redis authentication is not configured. Redis is not currently used by application code.

## Render and Neon deployment

For a straightforward Render deployment, use a **native Node web service** rooted at the repository. Set the following commands:

```text
Build: npm ci && npx prisma generate && npm run build
Start: npm run start:prod
Health check path: /api/health
```

The application binds to `0.0.0.0` and uses Render's `PORT` value; it defaults to `3100` for local development. Render supplies `PORT`, so do not set a fixed production port unless you have a specific reason.

Configure these service environment variables in Render:

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon **pooled** connection URI for application runtime; include SSL settings supplied by Neon. |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters. Store it in Render, never in Git. |
| `JWT_EXPIRES_IN` | No | Defaults to `15m`. |
| `NODE_ENV` | Recommended | Set to `production`. |
| `PORT` | Render-managed | Render provides this to the service. |
| `DATABASE_URL_UNPOOLED` | Yes, for Prisma CLI/migrations | Neon **direct** connection URI for the same project and branch as `DATABASE_URL`. |

Redis is not required by the current application at runtime; no Redis variables or service are needed on Render. PostgreSQL variables beginning with `POSTGRES_` are only used by the local Docker Compose stack.

Prisma Client generation is included in the build command and does not connect to the database. For deployment, apply the checked-in migrations with `prisma migrate deploy`; never use `migrate dev` against production. The Prisma schema uses `DATABASE_URL` for runtime connections and `DATABASE_URL_UNPOOLED` for Prisma CLI operations such as migrations. Set both to the same Neon project and branch, using Neon's pooled endpoint for runtime and direct endpoint for migrations. The pre-deploy command is:

```sh
npm run prisma:migrate:deploy
```

Prisma Migrate uses the direct URL while the running API continues using the pooled URL. Run migrations before directing production traffic to a newly provisioned database.

The existing multi-stage `Dockerfile` can be deployed as a Render Docker web service; Render builds it and runs its `CMD`. Its exposed port metadata is `10000`, Render's default, while the application still binds to the injected `PORT`. Native Node deployment is recommended for this project because it uses the existing npm build/start scripts and avoids maintaining a separate runtime-image deployment path. Docker Compose remains intended for local PostgreSQL/Redis development.

## API overview

All routes use the `/api` prefix. Protected endpoints expect `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public; always creates a USER |
| POST | `/api/auth/login` | Public |
| GET | `/api/users/me` | Authenticated |
| GET | `/api/users/role-check` | ADMIN, ANALYST |
| POST | `/api/transactions` | Authenticated |
| GET | `/api/transactions` | Authenticated; USER results scoped to caller |
| GET | `/api/transactions/:id` | Authenticated; USER access scoped to owner |
| GET | `/api/transactions/:id/risk-assessment` | Authenticated; USER access scoped to owner |
| GET | `/api/fraud-rules`, `/api/fraud-rules/:id` | ADMIN, ANALYST |
| POST | `/api/fraud-rules` | ADMIN |
| PATCH | `/api/fraud-rules/:id`, `/api/fraud-rules/:id/status` | ADMIN |
| GET | `/api/fraud-alerts`, `/api/fraud-alerts/:id`, `/api/fraud-alerts/:id/history` | ADMIN, ANALYST |
| PATCH | `/api/fraud-alerts/:id/status` | ADMIN, ANALYST |

Registration normalizes email, hashes the password with bcrypt, and never accepts a caller-selected role. Login returns a Bearer access token and safe user fields. Invalid credentials receive a generic unauthorized response.

### Create a transaction

Send a positive amount, supported transaction type (`GIFT_CARD_PURCHASE`, `GIFT_CARD_REDEMPTION`, or `PAYMENT`), and optional currency/merchant/device fields. `userId` and status are never taken from the request. Supply `Idempotency-Key` to make identical retries return the original transaction; reusing a key with a different payload returns 409.

Request:

```http
POST /api/transactions
Authorization: Bearer <accessToken>
Idempotency-Key: order-2026-0001
Content-Type: application/json

{
  "amount": 1250.50,
  "currency": "INR",
  "transactionType": "PAYMENT",
  "merchantName": "Example Market"
}
```

Example response when no rule triggers:

```json
{
  "id": "8a9279c6-91a4-4f64-93f3-5da962d1a201",
  "userId": "1dc34cc2-e56a-4c4b-9b0f-5e799264c10b",
  "deviceId": null,
  "amount": "1250.5",
  "currency": "INR",
  "transactionType": "PAYMENT",
  "status": "APPROVED",
  "merchantName": "Example Market",
  "createdAt": "2026-12-15T12:00:00.000Z",
  "updatedAt": "2026-12-15T12:00:00.000Z"
}
```

## Fraud scoring

`RiskEngineService` loads active `FraudRule` rows for each new evaluation. The five implemented rule names are:

1. `HIGH_TRANSACTION_AMOUNT` — transaction amount exceeds the configured threshold.
2. `TRANSACTION_VELOCITY` — transaction count for the user exceeds the threshold in a 10-minute window.
3. `MULTIPLE_ACCOUNTS_PER_DEVICE` — accounts associated with a device exceed the threshold.
4. `REPEATED_FAILED_TRANSACTIONS` — declined/flagged transaction count exceeds the threshold in a 15-minute window.
5. `REPEATED_GIFT_CARD_REDEMPTIONS` — gift-card redemption count exceeds the threshold in a 10-minute window.

An active rule contributes its configured `scoreWeight` when triggered. Contributions sum and the final score is capped at 100. Thresholds, weights, and active state are stored in `FraudRule`; the time windows are code constants. Levels and decisions are:

| Score | Risk level | Decision | Transaction status |
| --- | --- | --- | --- |
| 0–24 | LOW | APPROVE | APPROVED |
| 25–49 | MEDIUM | REVIEW | FLAGGED |
| 50–74 | HIGH | REVIEW | FLAGGED |
| 75–100 | CRITICAL | BLOCK | DECLINED |

The score is a deterministic rule-based heuristic, not machine learning and not a calibrated fraud probability. REVIEW and BLOCK decisions create one application-managed fraud alert; APPROVE does not. Alert severity follows the risk level. Alert states are `OPEN`, `INVESTIGATING`, and `RESOLVED`; the current schema has no false-positive state.

## Roles

- **USER:** register, log in, read own profile, create transactions, and access only own transaction history/details/assessments.
- **ANALYST:** read fraud rules and manage fraud alerts; may read transaction and assessment data across users under the current policy.
- **ADMIN:** analyst capabilities plus fraud-rule creation and modification.

Registration always assigns USER. There is no public endpoint for changing a user’s role. Fraud alerts do not yet support analyst assignment or investigation notes.

## Tests and checks

Run these from PowerShell:

```powershell
npm.cmd run build
npm.cmd test -- --runInBand
npm.cmd run test:e2e -- --runInBand
```

Unit tests live beside their source modules under `src/`. Supertest e2e tests live under `test/` and use mocked Prisma; they do not connect to PostgreSQL. `npm.cmd run lint` runs ESLint.

## Future improvements

- Add isolated PostgreSQL integration coverage for persistence and concurrent alert creation.
- Connect Redis to a background queue if asynchronous processing becomes necessary.
- Improve monitoring, structured logging, and operational health reporting.
- Calibrate rules and thresholds with suitable labeled data before any real-world use.

These are future directions only; Redis queues, analyst assignment, investigation notes, and machine-learning fraud detection are not implemented.

## Dashboard frontend

The `frontend/` directory contains a separate Next.js dashboard that integrates with this API. Start the backend on port 3100, then run:

```powershell
cd frontend
npm.cmd install
Copy-Item .env.example .env.local
npm.cmd run dev
```

Open `http://localhost:3000`. The frontend `.env.example` points to `https://fraudshield-y5l3.onrender.com/api`; set `NEXT_PUBLIC_API_URL=http://localhost:3100/api` in `frontend/.env.local` when using a local backend. See [frontend/README.md](frontend/README.md) for page, role, and deployment details. Dashboard summaries derived from a limited set of transactions or risk assessments are labeled as samples because the backend does not expose aggregate analytics.

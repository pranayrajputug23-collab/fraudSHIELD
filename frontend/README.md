# FraudShield Dashboard

Responsive Next.js dashboard for the existing FraudShield REST API. The frontend reads and writes through the API; it has no direct database access.

## Requirements

- Node.js 20.9 or newer and npm.
- FraudShield API reachable at the configured `NEXT_PUBLIC_API_URL`.

## Local setup (Windows PowerShell)

From the project root:

```powershell
cd frontend
npm.cmd install
Copy-Item .env.example .env.local
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000). The included `.env.example` points to the deployed API at `https://fraudshield-y5l3.onrender.com/api`. To use a local backend instead, set `NEXT_PUBLIC_API_URL=http://localhost:3100/api` in `.env.local`. The Next.js server proxies browser requests through `/backend-api`, so browser calls remain same-origin and do not depend on API CORS settings. Set `NEXT_PUBLIC_API_URL` in the frontend host's build environment as well. This value is public and contains no secret. Never put a JWT signing secret or database URL in a `NEXT_PUBLIC_` variable.

Deploy this as a Next.js Node service, not a static export: login cookies and API forwarding use server route handlers.

## Available commands

```powershell
npm.cmd run dev
npm.cmd run lint
npm.cmd run build
npm.cmd run start
```

## Pages

- `/login` and `/register` — API-backed registration and JWT login. New accounts receive the API's default `USER` role.
- `/dashboard` — totals from transaction/alert pagination metadata and clearly labeled samples for metrics derived from recent retrieved records. The backend has no aggregate analytics endpoint.
- `/transactions` and `/transactions/:id` — transaction filters, pagination, creation, detail, and risk assessment.
- `/fraud-alerts` and `/fraud-alerts/:id` — analyst/admin alert list, status update, transaction context, and audit history.
- `/fraud-rules` — rule list for analysts/admins; create, edit, enable, and disable controls for admins only.

The frontend follows API permissions: users only receive their own transactions; alert access requires `ADMIN` or `ANALYST`; rule reads allow `ADMIN` and `ANALYST`, while rule changes require `ADMIN`. The API remains the authorization authority.

## Authentication storage

The backend returns a JWT in its login response and does not issue a cookie. The Next.js server handles login, stores the JWT in an HttpOnly, same-site cookie, and forwards it as a bearer token for API requests. The browser never receives or stores the JWT. The cookie is cleared when the API rejects the session or the user signs out.

## API documentation

Swagger is served by the backend at [https://fraudshield-y5l3.onrender.com/api/docs](https://fraudshield-y5l3.onrender.com/api/docs) or locally at `http://localhost:3100/api/docs`.

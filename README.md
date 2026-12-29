# Vadodara Phone Buyback & Resale Platform

API-first second-hand mobile buyback and resale platform **strictly limited to Vadodara, Gujarat**.
Built with **Node.js + Express + TypeScript + PostgreSQL + Prisma + Socket.IO** (`/api`) and **React + TypeScript + Vite** (`/web`), designed so a **React Native** mobile app can consume the exact same `/api/v1` backend.

---

## Architecture Overview

- `api/`: Standalone Express + TypeScript REST API (`/api/v1/...`) + Socket.IO realtime consult queue + Prisma ORM.
- `web/`: React + TypeScript + Vite SPA (mobile-responsive) for Public, Consultant, Agent, and Admin portals.
- `deploy/`: Production Nginx reverse proxy & PM2 ecosystem configuration for Ubuntu VPS.

---

## Local Development Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+

### 1. Environment Variables
```bash
cp .env.example api/.env
cp .env.example web/.env
```
Update `api/.env` with your PostgreSQL `DATABASE_URL` and secrets.

### 2. Install Dependencies
```bash
npm install
```

### 3. Database Migration & Seed
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

Seeded accounts (for local testing):
- **Admin:** `admin@vadodaraphone.in` / `Admin@12345`
- **Consultant 1:** `consultant1@vadodaraphone.in` / `Staff@12345`
- **Consultant 2:** `consultant2@vadodaraphone.in` / `Staff@12345`
- **Agent 1:** `agent1@vadodaraphone.in` / `Staff@12345`
- **Customer:** Phone `+919876543210` (OTP login)

### 4. Run API & Web
```bash
# Terminal 1 (API on :4000)
npm run dev:api

# Terminal 2 (Web on :5173)
npm run dev:web
```

### 5. Run Tests
```bash
npm run test:api
```
Tests cover:
1. Claim race condition (concurrent claims -> exactly 1 winner via DB transaction/row lock)
2. IDOR protection on `GET /api/v1/leads/:id`
3. Admin role guard on `/api/v1/admin/*` and `/api/v1/team/*`

---

## API Endpoints (`/api/v1`)

All responses are JSON. Protected routes require either `httpOnly` access cookie (Web) or `Authorization: Bearer <token>` (React Native / API clients).

### Auth (`/api/v1/auth`)
- `GET /csrf-token` — Issue CSRF token for cookie-based web clients
- `POST /customer/otp/request` — Request hashed OTP for customer phone (rate-limited)
- `POST /customer/otp/verify` — Verify OTP & issue access + refresh tokens
- `POST /staff/login` — Email/password login for `consultant`, `agent`, `admin`
- `POST /refresh` — Rotate refresh token & issue new access token
- `POST /logout` — Revoke refresh token & clear cookies
- `GET /me` — Get authenticated user profile

### Leads (`/api/v1/leads`)
- `POST /` — Create buyback lead (`waiting_for_consultant` or `callback_pending` if no consultant on duty; triggers round-robin/alert)
- `GET /my` — Customer's own leads (IDOR-enforced)
- `GET /track/:trackingCode` — Public/customer minimal status check by tracking code + phone last 4 digits
- `GET /:id` — Lead detail (enforces owner for `customer`, assigned/permitted for `consultant`/`agent`, all for `admin`)

### Consult Queue (`/api/v1/consult-queue`)
- `GET /` — List waiting/assigned leads for consultants (`consultant`, `admin`)
- `POST /:leadId/claim` — Atomic claim with PostgreSQL row lock (`SELECT ... FOR UPDATE` / conditional update)
- `POST /:leadId/schedule-pickup` — Validate Vadodara pincode/area allowlist & schedule pickup (`pickup_scheduled`)
- `POST /:leadId/not-interested` — Mark lead `not_interested`
- `POST /:leadId/callback` — Mark lead `callback_pending`

### Pickups (`/api/v1/pickups`)
- `GET /my` — Assigned pickups for `agent`
- `GET /:id` — Pickup detail (assigned agent or admin)
- `POST /:id/complete` — Agent completes pickup, records payout (`collected` -> `paid`)

### Inspections (`/api/v1/inspections`)
- `POST /:pickupId` — Submit device checklist + upload photos (MIME + magic-byte validated, stored outside web root)
- `GET /photos/:filename` — Authenticated download of inspection photo

### Inventory (`/api/v1/inventory`)
- `GET /public` — Public catalog of `in_stock` refurbished phones
- `GET /` — Full inventory list (`admin`, `consultant`)
- `POST /from-lead/:leadId` — Move paid device into `in_stock` inventory (`admin`)
- `PATCH /:id/sold` — Mark inventory item `sold` (`admin`)

### Team (`/api/v1/team`)
- `GET /` — List consultants & agents with `on_duty` / `busy` status (`admin`, `consultant`)
- `PATCH /me/status` — Staff toggle own `on_duty` / `busy` status
- `PATCH /:userId/status` — Admin toggle staff `on_duty` / `busy` status

### Admin (`/api/v1/admin`)
- `GET /dashboard` — Summary metrics (leads by status, pickups, inventory, payouts)
- `GET /leads` — Filterable leads list
- `POST /leads/:id/assign-agent` — Assign pickup agent
- `GET /audit-logs` — Paginated audit log viewer
- `GET /settings/vadodara-pincodes` — View Vadodara serviceable pincode/area allowlist

---

## VPS Deployment (Ubuntu + Nginx + PM2 + PostgreSQL + HTTPS)

1. **Provision Ubuntu 22.04/24.04 VPS** with Node.js 20 LTS, PostgreSQL 15+, Nginx, and Certbot.
2. **Build API & Web:**
   ```bash
   npm ci
   npm run prisma:generate
   npm run prisma:migrate
   npm run build:api
   npm run build:web
   ```
3. **Start API with PM2:**
   ```bash
   pm2 start deploy/ecosystem.config.cjs --env production
   pm2 save
   pm2 startup
   ```
4. **Configure Nginx:**
   - Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/vadodara-buyback`
   - Symlink to `/etc/nginx/sites-enabled/`
   - Serve `/web/dist` as static files and reverse proxy `/api/` and `/socket.io/` to `127.0.0.1:4000`.
5. **Enable HTTPS:**
   ```bash
   sudo certbot --nginx -d yourdomain.in -d www.yourdomain.in
   ```

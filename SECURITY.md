# Security Architecture & Controls

This platform enforces defense-in-depth across the `/api` service and `/web` client.

## 1. Authentication & Session Management
- **Dual-Mode JWT Auth:**
  - **Web:** Short-lived access token (`15m`) and refresh token (`7d`) stored in `httpOnly`, `SameSite=Lax` (or `Strict`), `Secure` (in production) cookies.
  - **Mobile (React Native):** `Authorization: Bearer <accessToken>` header and explicit refresh token rotation via `/api/v1/auth/refresh`.
- **Password Hashing:** Staff passwords hashed with `bcryptjs` (cost 12) / Argon2id-ready abstraction; never logged or returned in DTOs.
- **OTP Security:**
  - 6-digit OTPs are HMAC-SHA256 hashed with a server secret before storing in PostgreSQL.
  - Short TTL (`300s` default) and strict verification attempt limit (`5` attempts max, after which OTP is invalidated).

## 2. Authorization & IDOR Prevention
- **RBAC:** Every protected route uses `requireAuth` + `requireRole(...)`. Client-supplied `role` or `userId` in request bodies/params is **never** trusted; identity is always derived from verified JWT claims.
- **IDOR Guards:**
  - `customer`: Can only read/access leads where `lead.customerId === req.user.customerId`.
  - `consultant`: Can only manage leads in the consult queue or assigned to them.
  - `agent`: Can only view/inspect/collect pickups assigned to them.
  - `admin`: Full operational access, audited.

## 3. Input Validation & Injection Protection
- **Zod Validation:** Every request `body`, `query`, and `params` is validated through Zod schemas before reaching business logic.
- **SQL Injection Prevention:** All DB access uses Prisma parameterized queries. No raw SQL string concatenation.
- **XSS Prevention:** React escapes rendered text by default; `dangerouslySetInnerHTML` is prohibited for any user-supplied content.

## 4. Rate Limiting & Abuse Prevention
- Express rate limiters (`express-rate-limit`) applied to:
  - OTP requests & verification (per IP + phone key)
  - Staff login (per IP + email)
  - Lead creation (per IP + phone)
  - Lead claim attempts (per IP + user)

## 5. File Upload Security
- Inspection photos are accepted via `multer` memory storage (size capped at 5 MB).
- Validated by **both** MIME type and **magic-byte signature** (JPEG, PNG, WebP only).
- Stored with `crypto.randomUUID()` filenames in `api/storage/uploads` (**outside** any public web root).
- Served only via authenticated `GET /api/v1/inspections/photos/:filename` with path-traversal checks.

## 6. HTTP Security Headers, CORS & CSRF
- **Helmet:** Sets `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, CSP, etc.
- **CORS:** Strict origin allowlist from `CORS_ORIGINS`.
- **CSRF:** Double-submit / signed CSRF token enforced on state-changing cookie-authenticated web requests (`POST`, `PATCH`, `PUT`, `DELETE`). Requests using `Authorization: Bearer` (React Native) are exempt from cookie CSRF.

## 7. Vadodara Geo-Fencing
- Pickup scheduling validates pincode against the Vadodara allowlist (`390001`–`390025`, `391410`, etc.) and area allowlist server-side.

## 8. Audit Logging & Error Handling
- `audit_logs` records logins, failed logins, lead claims, status transitions, pickup assignments, and payouts—**never** logging OTPs, passwords, or tokens.
- Production error handler returns generic messages + request ID; stack traces are never sent to clients.

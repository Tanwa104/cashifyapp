# React Native Integration Guide (`MOBILE.md`)

The backend API (`/api/v1`) is **API-first** and supports React Native (iOS & Android) with zero backend business-logic changes.

## 1. Authentication Flow (Bearer Tokens)

Web uses `httpOnly` cookies + CSRF token. React Native uses `Authorization: Bearer` headers:

1. **Request OTP (Customer):**
   `POST /api/v1/auth/customer/otp/request`
   Body: `{ "phone": "+919876543210" }`
2. **Verify OTP:**
   `POST /api/v1/auth/customer/otp/verify`
   Header: `x-client-type: mobile`
   Body: `{ "phone": "+919876543210", "otp": "123456" }`
   Response includes `{ accessToken, refreshToken, user }`. Store tokens in `expo-secure-store` or `react-native-keychain`.
3. **Staff Login (Consultant / Agent):**
   `POST /api/v1/auth/staff/login`
   Header: `x-client-type: mobile`
   Body: `{ "email": "agent1@vadodaraphone.in", "password": "..." }`
4. **Authenticated Requests:**
   Include header: `Authorization: Bearer <accessToken>`
   (No CSRF header is required when using `Authorization: Bearer`.)
5. **Token Refresh:**
   `POST /api/v1/auth/refresh`
   Body: `{ "refreshToken": "<refreshToken>" }`

## 2. Endpoints to Reuse in React Native

- **Customer App:**
  - `POST /api/v1/leads` — Submit phone details & Vadodara pincode
  - `GET /api/v1/leads/my` — View own buyback requests
  - `GET /api/v1/leads/:id` — Live status & pickup details
  - `GET /api/v1/inventory/public` — Browse refurbished phones in Vadodara
- **Field Agent App:**
  - `GET /api/v1/pickups/my` — Assigned Vadodara pickups
  - `POST /api/v1/inspections/:pickupId` — Upload `multipart/form-data` inspection photos + checklist
  - `POST /api/v1/pickups/:id/complete` — Confirm collection & payout
- **Consultant App:**
  - Socket.IO connection to `wss://yourdomain.in` with `auth: { token: accessToken }`
  - `GET /api/v1/consult-queue` & `POST /api/v1/consult-queue/:leadId/claim`

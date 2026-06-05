# 🅿️ ParkPal — Smart Parking Reservation Platform

A complete production-quality MVP mobile application for smart parking reservations. Built for university thesis and startup prototype presentation.

---

## 📱 App Overview

ParkPal allows users to find, reserve, and manage parking spaces. It supports three user roles (Driver, Owner, Admin), QR digital tickets, IoT gate simulation, multi-currency, multi-language (English/Macedonian), and full dark/light theme support.

---

## 🏗️ Architecture

```
parkpal/
├── backend/          # Node.js + Express + TypeScript + PostgreSQL + Prisma
└── frontend/         # React Native + Expo + TypeScript
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18
- PostgreSQL >= 14
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator or Android Emulator (or Expo Go app)

---

## 🖥️ Backend Setup

### 1. Install dependencies

```bash
cd parkpal/backend
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:
```
DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/parkpal"
JWT_SECRET="your-super-secret-jwt-key-change-this-in-production"
JWT_EXPIRES_IN="7d"
PORT=3000
```

### 3. Set up the database

```bash
# Create the database first (in psql or pgAdmin)
createdb parkpal

# Run migrations
npx prisma migrate dev --name init

# Generate Prisma client
npx prisma generate
```

### 4. Seed the database

```bash
npm run seed
```

This creates:
- **Admin**: `admin@parkpal.app` / `Password123!`
- **Owner**: `owner@parkpal.app` / `Password123!`
- **Driver**: `driver@parkpal.app` / `Password123!`
- 8 parking locations in Skopje
- Sample reservations

### 5. Start the backend

```bash
npm run dev
```

Backend runs on `http://localhost:3000`

---

## 📱 Frontend Setup

### 1. Install dependencies

```bash
cd parkpal/frontend
npm install
```

### 2. Configure API URL

In `src/services/api.ts`, update the `BASE_URL`:
```typescript
const BASE_URL = __DEV__
  ? 'http://localhost:3000'   // Your backend URL
  : 'https://api.parkpal.app'; // Production URL
```

> **Note**: On Android emulator, use `http://10.0.2.2:3000` instead of `localhost`.
> On physical device, use your computer's local IP: `http://192.168.x.x:3000`

### 3. Start the app

```bash
npx expo start
```

Then:
- Press `i` for iOS Simulator
- Press `a` for Android Emulator
- Scan QR with Expo Go app on your device

---

## 📋 Test Accounts

| Role   | Email                  | Password      |
|--------|------------------------|---------------|
| Admin  | admin@parkpal.app      | Password123!  |
| Owner  | owner@parkpal.app      | Password123!  |
| Driver | driver@parkpal.app     | Password123!  |

---

## 🗺️ App Screens

### Driver Flow
1. **Login/Register** — JWT auth
2. **Home** — Map with nearby parking, search bar
3. **Search** — One-time or long-term, with date/time pickers
4. **Search Results** — Map + draggable bottom sheet with results
5. **Parking Details** — Full details, time selection, booking
6. **Digital Ticket** — QR code ticket with reservation details
7. **Reservations** — Active & upcoming, by type (one-time / long-term)
8. **History** — Completed & cancelled reservations
9. **Profile** — Settings: theme, language, currency, notifications

### Owner Flow
- **Owner Dashboard** — Stats: listings, bookings, earnings
- **My Listings** — View, pause/activate listings
- **Add/Edit Parking** — Full form with GPS coordinates, amenities
- **Owner Reservations** — View all reservations for owned parkings

### Admin Flow
- **Admin Dashboard** — Platform stats, pending approvals
- **Users** — List all users with search
- **Parking Listings** — Approve/reject pending listings

---

## 🔌 API Endpoints

### Auth
```
POST /auth/register    Register new user
POST /auth/login       Login, returns JWT
GET  /auth/me          Get current user (requires auth)
```

### Parkings
```
GET /parkings          List all active parkings
GET /parkings/search   Search parkings (lat/lng, city, type, time)
GET /parkings/:id      Get parking details
GET /parkings/suggestions?q=  Autocomplete
```

### Reservations
```
POST   /reservations           Create reservation (+ payment + QR)
GET    /reservations/me        My reservations
GET    /reservations/:id       Reservation details
PATCH  /reservations/:id/cancel       Cancel reservation
PATCH  /reservations/:id/validate-entry  IoT entry validation
PATCH  /reservations/:id/validate-exit   IoT exit validation
```

### Owner
```
POST   /owner/parkings          Create parking listing
GET    /owner/parkings          My listings
PATCH  /owner/parkings/:id      Update listing
PATCH  /owner/parkings/:id/toggle-active  Pause/activate
GET    /owner/reservations      Reservations for my parkings
GET    /owner/stats             Dashboard stats
```

### Admin
```
GET    /admin/users               All users
GET    /admin/parkings            All parkings
PATCH  /admin/parkings/:id/approve  Approve listing
PATCH  /admin/parkings/:id/reject   Reject listing
GET    /admin/stats               Platform stats
```

### IoT Simulation
```
POST /iot/gate/open           Open gate simulation
POST /iot/entry               Simulate QR entry scan
POST /iot/exit                Simulate exit scan
POST /iot/simulate-availability  Update availability
```

---

## 🧱 Business Rules

### Reservations
- One-time: max 6 hours, no overlap with other one-time
- Long-term: max 30 days, private parking only, no overlap
- No reservations in the past
- End time must be after start time
- Respects parking working hours

### Cancellation
- One-time: must cancel 30+ minutes before start
- Long-term: must cancel 24+ hours before start
- Only UPCOMING reservations can be cancelled

### Payments
- Simulated: all reservations are marked PAID immediately
- Currency: stored in EUR, displayed in EUR/MKD/USD

---

## 🌐 Localization

Supported languages:
- English (`en`)
- Macedonian (`mk`)

Change language in Profile → Language settings.

---

## 💱 Currency

Supported currencies:
- EUR (default, backend storage currency)
- MKD (×61.5 rate)
- USD (×1.09 rate)

Change in Profile → Currency settings.

---

## 🎨 Theme

- Dark theme (default)
- Light theme

Change in Profile → Theme settings. Persisted across sessions.

---

## 🔧 IoT Hardware Architecture

The backend is designed to support Raspberry Pi Pico W / ESP32 hardware:

1. IR sensor at entry detects vehicle
2. Hardware calls `POST /iot/entry` with ticketCode
3. Backend validates reservation → marks ACTIVE → returns gate-open signal
4. Servo motor opens gate
5. IR sensor at exit detects vehicle
6. Hardware calls `POST /iot/exit` with reservationId
7. Backend marks COMPLETED → gate opens

For MVP, use the simulation endpoints to test the flow.

---

## 🗄️ Database Schema

Key models:
- `User` — drivers, owners, admins
- `ParkingLocation` — parking spaces with GPS, pricing, hours
- `Reservation` — bookings with QR code and status
- `Payment` — payment records (simulated)
- `QrTicket` — digital ticket data
- `ParkingSpot` — individual spots within a location
- `Review` — user reviews
- `Notification` — push notification records
- `AdminAction` — audit log for admin actions

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React Native, Expo, TypeScript |
| Navigation | React Navigation |
| Maps | React Native Maps (Google Maps) |
| State | React Context + Hooks |
| Storage | AsyncStorage |
| i18n | i18next |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Auth | JWT |
| QR | qrcode npm package |
| HTTP | Axios |

---

## 🧪 Testing the App

### 1. Test login
- Use driver@parkpal.app / Password123!
- You should see the Home screen with Skopje map

### 2. Test search & booking
- Tap the search bar on Home
- Enter "Skopje" in the location
- Pick a date and time
- Tap "Search parking"
- Tap a result → View Details
- Tap "Reserve Spot"

### 3. Test QR ticket
- Go to Reservations tab
- Tap "View Ticket"
- You should see the QR code

### 4. Test owner flow
- Login as owner@parkpal.app
- Go to Profile → Owner Dashboard
- View your listings, add a new one

### 5. Test admin flow
- Login as admin@parkpal.app
- Go to Profile → Admin Dashboard
- See platform stats, approve/reject listings

---

## 📦 Production Considerations

Before going to production:

1. Replace simulated payments with real payment gateway (Stripe, NLB, cPay)
2. Add push notifications (Expo Notifications)
3. Set up proper JWT refresh token rotation
4. Add rate limiting on auth endpoints
5. Set up file storage (S3/Cloudinary) for images
6. Configure Google Maps API key in app.json
7. Set up production database with SSL
8. Add proper error logging (Sentry)
9. Configure CI/CD pipeline

---

## 📄 License

MIT — Built for educational and prototype purposes.

---

*ParkPal — Smart Parking for Smart Cities 🅿️*

# Business Manager — React Native + Backend + Database

A starter full-stack app to manage Hotels, Hostels, Homes and Companies from one account.

## Stack
- Mobile: Expo React Native, React Navigation, Axios, AsyncStorage
- API: Node.js, Express, JWT authentication, bcrypt
- Database: MySQL + Prisma ORM
- Currency: INR (₹)

## Features included
- Sign up / login with JWT
- Business/property types: HOTEL, HOSTEL, HOME, COMPANY
- Create and list multiple businesses
- Dashboard totals: income, expenses, balance
- Add income and expense transactions against a business
- Add income and expense from the dashboard or transaction history
- Transaction history with required remarks for deletions
- Switch the mobile app between English and Hindi; the choice is saved on the device
- Backend validation and ownership checks

> This is a runnable MVP foundation. It does not yet include room/bed inventory, reservations, payroll, invoices, tax filing, bank integrations, or production deployment hardening.

## Requirements
- Node.js 20+
- MySQL 8+
- Expo Go on Android, or Android Studio emulator

## 1. Configure database and start backend

```bash
cd backend
copy .env.example .env
```

Edit `backend/.env` and set your MySQL connection string and a long JWT secret. Configure SMTP values to send new users a welcome email and enable password reset emails.

Example:
`DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/business_manager"`

Create the database in MySQL:
```sql
CREATE DATABASE business_manager;
```

Then run:
```bash
npm install
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run dev
```

API runs at `http://localhost:4000`.

### Signup welcome and password reset emails
For Gmail, set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, and your full Gmail address for `SMTP_USER` and `SMTP_FROM` in `backend/.env`. Put a Google App Password in `SMTP_PASS` (not your normal Gmail password); Google requires 2-Step Verification to create one. Use real values instead of the `.env.example` placeholders, keep credentials private, and restart the backend after editing `.env`. Email configuration is loaded from `backend/.env` even when the backend is launched from another working directory. The app uses the `businessmanager` URI scheme for reset links; keep `APP_SCHEME` in `.env` matched with `mobile/app.json`.

New users receive a welcome email after signup when SMTP is configured. If email delivery is unavailable, account creation still completes and the app reports that the welcome email was not sent. Existing accounts are not affected.

After updating the Prisma schema, regenerate the client and apply the additive reset-token fields to the database:
```bash
npm run prisma:generate
npm run prisma:push
```
Review the Prisma output before applying schema changes to an existing database, and back it up first. Rebuild and reinstall the mobile app after changing its URI scheme so the device can open password reset links.

### Physical phone (Android or iPhone)
Set `EXPO_PUBLIC_API_URL` to your computer's current LAN address before starting Expo, for example in PowerShell:

```powershell
$env:EXPO_PUBLIC_API_URL="http://192.168.1.10:4000/api"
npm start
```

When using Expo Go, the app uses the Expo development server's host address for the API by default. If the backend runs on a different computer, set `EXPO_PUBLIC_API_URL` before starting the mobile app. Find your computer's address with `ipconfig`. The phone and computer must be connected to the same Wi-Fi network. Allow inbound TCP port 4000 through Windows Firewall if prompted.
The backend listens on all network interfaces so a phone on the LAN can reach it. Use this HTTP setup for trusted local development only; production deployments should use HTTPS.

### Android emulator
`10.0.2.2` points to your host computer, so the default API URL works.

## 2. Start mobile app

Open a second terminal:
```bash
cd mobile
npm install
npm start
```
Scan QR code using Expo Go. For an emulator press `a`.
To clear Metro's cache, run `npm start -- --clear`.

## API overview
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `GET /api/businesses`
- `POST /api/businesses`
- `GET /api/dashboard/:businessId`
- `GET /api/transactions?businessId=...`
- `POST /api/transactions`

All business and transaction endpoints require `Authorization: Bearer <token>`.

## Important before real-world use
Use HTTPS in production, rotate secrets, add backups, audit logs, rate limiting, automated tests, and role/permission management. Do not use this MVP as the sole accounting/tax record system without professional review.


# Business Manager — React Native + Backend + Database

A React Native app and API for managing businesses, owners, financial records, and team communication.

## Stack
- Mobile: Expo React Native, React Navigation, Axios, AsyncStorage
- API: Node.js, Express, JWT authentication, bcrypt

- Database: SQLite + Prisma ORM
- Currency: INR (₹)

## Features included
- Sign up / login with JWT
- Business/property types: HOTEL, HOSTEL, HOME, COMPANY
- Create and list multiple businesses
- Dashboard totals: income, expenses, balance
- Add income and expense transactions against a business
- Transaction history
- Backend validation and ownership checks

> This is a runnable MVP foundation. It does not yet include room/bed inventory, reservations, payroll, invoices, tax filing, bank integrations, or production deployment hardening.

## Requirements
- Node.js 20+
- PostgreSQL 15+
- Expo Go on Android, or Android Studio emulator

## 1. Configure database and start backend

```bash
cd backend
copy .env.example .env
```

Edit `backend/.env` and set your PostgreSQL connection string and a long JWT secret.

Example:
`DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/business_manager?schema=public"`

Create the database in PostgreSQL:
```sql
CREATE DATABASE business_manager;
```

Then run:
```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

- Database: MySQL with Prisma ORM
- Currency: INR (₹)

## Features

- Sign up and log in with JWT
- Create businesses using HOTEL, HOSTEL, HOME, COMPANY, or a custom type (up to 50 characters)
- Share a business with up to 2 additional registered users
- Shared owners can view dashboards and transactions, add income/expenses, and use the business chat
- Business owners can add or remove co-owners
- Dashboard totals and transaction history

## Requirements

- Node.js 20+
- MySQL 8+
- Expo Go on Android, or Android Studio emulator

## Start the backend

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `DATABASE_URL` in `backend/.env`, for example:

```text
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/business_manager"
```

Also set a long, random `JWT_SECRET`. Create the `business_manager` database, then sync the Prisma schema and start the API:

```powershell
npm install
npx prisma generate
npx prisma db push
npm run dev
```

If the API is already running, stop it before regenerating Prisma Client; on Windows, the running Node process can lock the Prisma engine file.

The API runs at `http://localhost:4000`. Run `npx prisma db push` against an existing database after backing it up; this adds the sharing/chat tables and changes the business type field to support custom values.

## Start the mobile app

```powershell
cd mobile
npm install
npx expo start
```
Scan QR code using Expo Go. For an emulator press `a`.

## API overview
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/businesses`
- `POST /api/businesses`
- `GET /api/dashboard/:businessId`
- `GET /api/transactions?businessId=...`
- `POST /api/transactions`

All business and transaction endpoints require `Authorization: Bearer <token>`.

# Business-management

## Before production

Use HTTPS, a strong JWT secret, database backups, audit logs, rate limiting, automated tests and production-grade deployment configuration. Do not use this MVP as the sole accounting or tax record system without professional review.


The mobile app detects the computer's Expo development host automatically for physical devices. For a standalone build or a different API host, set `EXPO_PUBLIC_API_URL` (for example, `http://192.168.1.3:4000/api`) before starting Expo. Keep the phone and computer on the same Wi-Fi and start the backend. If Windows Firewall blocks the phone, run this once in PowerShell as Administrator to allow API traffic only from the local subnet:

```powershell
New-NetFirewallRule -DisplayName "Business Manager API (Local Subnet)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4000 -RemoteAddress LocalSubnet -Profile Public
```

## API overview

All business and transaction endpoints require a bearer token.

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/businesses` and `POST /api/businesses`
- `GET /api/dashboard/:businessId`
- `GET /api/transactions?businessId=...` and `POST /api/transactions`
- `GET /api/businesses/:businessId/members`
- `POST /api/businesses/:businessId/members` — add a registered account by email
- `DELETE /api/businesses/:businessId/members/:memberId` — business owner only
- `GET /api/businesses/:businessId/messages` and `POST /api/businesses/:businessId/messages`

Use HTTPS in production, rotate secrets, and configure backups, audit logs, rate limiting, and automated tests before relying on this MVP for accounting or tax records.


# Sweety – Blood Glucose Tracker

Sweety is a full-stack blood glucose tracker built for a hiring assignment. Users can create an account, record glucose readings, review their history, and view daily or monthly summaries.

## Features

- Cookie-based JWT signup, login, logout, and protected dashboard
- Create, edit, list, and delete personal glucose readings
- Daily, month-to-date, and previous-month reports
- User-specific data access, backed by PostgreSQL and Prisma
- Demo data for quick reviewer walkthroughs

## Tech stack

- React, Vite, and Material UI
- Node.js and Express
- PostgreSQL with Prisma ORM
- JWT, bcrypt, CORS, and HTTP-only cookies
- Jest and Supertest

## Prerequisites

- Node.js 20 or later
- A PostgreSQL database (the project was developed with Supabase PostgreSQL)

## Setup

Install dependencies for both applications:

```bash
cd client
npm install
cd ../server
npm install
```

Create local environment files from the examples:

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Set these values in `server/.env`:

- `PORT` – backend port, for example `5000`
- `CLIENT_URL` – frontend URL, for example `http://localhost:5173`
- `DATABASE_URL` – PostgreSQL connection string
- `JWT_SECRET` – a long random secret
- `JWT_EXPIRES_IN` – token lifetime, for example `7d`

Set this value in `client/.env`:

- `VITE_API_URL` – backend API URL, for example `http://localhost:5000/api`

Never commit local `.env` files.

## Database setup

The repository includes the initial Prisma migration. After configuring `server/.env`, apply it and generate Prisma Client:

```bash
cd server
npx prisma migrate deploy
npx prisma generate
```

## Seed demo data

Seed a demo account and 14 readings across the current and previous month:

```bash
cd server
npm run seed
```

The seed is safe to run more than once. It upserts the demo account and its readings without deleting other data.

Demo credentials — use only for the assignment demonstration:

- Email: `demo@sweety.app`
- Password: `SweetyDemo123!`

## Run locally

Start the backend:

```bash
cd server
npm run dev
```

Start the frontend in a separate terminal:

```bash
cd client
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The backend normally runs at `http://localhost:5000`.

## API endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Server health check |
| POST | `/api/auth/signup` | Create an account |
| POST | `/api/auth/login` | Start an authenticated session |
| POST | `/api/auth/logout` | Clear the authentication cookie |
| GET | `/api/auth/me` | Get the current authenticated user |
| POST | `/api/readings` | Create a glucose reading |
| GET | `/api/readings` | List the current user's readings |
| GET | `/api/readings/:id` | Get one owned reading |
| PUT | `/api/readings/:id` | Update one owned reading |
| DELETE | `/api/readings/:id` | Delete one owned reading |
| GET | `/api/reports/daily?date=YYYY-MM-DD` | Daily report |
| GET | `/api/reports/month-to-date?date=YYYY-MM-DD` | Month-to-date report |
| GET | `/api/reports/previous-month?date=YYYY-MM-DD` | Previous calendar month report |

## Validation rules and assumptions

- Glucose values must be whole numbers from 40 to 600 mg/dl.
- Dates use `YYYY-MM-DD`, must be valid calendar dates, and cannot be in the future.
- Slots are Morning fasting, After breakfast, After lunch, and After dinner.
- Each user can record one reading per slot per day, with a maximum of four readings per day.
- All reading and reporting endpoints use the authenticated user ID; users cannot access another user's readings.
- Reports return highest, lowest, average, count, and the readings in the selected period. Empty reports return `null` metrics and an empty reading list.

## Tests and build checks

Run backend tests:

```bash
cd server
npm test
```

Run frontend linting and a production build:

```bash
cd client
npm run lint
npm run build
```

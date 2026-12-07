# Sweety – Blood Glucose Tracker

Starter repository for the Sweety hiring assignment. It contains a Vite + React client and an Express + Prisma server.

## Prerequisites

- Node.js 20 or later
- PostgreSQL (only needed when database-backed features are added)

## Installation

```bash
cd client
npm install
cd ../server
npm install
```

Create local environment files from the examples, then update `server/.env` with your PostgreSQL connection string and a long unique `JWT_SECRET`.

```bash
copy server\\.env.example server\\.env
copy client\\.env.example client\\.env
```

## Run locally

In separate terminals:

```bash
cd server
npm run dev
```

```bash
cd client
npm run dev
```

The client normally runs at `http://localhost:5173`; the server runs at `http://localhost:5000`.

## Health check

```bash
curl http://localhost:5000/api/health
```

Expected response: `{ "status": "ok" }`.

## Database note

Prisma is configured for PostgreSQL, but the server does not open a database connection during startup. Run `npx prisma db push` only after configuring a reachable database URL.

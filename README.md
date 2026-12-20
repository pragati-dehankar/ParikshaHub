# ParikshaHub

Full-stack event-driven recruitment examination management platform.

## Structure
- `backend/` — Node.js + Express (JavaScript / Babel) services, BullMQ workers, Prisma (PostgreSQL / Supabase), S3 storage, vendor simulators, and automated scenario tests.
- `frontend/` — React + Vite (JavaScript) responsive portal for candidates and exam administrators.
- `docs/` — Solution architecture (`solution.md`), event catalogue (`events.md`), OpenAPI spec (`openapi.yaml`), and operations runbook (`operations.md`).

## Quick Start (Local)
```powershell
# 1. Backend
cd backend
npx prisma db push
npm run seed
npm run start:api

# 2. Workers & Simulators (separate terminals, requires Redis)
npm run worker:outbox
npm run worker:events
npm run sim:gateway
npm run sim:sms
npm run sim:whatsapp
npm run sim:department

# 3. Frontend
cd frontend
npm run dev
```

# ParikshaHub — Operations & Runbook

## 1. Local Startup (Supabase + Portable Redis + Frontend)
1. Start Redis (`localhost:6379`, `--maxmemory-policy noeviction`).
2. Push schema & seed centres:
   ```powershell
   cd backend
   npx prisma db push
   npm run seed
   ```
3. Run the API, workers, and vendor simulators:
   ```powershell
   npm run start:api
   npm run worker:outbox
   npm run worker:events
   npm run sim:gateway
   npm run sim:sms
   npm run sim:whatsapp
   npm run sim:department
   ```
4. Run the frontend:
   ```powershell
   cd frontend
   npm run dev
   ```

## 2. Docker Compose Startup
```bash
cd backend
docker compose up --build -d
```

## 3. Worker Kill / Crash Recovery
- BullMQ workers lock jobs with `lockDuration: 30000` ms. Killing `admitcard` or `rescoring` mid-run causes stalled jobs to automatically re-queue and complete on restart without duplicate PDFs or rolled-back scores.
- `OutboxEvent` rows remain `publishedAt IS NULL` until `EventPublishJob.enqueue` succeeds.

## 4. Merit List Disaster Recovery
If `MeritEntry` / `ResultPublication` rows or Redis keys are deleted, call:
```bash
curl -XPOST http://localhost:3000/api/results/rebuild -H "x-api-key: dev-admin-key"
```
This reconstructs rankings from `Score`, `Attendance`, and `OutboxEvent` history and repopulates Redis.

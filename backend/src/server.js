import express from 'express';
import config from '@/config/app.config.js';
import routes from '@/routes/index.js';
import { errorMiddleware } from '@/middlewares/error.middleware.js';
import { prisma } from '@/domain/prisma.js';

const app = express();
app.use(express.json());
app.get('/health', (_req, res) => res.json({ ok: true, service: config.SERVICE }));
app.use('/api', routes);
app.use(errorMiddleware);

prisma.$connect().catch((e) => console.error('db warmup failed:', e.message));
app.listen(config.PORT, () => console.log(`${config.SERVICE}-service listening on :${config.PORT}`));

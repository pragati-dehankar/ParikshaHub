import '@/config/env.js';
import { PrismaClient, Prisma } from '@prisma/client';

const rawUrl = process.env.DATABASE_URL || '';
const limit = process.env.PRISMA_CONNECTION_LIMIT || '3';
const url =
  rawUrl.includes('pooler.supabase.com') && !rawUrl.includes('connection_limit=')
    ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}connection_limit=${limit}&pool_timeout=20`
    : rawUrl;

export const prisma = new PrismaClient({
  ...(url ? { datasources: { db: { url } } } : {}),
  transactionOptions: { maxWait: 20000, timeout: 30000 },
});

export const isUniqueViolation = (e) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

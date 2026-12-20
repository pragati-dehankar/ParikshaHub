import IORedis from 'ioredis';
import config from '@/config/app.config.js';

export const connection = config.REDIS.URL
  ? new IORedis(config.REDIS.URL, { maxRetriesPerRequest: null })
  : new IORedis({
      host: config.REDIS.HOST,
      port: config.REDIS.PORT,
      maxRetriesPerRequest: null,
    });

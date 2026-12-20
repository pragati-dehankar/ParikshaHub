import '@/config/env.js';

const e = process.env;

const config = {
  SERVICE: e.SERVICE || 'all',
  PORT: Number(e.PORT || 3000),
  ADMIN_API_KEY: e.ADMIN_API_KEY || 'dev-admin-key',
  REDIS: {
    URL: e.REDIS_URL || '',
    HOST: e.REDIS_HOST || 'localhost',
    PORT: Number(e.REDIS_PORT || 6379),
  },
  PAYMENT: {
    FEE_PAISE: 50000,
    OBJECTION_FEE_PAISE: 10000,
    GATEWAY_URL: e.GATEWAY_URL || 'http://localhost:4001',
    CALLBACK_URL: e.PAYMENT_CALLBACK_URL || 'http://localhost:3002/api/webhooks/gateway',
  },
  VENDORS: {
    SMS_URL: e.SMS_VENDOR_URL || 'http://localhost:4002',
    WHATSAPP_URL: e.WHATSAPP_VENDOR_URL || 'http://localhost:4003',
    DEPARTMENT_URL: e.DEPARTMENT_WEBHOOK_URL || 'http://localhost:4004',
  },
  EXAM: { QUESTIONS: 150, MARK_CORRECT: 1, NEGATIVE_MARK: 0.25 },
  AWS: {
    S3: {
      ENDPOINT: e.S3_ENDPOINT || 'http://localhost:9000',
      REGION: e.S3_REGION || 'us-east-1',
      ACCESS_KEY: e.S3_ACCESS_KEY || 'minioadmin',
      SECRET_KEY: e.S3_SECRET_KEY || 'minioadmin',
      BUCKET: e.S3_BUCKET || 'parikshahub',
      USER_PROFILE_IMAGE_FOLDER: 'profile-images',
      ADMIT_CARD_FOLDER: 'admit-cards',
      SCAN_FOLDER: 'scans',
    },
  },
};

export default config;

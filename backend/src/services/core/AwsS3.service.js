import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import config from '@/config/app.config.js';

const { ENDPOINT, REGION, ACCESS_KEY, SECRET_KEY, BUCKET } = config.AWS.S3;
const IS_LOCAL = ENDPOINT === 'local';
const LOCAL_ROOT = path.resolve(process.cwd(), '.local-s3', BUCKET);

const s3 = IS_LOCAL
  ? null
  : new S3Client({
      region: REGION,
      endpoint: ENDPOINT,
      forcePathStyle: true,
      credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
    });

let bucketReady = null;
const ensureBucket = () => {
  if (IS_LOCAL) return Promise.resolve();
  if (!bucketReady && s3) {
    bucketReady = s3
      .send(new HeadBucketCommand({ Bucket: BUCKET }))
      .catch(() => s3.send(new CreateBucketCommand({ Bucket: BUCKET })))
      .catch((e) => {
        bucketReady = null;
        throw e;
      });
  }
  return bucketReady;
};

export class AwsS3Service {
  static async putObject(key, body, contentType = 'application/octet-stream') {
    if (IS_LOCAL) {
      const dest = path.resolve(LOCAL_ROOT, key);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, body);
      return key;
    }
    await ensureBucket();
    await s3.send(
      new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }),
    );
    return key;
  }

  static async uploadFileToS3(originalFileName, buffer, contentType, folderName) {
    const safe = String(originalFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${folderName}/${crypto.randomUUID()}-${safe}`;
    await AwsS3Service.putObject(key, buffer, contentType);
    return `${ENDPOINT}/${BUCKET}/${key}`;
  }

  static keyFromUrl(url) {
    return url.split(`/${BUCKET}/`)[1];
  }

  static async getObjectBuffer(key) {
    if (IS_LOCAL) {
      return fs.readFile(path.resolve(LOCAL_ROOT, key));
    }
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return Buffer.from(await res.Body.transformToByteArray());
  }
}

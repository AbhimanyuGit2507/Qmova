import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Where uploaded files live.
 *
 * - Local (default): files are written under ./uploads on the server. In
 *   production that folder is a Docker volume, so files survive restarts,
 *   but they live on one machine and are lost with it.
 * - S3-compatible object storage (Amazon S3 or Cloudflare R2): switch on
 *   with STORAGE_DRIVER=s3.
 *
 *   S3_BUCKET              bucket name (required)
 *   S3_REGION              e.g. af-south-1, or "auto" for R2 (default auto)
 *   S3_ENDPOINT            R2: https://<account>.r2.cloudflarestorage.com
 *   S3_ACCESS_KEY_ID       access key (falls back to AWS_ACCESS_KEY_ID)
 *   S3_SECRET_ACCESS_KEY   secret (falls back to AWS_SECRET_ACCESS_KEY)
 *   S3_PUBLIC_BASE_URL     public URL for the `public/` prefix (catalog
 *                          images), e.g. an R2 public bucket or CDN domain.
 *                          Without it, public images are served through
 *                          this server.
 *
 * Keys look like `public/<tenantId>/<file>` or `proofs/<tenantId>/<file>`.
 * Private files are never given a public URL: they are streamed through the
 * authenticated upload controller.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly localRoot = path.join(process.cwd(), 'uploads');
  private s3: S3Client | null = null;

  get driver(): 'local' | 's3' {
    return process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local';
  }

  get bucket(): string {
    return process.env.S3_BUCKET || '';
  }

  /** Public URL for an object under `public/`, or null to serve via this server. */
  publicUrl(key: string): string | null {
    const base = process.env.S3_PUBLIC_BASE_URL;
    if (this.driver !== 's3' || !base) return null;
    return `${base.replace(/\/$/, '')}/${key}`;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.driver === 's3') {
      await this.getS3().send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: key.startsWith('public/')
            ? 'public, max-age=31536000, immutable'
            : 'private, no-store',
        }),
      );
      return;
    }
    const full = this.localPath(key);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }

  /**
   * Stream a stored object to the response. Falls back to the local disk so
   * files uploaded before switching to S3 keep working.
   */
  async send(res: Response, key: string, cacheControl: string): Promise<void> {
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (this.driver === 's3') {
      try {
        const obj = await this.getS3().send(
          new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        );
        if (obj.ContentType) res.setHeader('Content-Type', obj.ContentType);
        if (obj.ContentLength) {
          res.setHeader('Content-Length', String(obj.ContentLength));
        }
        await new Promise<void>((resolve, reject) => {
          const body = obj.Body as NodeJS.ReadableStream | undefined;
          if (!body) return reject(new NotFoundException());
          body.on('error', reject).pipe(res).on('finish', resolve);
        });
        return;
      } catch (err: any) {
        const missing =
          err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;
        if (!missing) {
          this.logger.error(`S3 read failed for ${key}: ${err?.message}`);
          throw err;
        }
        // Not in the bucket: try the local disk below.
      }
    }

    const full = this.localPath(key);
    if (!fs.existsSync(full)) throw new NotFoundException();
    res.sendFile(full);
  }

  /** Removes the file from both places it can be. A missing file is fine. */
  async remove(key: string): Promise<void> {
    if (key.split(/[\\/]/).includes('..')) throw new NotFoundException();
    if (this.driver === 's3') {
      await this.getS3().send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    }
    fs.rmSync(this.localPath(key), { force: true });
  }

  private localPath(key: string): string {
    const full = path.join(this.localRoot, key);
    // Never resolve outside the uploads folder.
    if (!full.startsWith(this.localRoot + path.sep)) {
      throw new NotFoundException();
    }
    return full;
  }

  private getS3(): S3Client {
    if (this.s3) return this.s3;
    if (!this.bucket) {
      throw new Error('STORAGE_DRIVER=s3 needs S3_BUCKET');
    }
    const accessKeyId =
      process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey =
      process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
    this.s3 = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: !!process.env.S3_ENDPOINT,
      credentials:
        accessKeyId && secretAccessKey
          ? { accessKeyId, secretAccessKey }
          : undefined,
    });
    return this.s3;
  }
}

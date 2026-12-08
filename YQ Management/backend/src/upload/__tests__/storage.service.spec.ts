import { Readable, Writable } from 'stream';
import { S3Client } from '@aws-sdk/client-s3';
import { StorageService } from '../storage.service';

describe('StorageService (S3 driver)', () => {
  const env = process.env;
  let send: jest.SpyInstance;

  beforeEach(() => {
    process.env = {
      ...env,
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'test-bucket',
      S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
      S3_ACCESS_KEY_ID: 'id',
      S3_SECRET_ACCESS_KEY: 'secret',
    };
    send = jest.spyOn(S3Client.prototype, 'send');
  });

  afterEach(() => {
    process.env = env;
    send.mockRestore();
  });

  it('writes private files with no-store caching', async () => {
    send.mockResolvedValue({});
    await new StorageService().put(
      'proofs/t1/a.png',
      Buffer.from('x'),
      'image/png',
    );
    const cmd = send.mock.calls[0][0];
    expect(cmd.input).toMatchObject({
      Bucket: 'test-bucket',
      Key: 'proofs/t1/a.png',
      ContentType: 'image/png',
      CacheControl: 'private, no-store',
    });
  });

  it('gives public images a CDN URL only when configured', () => {
    const s = new StorageService();
    expect(s.publicUrl('public/t1/a.png')).toBeNull();
    process.env.S3_PUBLIC_BASE_URL = 'https://cdn.example.com/';
    expect(s.publicUrl('public/t1/a.png')).toBe(
      'https://cdn.example.com/public/t1/a.png',
    );
  });

  it('streams an object from the bucket to the response', async () => {
    send.mockResolvedValue({
      Body: Readable.from([Buffer.from('hello')]),
      ContentType: 'image/png',
      ContentLength: 5,
    });
    const chunks: Buffer[] = [];
    const headers: Record<string, string> = {};
    const res: any = new Writable({
      write(c, _e, cb) {
        chunks.push(Buffer.from(c));
        cb();
      },
    });
    res.setHeader = (k: string, v: string) => (headers[k] = v);
    await new StorageService().send(
      res,
      'proofs/t1/a.png',
      'private, no-store',
    );
    expect(Buffer.concat(chunks).toString()).toBe('hello');
    expect(headers['Content-Type']).toBe('image/png');
    expect(headers['Cache-Control']).toBe('private, no-store');
  });
});

import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * A setting the code reads but production compose does not pass is silently
 * empty on the server (this is how field encryption and Razorpay stayed off).
 * Add the variable to docker-compose.production.yml, or here with the reason.
 */
const NOT_PASSED: Record<string, string> = {
  TEST_MODE: 'test shortcuts, must stay off in production',
  OZOW_SANDBOX: 'a blank value would override OZOW_IS_TEST, which is passed',
  OZOW_BASE_URL: 'fixed provider address',
  PAYSTACK_API_URL: 'fixed provider address',
  PAYSTACK_SECRET: 'old name of PAYSTACK_SECRET_KEY',
  PAYSTACK_SK: 'old name of PAYSTACK_SECRET_KEY',
  EVOLUTION_INSTANCE_NAME: 'single shared WhatsApp number, not used',
  NEXT_PUBLIC_APP_URL: 'only a fallback for APP_URL, which is passed',
  NEXT_PUBLIC_DOMAIN_BASE: 'only a fallback for DOMAIN_BASE, which is passed',
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: 'only a fallback for PAYSTACK_PUBLIC_KEY',
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:
    'only a fallback for STRIPE_PUBLISHABLE_KEY',
};

const FRONTEND_NOT_BUILT_IN: Record<string, string> = {
  NEXT_PUBLIC_BUILD_COMMIT: 'set by next.config.ts',
  NEXT_PUBLIC_BUILD_TIMESTAMP: 'set by next.config.ts',
};

const app = join(__dirname, '..', '..', '..', '..');
const read = (...path: string[]) => readFileSync(join(app, ...path), 'utf8');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      return ['node_modules', '__tests__', 'dist', '.next'].includes(entry)
        ? []
        : sources(full);
    }
    return /\.tsx?$/.test(entry) && !/\.(spec|test)\.tsx?$/.test(entry)
      ? [readFileSync(full, 'utf8')]
      : [];
  });
}

function namesRead(files: string[], patterns: RegExp[]): string[] {
  const names = new Set<string>();
  for (const text of files) {
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) names.add(match[1]);
    }
  }
  return [...names].sort();
}

describe('production settings contract', () => {
  const compose = read('docker-compose.production.yml');
  const backendBlock = compose.slice(
    compose.indexOf('x-backend:'),
    compose.indexOf('\nservices:'),
  );
  const passed = new Set(
    [...backendBlock.matchAll(/^\s+- ([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]),
  );

  const backendReads = namesRead(sources(join(app, 'backend', 'src')), [
    /\benv\.([A-Z][A-Z0-9_]{2,})\b/g,
    /\benv\[\s*'([A-Z][A-Z0-9_]{2,})'\s*\]/g,
    /\b(?:config|configService)\s*\.get(?:OrThrow)?(?:<[^>]*>)?\(\s*'([A-Z][A-Z0-9_]{2,})'/g,
  ]);

  it('finds the settings it is meant to compare', () => {
    expect(passed.size).toBeGreaterThan(50);
    expect(backendReads).toEqual(
      expect.arrayContaining(['JWT_SECRET', 'GOOGLE_CALENDAR_WEBHOOK_URL']),
    );
  });

  it('passes every setting the backend reads', () => {
    const missing = backendReads.filter(
      (name) => !passed.has(name) && !(name in NOT_PASSED),
    );
    expect(missing).toEqual([]);
  });

  it('builds every public setting the frontend reads into its image', () => {
    const args = new Set(
      [
        ...read('frontend', 'Dockerfile').matchAll(/^ARG (NEXT_PUBLIC_\w+)/gm),
      ].map((m) => m[1]),
    );
    const envs = new Set(
      [
        ...read('frontend', 'Dockerfile').matchAll(
          /^ENV (NEXT_PUBLIC_\w+)=\$/gm,
        ),
      ].map((m) => m[1]),
    );
    const missing = namesRead(
      [
        ...sources(join(app, 'frontend', 'src')),
        read('frontend', 'sentry.client.config.ts'),
        read('frontend', 'next.config.ts'),
      ],
      [/process\.env\.(NEXT_PUBLIC_\w+)/g],
    ).filter((name) => !(args.has(name) && envs.has(name)));
    expect(missing.filter((n) => !(n in FRONTEND_NOT_BUILT_IN))).toEqual([]);
  });

  it('keeps the WhatsApp gateway off the internet', () => {
    const caddyfile = read('Caddyfile')
      .split('\n')
      .filter((line) => !line.trim().startsWith('#'))
      .join('\n');
    expect(caddyfile).not.toMatch(/evolution|evo\./);
    const gateway = compose.slice(
      compose.indexOf('\n  evolution:'),
      compose.indexOf('\n  # One-off tasks'),
    );
    expect(gateway).toContain('SERVER_URL=http://evolution:8080');
    expect(gateway).not.toContain('ports:');
    expect(gateway).not.toContain('DEBUG');
  });

  it('does not hand the database owner to the running app', () => {
    expect(passed.has('MIGRATION_DATABASE_URL')).toBe(false);
    expect(backendBlock).toMatch(/DATABASE_URL=postgresql:\/\/\$\{APP_DB_USER/);
  });
});

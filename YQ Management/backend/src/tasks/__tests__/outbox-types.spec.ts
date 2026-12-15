import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { StepEventType } from '@prisma/client';
import { HANDLED_OUTBOX_TYPES, BROADCAST_ONLY_TYPES } from '../outbox-types';

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') && !p.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

describe('outbox event types', () => {
  it('every literal outbox type written in src is handled', () => {
    const missing = new Set<string>();
    for (const file of walk(join(__dirname, '../..'))) {
      const src = readFileSync(file, 'utf8');
      const re =
        /outboxEvent\s*\.\s*create(?:Many)?\s*\(\s*\{[\s\S]{0,200}?type:\s*'([A-Z_]+)'/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        if (!HANDLED_OUTBOX_TYPES.has(m[1])) missing.add(`${m[1]} (${file})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('every StepEventType is broadcast (logEvent writes them raw)', () => {
    for (const t of Object.values(StepEventType)) {
      expect(BROADCAST_ONLY_TYPES.has(t)).toBe(true);
    }
  });

  it('handles PAYMENT_RECORDED, TOKEN_TRANSFERRED and QUEUE_EMERGENCY_PAUSED', () => {
    for (const t of [
      'PAYMENT_RECORDED',
      'TOKEN_TRANSFERRED',
      'QUEUE_EMERGENCY_PAUSED',
    ]) {
      expect(HANDLED_OUTBOX_TYPES.has(t)).toBe(true);
    }
  });
});

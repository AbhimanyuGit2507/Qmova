import { randomBytes } from 'crypto';
import { FieldCipher, FieldCryptoError, isEncrypted } from '../field-cipher';
import {
  ENCRYPTED_COLUMNS,
  configureFieldCrypto,
  decryptFields,
  encryptFields,
  resetFieldCrypto,
} from '../field-crypto';
import {
  EnvKeyProvider,
  KeyConfigError,
  StaticKeyProvider,
  parseKeyRing,
} from '../key-provider';

const key = () => randomBytes(32);
const b64 = (b: Buffer) => b.toString('base64');

const cipherWith = (...ids: string[]) =>
  new FieldCipher(new StaticKeyProvider(ids.map((id) => ({ id, key: key() }))));

describe('FieldCipher', () => {
  it('round-trips and uses the versioned envelope', () => {
    const c = cipherWith('a');
    const enc = c.encrypt('sekret value ✓', 'Tenant.metaCloudToken');
    expect(enc.startsWith('enc:v1:a:')).toBe(true);
    expect(enc.split(':')).toHaveLength(6);
    expect(enc).not.toContain('sekret');
    expect(c.decrypt(enc, 'Tenant.metaCloudToken')).toBe('sekret value ✓');
  });

  it('uses a fresh IV for every value', () => {
    const c = cipherWith('a');
    expect(c.encrypt('same', 'X.y')).not.toBe(c.encrypt('same', 'X.y'));
  });

  it('is idempotent on already-encrypted values and leaves empty/nullish alone', () => {
    const c = cipherWith('a');
    const enc = c.encrypt('v', 'X.y');
    expect(c.encrypt(enc, 'X.y')).toBe(enc);
    expect(c.encrypt('', 'X.y')).toBe('');
    expect(c.encrypt(null, 'X.y')).toBeNull();
    expect(c.encrypt(undefined, 'X.y')).toBeUndefined();
  });

  it('returns legacy plaintext unchanged on read', () => {
    const c = cipherWith('a');
    expect(c.decrypt('plain-old-token', 'X.y')).toBe('plain-old-token');
    expect(c.decrypt('', 'X.y')).toBe('');
    expect(c.decrypt(null, 'X.y')).toBeNull();
    // even with no key configured at all
    expect(
      new FieldCipher(new StaticKeyProvider()).decrypt('legacy', 'X.y'),
    ).toBe('legacy');
  });

  it('detects tampering with any part of the envelope', () => {
    const c = cipherWith('a');
    const enc = c.encrypt('hello world', 'X.y');
    const [p, v, id, iv, tag, ct] = enc.split(':');
    const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    for (const bad of [
      [p, v, id, flip(iv), tag, ct],
      [p, v, id, iv, flip(tag), ct],
      [p, v, id, iv, tag, flip(ct)],
    ]) {
      expect(() => c.decrypt(bad.join(':'), 'X.y')).toThrow(FieldCryptoError);
    }
    expect(() => c.decrypt('enc:v1:a:onlythree', 'X.y')).toThrow(/Malformed/);
  });

  it('rejects a ciphertext moved to another column (AAD mismatch)', () => {
    const c = cipherWith('a');
    const enc = c.encrypt('doctor note', 'ClinicalNote.diagnosis');
    expect(() => c.decrypt(enc, 'ClinicalNote.plan')).toThrow(FieldCryptoError);
    expect(c.decrypt(enc, 'ClinicalNote.diagnosis')).toBe('doctor note');
  });

  it('rotates: decrypts with any ring key, encrypts with the active one', () => {
    const oldKey = key();
    const newKey = key();
    const before = new FieldCipher(
      new StaticKeyProvider([{ id: 'old', key: oldKey }]),
    );
    const legacy = before.encrypt('v', 'X.y');
    expect(before.keyIdOf(legacy)).toBe('old');

    const after = new FieldCipher(
      new StaticKeyProvider([
        { id: 'new', key: newKey },
        { id: 'old', key: oldKey },
      ]),
    );
    expect(after.decrypt(legacy, 'X.y')).toBe('v');
    expect(after.needsWrite(legacy)).toBe(false);
    expect(after.needsWrite(legacy, { rotate: true })).toBe(true);
    const rotated = after.rotate(legacy, 'X.y');
    expect(after.keyIdOf(rotated)).toBe('new');
    expect(after.needsWrite(rotated, { rotate: true })).toBe(false);

    // once the old key is dropped, only rotated values still decrypt
    const dropped = new FieldCipher(
      new StaticKeyProvider([{ id: 'new', key: newKey }]),
    );
    expect(dropped.decrypt(rotated, 'X.y')).toBe('v');
    expect(() => dropped.decrypt(legacy, 'X.y')).toThrow(
      /Unknown encryption key/,
    );
  });

  it('missing key: stores plaintext (warning once) and refuses to decrypt ciphertext', () => {
    const noKey = new FieldCipher(new StaticKeyProvider());
    const warn = jest
      .spyOn((noKey as any).logger, 'warn')
      .mockImplementation(() => undefined);
    expect(noKey.enabled).toBe(false);
    expect(noKey.encrypt('abc', 'X.y')).toBe('abc');
    expect(noKey.encrypt('def', 'X.y')).toBe('def');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(noKey.needsWrite('abc')).toBe(false);

    const enc = cipherWith('a').encrypt('abc', 'X.y');
    expect(() => noKey.decrypt(enc, 'X.y')).toThrow(/no FIELD_ENCRYPTION_KEY/);
  });

  it('JSON helpers round-trip and pass legacy JSON through', () => {
    const c = cipherWith('a');
    const meds = [{ name: 'Amoxicillin', dosage: '500mg' }];
    const stored = c.encryptJson(meds, 'Prescription.medications');
    expect(isEncrypted(stored)).toBe(true);
    expect(c.decryptJson(stored, 'Prescription.medications')).toEqual(meds);
    expect(c.decryptJson(meds, 'Prescription.medications')).toEqual(meds);
  });
});

describe('a cipher that may only read', () => {
  it('reads what another copy encrypted, and stores text as it is', () => {
    const keys = new StaticKeyProvider([{ id: 'k1', key: key() }]);
    const reader = new FieldCipher(keys, true);
    const stored = new FieldCipher(keys).encrypt('secret', 'X.y');
    expect(reader.decrypt(stored, 'X.y')).toBe('secret');
    expect(reader.encrypt('secret', 'X.y')).toBe('secret');
    expect(reader.encryptJson({ a: 1 }, 'X.y')).toEqual({ a: 1 });
  });
});

describe('key ring parsing', () => {
  it('parses FIELD_ENCRYPTION_KEYS with the first key active', () => {
    const k1 = key();
    const k2 = key();
    const ring = parseKeyRing({
      FIELD_ENCRYPTION_KEYS: `v2:${b64(k1)}, v1:${k2.toString('base64url')}`,
    });
    expect(ring.map((r) => r.id)).toEqual(['v2', 'v1']);
    expect(ring[0].key.equals(k1)).toBe(true);
    expect(ring[1].key.equals(k2)).toBe(true);
    expect(
      new EnvKeyProvider({
        FIELD_ENCRYPTION_KEYS: `v2:${b64(k1)}`,
      }).getActiveKey()?.id,
    ).toBe('v2');
  });

  it('accepts a single FIELD_ENCRYPTION_KEY (base64 or hex)', () => {
    const k = key();
    expect(
      parseKeyRing({
        FIELD_ENCRYPTION_KEY: b64(k),
      })[0].key.equals(k),
    ).toBe(true);
    expect(
      parseKeyRing({
        FIELD_ENCRYPTION_KEY: k.toString('hex'),
      })[0].key.equals(k),
    ).toBe(true);
  });

  it('returns an empty ring when nothing is set and rejects bad keys without echoing them', () => {
    expect(parseKeyRing({})).toEqual([]);
    expect(() =>
      parseKeyRing({
        FIELD_ENCRYPTION_KEY: b64(randomBytes(16)),
      }),
    ).toThrow(KeyConfigError);
    expect(() => parseKeyRing({ FIELD_ENCRYPTION_KEYS: 'nocolon' })).toThrow(
      /id:base64key/,
    );
    const secret = b64(randomBytes(10));
    let message = '';
    try {
      parseKeyRing({
        FIELD_ENCRYPTION_KEYS: `a:${secret}`,
      });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/must decode to 32 bytes/);
    expect(message).not.toContain(secret);
  });
});

describe('column registry helpers', () => {
  beforeEach(() => {
    configureFieldCrypto(new StaticKeyProvider([{ id: 'a', key: key() }]));
  });
  afterAll(() => resetFieldCrypto());

  it('encrypts and decrypts string and json columns', () => {
    const data = {
      tenantId: 't1',
      symptoms: 'cough',
      diagnosis: 'flu',
      plan: 'rest',
      vitals: { hr: 70 },
    };
    const enc = encryptFields('ClinicalNote', data);
    expect(enc.tenantId).toBe('t1');
    for (const f of ['symptoms', 'diagnosis', 'plan', 'vitals'] as const) {
      expect(isEncrypted(enc[f])).toBe(true);
    }
    expect(decryptFields('ClinicalNote', enc)).toEqual(data);

    const rx = encryptFields('Prescription', {
      medications: [{ name: 'x' }],
      notes: 'with food',
    });
    expect(isEncrypted(rx.medications)).toBe(true);
    expect(decryptFields('Prescription', rx)).toEqual({
      medications: [{ name: 'x' }],
      notes: 'with food',
    });
  });

  it('leaves absent / null fields alone (partial updates)', () => {
    expect(encryptFields('ClinicalNote', { plan: undefined })).toEqual({
      plan: undefined,
    });
    expect(decryptFields('ClinicalNote', { id: 'n', diagnosis: null })).toEqual(
      {
        id: 'n',
        diagnosis: null,
      },
    );
  });

  it('encrypts only credential properties of aiConfig', () => {
    const cfg = {
      enabled: true,
      geminiKey: 'AIzaSy-secret',
      apiKey: 'sk-secret',
      monthlyTokenQuota: 250000,
      model: 'flash',
    };
    const enc = encryptFields('Tenant', { aiConfig: cfg, name: 'n' }) as any;
    expect(enc.aiConfig.enabled).toBe(true);
    expect(enc.aiConfig.monthlyTokenQuota).toBe(250000);
    expect(enc.aiConfig.model).toBe('flash');
    expect(isEncrypted(enc.aiConfig.geminiKey)).toBe(true);
    expect(isEncrypted(enc.aiConfig.apiKey)).toBe(true);
    expect(decryptFields('Tenant', enc).aiConfig).toEqual(cfg);
    // spreading an encrypted config back in (updateTenantQuota) stays encrypted
    expect(
      encryptFields('Tenant', { aiConfig: enc.aiConfig }).aiConfig,
    ).toEqual(enc.aiConfig);
  });

  it('does not touch unregistered models and stores plaintext when no key is set', () => {
    expect(encryptFields('Visit', { notes: 'n' })).toEqual({ notes: 'n' });
    configureFieldCrypto(new StaticKeyProvider());
    jest
      .spyOn(require('../field-crypto').getFieldCipher().logger, 'warn')
      .mockImplementation(() => undefined);
    const out = encryptFields('GoogleIntegration', { accessToken: 'tok' });
    expect(out.accessToken).toBe('tok');
    expect(Object.keys(ENCRYPTED_COLUMNS)).toContain('GoogleIntegration');
  });
});

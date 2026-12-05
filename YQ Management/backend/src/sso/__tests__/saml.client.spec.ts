import { SignedXml } from 'xml-crypto'; // transitive dependency of node-saml, used only to build fixtures
import { inflateRawSync } from 'zlib';
import { SamlClient, emailFromProfile } from '../saml.client';
import { IDP_CERT, IDP_KEY, OTHER_CERT, OTHER_KEY } from './idp-fixtures';

const SP = 'https://api.example.test/auth/sso/saml/sp/tenant-1';
const ACS = 'https://api.example.test/auth/sso/saml/acs';
const IDP = 'https://idp.example.test/entity';

class MemCache {
  store = new Map<string, string>();
  async saveAsync(k: string, v: string) {
    this.store.set(k, v);
    return { value: v, createdAt: Date.now() };
  }
  async getAsync(k: string) {
    return this.store.get(k) ?? null;
  }
  async removeAsync(k: string | null) {
    const v = k ? (this.store.get(k) ?? null) : null;
    if (k) this.store.delete(k);
    return v;
  }
  async consumeAsync(k: string) {
    return this.removeAsync(k);
  }
}

function samlResponse(opts: {
  requestId: string;
  email: string;
  key?: string;
  cert?: string;
  sign?: boolean;
  audience?: string;
}) {
  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const later = new Date(now.getTime() + 5 * 60_000);
  const before = new Date(now.getTime() - 60_000);
  const xml =
    `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_resp1" Version="2.0" IssueInstant="${iso(now)}" Destination="${ACS}" InResponseTo="${opts.requestId}">` +
    `<saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">${IDP}</saml:Issuer>` +
    `<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>` +
    `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_assert1" Version="2.0" IssueInstant="${iso(now)}">` +
    `<saml:Issuer>${IDP}</saml:Issuer>` +
    `<saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${opts.email}</saml:NameID>` +
    `<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData InResponseTo="${opts.requestId}" NotOnOrAfter="${iso(later)}" Recipient="${ACS}"/></saml:SubjectConfirmation></saml:Subject>` +
    `<saml:Conditions NotBefore="${iso(before)}" NotOnOrAfter="${iso(later)}"><saml:AudienceRestriction><saml:Audience>${opts.audience ?? SP}</saml:Audience></saml:AudienceRestriction></saml:Conditions>` +
    `<saml:AuthnStatement AuthnInstant="${iso(now)}" SessionIndex="_s1"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:Password</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement>` +
    `<saml:AttributeStatement><saml:Attribute Name="email"><saml:AttributeValue>${opts.email}</saml:AttributeValue></saml:Attribute></saml:AttributeStatement>` +
    `</saml:Assertion></samlp:Response>`;
  let out = xml;
  if (opts.sign !== false) {
    const sig = new SignedXml({
      privateKey: opts.key ?? IDP_KEY,
      publicCert: opts.cert ?? IDP_CERT,
      signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
      canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
    });
    sig.addReference({
      xpath: "//*[local-name(.)='Assertion']",
      digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
      transforms: [
        'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
        'http://www.w3.org/2001/10/xml-exc-c14n#',
      ],
    });
    sig.computeSignature(xml, {
      location: {
        reference: "//*[local-name(.)='Assertion']/*[local-name(.)='Issuer']",
        action: 'after',
      },
    });
    out = sig.getSignedXml();
  }
  return Buffer.from(out).toString('base64');
}

describe('SamlClient (fixtures, no real IdP)', () => {
  const cfg = {
    entryPoint: 'https://idp.example.test/sso',
    issuer: IDP,
    cert: IDP_CERT,
    spEntityId: SP,
    acsUrl: ACS,
  };

  async function newRequest(client: SamlClient, cache: MemCache) {
    const url = await client
      .create(cfg, cache)
      .getAuthorizeUrlAsync('relay-1', undefined, {});
    const u = new URL(url);
    const xml = inflateRawSync(
      Buffer.from(u.searchParams.get('SAMLRequest')!, 'base64'),
    ).toString();
    expect(u.searchParams.get('RelayState')).toBe('relay-1');
    const id = /ID="([^"]+)"/.exec(xml)![1];
    return { id, xml };
  }

  const client = new SamlClient({ client: {} } as any);

  it('builds an SP-initiated AuthnRequest with the ACS url and SP entity id', async () => {
    const cache = new MemCache();
    const { id, xml } = await newRequest(client, cache);
    expect(xml).toContain(ACS);
    expect(xml).toContain(SP);
    expect(cache.store.has(id)).toBe(true);
  });

  it('accepts a correctly signed response and yields the email', async () => {
    const cache = new MemCache();
    const { id } = await newRequest(client, cache);
    const saml = client.create(cfg, cache);
    const { profile } = await saml.validatePostResponseAsync({
      SAMLResponse: samlResponse({ requestId: id, email: 'jane@acme.test' }),
    });
    expect(emailFromProfile(profile!)).toBe('jane@acme.test');
  });

  it('rejects an unsigned response', async () => {
    const cache = new MemCache();
    const { id } = await newRequest(client, cache);
    await expect(
      client.create(cfg, cache as any).validatePostResponseAsync({
        SAMLResponse: samlResponse({
          requestId: id,
          email: 'jane@acme.test',
          sign: false,
        }),
      }),
    ).rejects.toBeDefined();
  });

  it('rejects a response signed by a different key', async () => {
    const cache = new MemCache();
    const { id } = await newRequest(client, cache);
    await expect(
      client.create(cfg, cache as any).validatePostResponseAsync({
        SAMLResponse: samlResponse({
          requestId: id,
          email: 'jane@acme.test',
          key: OTHER_KEY,
          cert: OTHER_CERT,
        }),
      }),
    ).rejects.toBeDefined();
  });

  it('rejects an unknown InResponseTo and a replayed response', async () => {
    const cache = new MemCache();
    const saml = client.create(cfg, cache);
    await expect(
      saml.validatePostResponseAsync({
        SAMLResponse: samlResponse({
          requestId: '_never_issued',
          email: 'jane@acme.test',
        }),
      }),
    ).rejects.toBeDefined();

    const { id } = await newRequest(client, cache);
    const resp = samlResponse({ requestId: id, email: 'jane@acme.test' });
    await saml.validatePostResponseAsync({ SAMLResponse: resp });
    await expect(
      saml.validatePostResponseAsync({ SAMLResponse: resp }),
    ).rejects.toBeDefined();
  });

  it('rejects a response for another audience', async () => {
    const cache = new MemCache();
    const { id } = await newRequest(client, cache);
    await expect(
      client.create(cfg, cache as any).validatePostResponseAsync({
        SAMLResponse: samlResponse({
          requestId: id,
          email: 'jane@acme.test',
          audience: 'https://other-sp.example.test',
        }),
      }),
    ).rejects.toBeDefined();
  });

  it('emailFromProfile prefers attributes and falls back to an email NameID', () => {
    expect(emailFromProfile({ nameID: 'x', email: 'a@b.co' } as any)).toBe(
      'a@b.co',
    );
    expect(emailFromProfile({ nameID: 'c@d.co' } as any)).toBe('c@d.co');
    expect(emailFromProfile({ nameID: 'opaque-id' } as any)).toBeNull();
  });
});

import { Injectable, BadRequestException } from '@nestjs/common';
import * as dns from 'dns';
import * as net from 'net';

@Injectable()
export class WebhookUrlValidator {
  private readonly blockedHosts = new Set([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    '::',
    '169.254.169.254',
    'metadata.google.internal',
    'metadata.goog',
  ]);

  async validate(url: string): Promise<void> {
    await this.validateAndResolve(url);
  }

  /**
   * Validates the URL and returns the verified IPv4/IPv6 address(es) so callers
   * can pin the TCP connection to the exact IP that passed SSRF checks.
   */
  async validateAndResolve(
    url: string,
  ): Promise<{ hostname: string; addresses: dns.LookupAddress[] }> {
    if (!url || typeof url !== 'string') {
      throw new BadRequestException('Invalid webhook URL');
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new BadRequestException('Invalid webhook URL format');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new BadRequestException('Webhook URL must use HTTP or HTTPS');
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

    if (parsed.protocol === 'http:') {
      const isLocalHttp =
        hostname === 'localhost' ||
        hostname.endsWith('.localhost') ||
        hostname === '::1' ||
        this.isPrivateIpv4(hostname);
      if (!isLocalHttp) {
        throw new BadRequestException(
          'Insecure webhook URL: use HTTPS for external URLs',
        );
      }
    }

    if (
      this.blockedHosts.has(hostname) ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.local')
    ) {
      throw new BadRequestException(
        'Webhook URL points to a blocked internal address',
      );
    }

    const ipVersion = net.isIP(hostname);
    if (ipVersion !== 0) {
      if (this.isPrivateOrReservedIp(hostname)) {
        throw new BadRequestException(
          'Webhook URL points to a private/internal IP address',
        );
      }
      return {
        hostname,
        addresses: [{ address: hostname, family: ipVersion }],
      };
    }

    let records: dns.LookupAddress[];
    try {
      records = await this.resolveAllIps(hostname);
    } catch {
      throw new BadRequestException(
        'Webhook URL hostname could not be resolved',
      );
    }

    if (!records.length) {
      throw new BadRequestException(
        'Webhook URL hostname resolved to no addresses',
      );
    }

    for (const rec of records) {
      if (this.isPrivateOrReservedIp(rec.address)) {
        throw new BadRequestException(
          'Webhook URL resolves to a private/internal IP address',
        );
      }
    }

    return { hostname, addresses: records };
  }

  private resolveAllIps(hostname: string): Promise<dns.LookupAddress[]> {
    return new Promise((resolve, reject) => {
      dns.lookup(hostname, { all: true }, (err, addresses) => {
        if (err) {
          reject(err);
        } else {
          resolve(addresses);
        }
      });
    });
  }

  isPrivateOrReservedIp(ip: string): boolean {
    const clean = ip
      .replace(/^\[|\]$/g, '')
      .split('%')[0]
      .toLowerCase();
    const version = net.isIP(clean);
    if (version === 4) {
      return this.isPrivateIpv4(clean);
    }
    if (version === 6) {
      return this.isPrivateIpv6(clean);
    }
    return true;
  }

  private isPrivateIpv4(ip: string): boolean {
    if (net.isIPv4(ip) === false) return false;
    const ipNum = this.ipToNumber(ip);
    const privateRanges = [
      { start: '0.0.0.0', end: '0.255.255.255' }, // "This" network
      { start: '10.0.0.0', end: '10.255.255.255' }, // RFC1918
      { start: '100.64.0.0', end: '100.127.255.255' }, // CGNAT RFC6598
      { start: '127.0.0.0', end: '127.255.255.255' }, // Loopback
      { start: '169.254.0.0', end: '169.254.255.255' }, // Link-local / IMDS
      { start: '172.16.0.0', end: '172.31.255.255' }, // RFC1918
      { start: '192.0.0.0', end: '192.0.0.255' }, // IETF protocol assignments
      { start: '192.168.0.0', end: '192.168.255.255' }, // RFC1918
      { start: '198.18.0.0', end: '198.19.255.255' }, // Benchmark
      { start: '224.0.0.0', end: '255.255.255.255' }, // Multicast & reserved
    ];

    for (const range of privateRanges) {
      const start = this.ipToNumber(range.start);
      const end = this.ipToNumber(range.end);
      if (ipNum >= start && ipNum <= end) {
        return true;
      }
    }
    return false;
  }

  private isPrivateIpv6(ip: string): boolean {
    if (ip === '::' || ip === '::1') return true;

    // IPv4-mapped IPv6 in dotted form: ::ffff:127.0.0.1
    const v4MappedDotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (v4MappedDotted) {
      return this.isPrivateIpv4(v4MappedDotted[1]);
    }

    const hextets = this.expandIpv6Hextets(ip);
    if (!hextets) return true;

    // ::/128 (unspecified) or ::1/128 (loopback)
    const allZeroPrefix = hextets.slice(0, 7).every((h) => h === 0);
    if (allZeroPrefix && (hextets[7] === 0 || hextets[7] === 1)) {
      return true;
    }

    // ::ffff:0:0/96 (IPv4-mapped IPv6 in hex form, e.g. ::ffff:7f00:1)
    if (
      hextets[0] === 0 &&
      hextets[1] === 0 &&
      hextets[2] === 0 &&
      hextets[3] === 0 &&
      hextets[4] === 0 &&
      hextets[5] === 0xffff
    ) {
      const v4 = [
        (hextets[6] >> 8) & 0xff,
        hextets[6] & 0xff,
        (hextets[7] >> 8) & 0xff,
        hextets[7] & 0xff,
      ].join('.');
      return this.isPrivateIpv4(v4);
    }

    const first = hextets[0];
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 Unique Local (ULA)
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-Local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
    if (first === 0x0064 && hextets[1] === 0xff9b) return true; // 64:ff9b::/96 NAT64
    if (first === 0x0100 && hextets[1] === 0) return true; // 100::/64 discard

    return false;
  }

  private expandIpv6Hextets(ip: string): number[] | null {
    const parts = ip.split('::');
    if (parts.length > 2) return null;

    const left = parts[0] ? parts[0].split(':') : [];
    const right = parts.length === 2 && parts[1] ? parts[1].split(':') : [];

    const expandSide = (side: string[]): number[] | null => {
      const nums: number[] = [];
      for (const seg of side) {
        if (seg.includes('.')) {
          if (!net.isIPv4(seg)) return null;
          const octets = seg.split('.').map(Number);
          nums.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
        } else {
          const val = parseInt(seg, 16);
          if (Number.isNaN(val) || val < 0 || val > 0xffff) return null;
          nums.push(val);
        }
      }
      return nums;
    };

    const l = expandSide(left);
    const r = expandSide(right);
    if (!l || !r) return null;

    if (parts.length === 1) {
      return l.length === 8 ? l : null;
    }
    const missing = 8 - (l.length + r.length);
    if (missing < 1) return null;
    return [...l, ...new Array(missing).fill(0), ...r];
  }

  private ipToNumber(ip: string): number {
    const parts = ip.split('.').map(Number);
    return (
      ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
    );
  }
}

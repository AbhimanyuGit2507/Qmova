import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getTenantUrl(
  subdomain: string,
  path: string = '',
  customDomain?: string | null,
) {
  if (!subdomain && !customDomain) return '';
  if (typeof window === 'undefined') return '';

  const formattedPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  if (customDomain) {
    const cleanDomain = customDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .split(':')[0];
    if (cleanDomain) {
      return `https://${cleanDomain}${formattedPath}`;
    }
  }

  const curHost = window.location.hostname.toLowerCase();
  const isLanIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(curHost);
  const isLocal = curHost === 'localhost' || curHost.endsWith('.localhost') || curHost === '127.0.0.1' || isLanIp;
  const portPart = window.location.port ? `:${window.location.port}` : '';

  // If visitor is already browsing via a tenant's white-label custom domain,
  // keep generated links on the exact same origin instead of leaking platform subdomains.
  const envBaseClean = (process.env.NEXT_PUBLIC_DOMAIN_BASE || '')
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .toLowerCase();
  const isKnownPlatformHost =
    isLocal ||
    curHost === 'qmova.yqbuddy.com' ||
    curHost.endsWith('.qmova.yqbuddy.com') ||
    curHost === 'qmova.com' ||
    curHost.endsWith('.qmova.com') ||
    curHost === 'qmova.app' ||
    curHost.endsWith('.qmova.app') ||
    Boolean(
      envBaseClean &&
        (curHost === envBaseClean || curHost.endsWith(`.${envBaseClean}`)),
    );

  if (!isKnownPlatformHost) {
    return `${window.location.origin}${formattedPath}`;
  }

  if (isLocal) {
    if (curHost === '127.0.0.1' || isLanIp) {
      return `${window.location.protocol}//${curHost}${portPart}/t/${subdomain}${formattedPath}`;
    }
    return `${window.location.protocol}//${subdomain}.localhost${portPart}${formattedPath}`;
  }

  // Extract root apex host
  let baseHostname = '';
  if (process.env.NEXT_PUBLIC_DOMAIN_BASE) {
    baseHostname = process.env.NEXT_PUBLIC_DOMAIN_BASE.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  } else if (process.env.NEXT_PUBLIC_APP_URL) {
    try {
      baseHostname = new URL(process.env.NEXT_PUBLIC_APP_URL).hostname;
    } catch {}
  }

  if (!baseHostname) {
    baseHostname = window.location.hostname;
  }

  // Strip port if present
  baseHostname = baseHostname.split(':')[0].toLowerCase();

  // Strip known system prefixes or any existing subdomain from baseHostname
  const SYSTEM_PREFIXES = ['app', 'www', 'superadmin', 'admin', 'evo', 'api'];
  const parts = baseHostname.split('.');
  if (SYSTEM_PREFIXES.includes(parts[0]) || parts[0] === subdomain.toLowerCase()) {
    baseHostname = parts.slice(1).join('.');
  } else if (baseHostname.endsWith('.qmova.yqbuddy.com') && baseHostname !== 'qmova.yqbuddy.com') {
    baseHostname = 'qmova.yqbuddy.com';
  } else if (baseHostname.endsWith('.qmova.com') && baseHostname !== 'qmova.com') {
    baseHostname = 'qmova.com';
  } else if (parts.length >= 4) {
    baseHostname = parts.slice(1).join('.');
  }

  return `${window.location.protocol}//${subdomain}.${baseHostname}${portPart}${formattedPath}`;
}

export function slugify(text: string): string {
  if (!text) return '';
  return text
    .toString()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

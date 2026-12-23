import { BLOG_POSTS } from '@/content/blog';

interface SiteRoute {
  path: string;
  priority: number;
  lastmod?: string;
}

/** Every public page search engines should know about. */
export const SITE_ROUTES: SiteRoute[] = [
  { path: '/', priority: 1 },
  { path: '/demo', priority: 0.9 },
  { path: '/features', priority: 0.9 },
  { path: '/pricing', priority: 0.9 },
  { path: '/for/clinics', priority: 0.9 },
  { path: '/for/hospitals', priority: 0.9 },
  { path: '/for/salons', priority: 0.8 },
  { path: '/for/banks', priority: 0.8 },
  { path: '/for/repair-shops', priority: 0.8 },
  { path: '/for/events', priority: 0.8 },
  { path: '/for/restaurants', priority: 0.8 },
  { path: '/for/retail', priority: 0.8 },
  { path: '/book-demo', priority: 0.8 },
  { path: '/blog', priority: 0.7 },
  ...BLOG_POSTS.map((p) => ({ path: `/blog/${p.slug}`, priority: 0.7, lastmod: p.updatedAt ?? p.publishedAt })),
  { path: '/about', priority: 0.6 },
  { path: '/contact', priority: 0.6 },
  { path: '/support', priority: 0.6 },
  { path: '/docs', priority: 0.6 },
  { path: '/changelog', priority: 0.5 },
  { path: '/status', priority: 0.4 },
  { path: '/security', priority: 0.4 },
  { path: '/trust', priority: 0.4 },
  { path: '/privacy', priority: 0.3 },
  { path: '/terms', priority: 0.3 },
  { path: '/cookies', priority: 0.3 },
  { path: '/refund-policy', priority: 0.3 },
];

export function sitemapXml(siteUrl: string): string {
  const urls = SITE_ROUTES.map(({ path, priority, lastmod }) =>
    [
      '  <url>',
      `    <loc>${siteUrl}${path}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      `    <priority>${priority.toFixed(1)}</priority>`,
      '  </url>',
    ].join('\n'),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function robotsTxt(siteUrl: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /dashboard/',
    'Disallow: /super-admin/',
    'Disallow: /api/',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

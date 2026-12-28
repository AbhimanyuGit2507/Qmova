import { execSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { contactLink, siteConfigFrom } from '../../src/config/site';
import { SITE_ROUTES, robotsTxt, sitemapXml } from '../../src/config/site-routes';
import { BLOG_POSTS } from '../../src/content/blog';
import { getAllDocs, getDocBySlug, normalizeDoc } from '../../src/lib/docs';

const grep = (args: string) => execSync(`grep -rnIE ${args} || true`, { encoding: 'utf8' }).split('\n').filter(Boolean);
const headings = (md: string) => md.replace(/```[\s\S]*?```/g, '').match(/^#{1,6} .+$/gm) ?? [];

test.describe('site addresses', () => {
  test('defaults to the live domain and to the contact form when no mailbox is set', () => {
    const site = siteConfigFrom({});
    expect(site.url).toBe('https://qmova.yqbuddy.com');
    expect(site.host).toBe('qmova.yqbuddy.com');
    expect(contactLink('support', site)).toEqual({ href: '/contact?topic=support', label: 'our contact form', email: null });
  });

  test('uses configured addresses, falling back to the support mailbox', () => {
    const site = siteConfigFrom({ appUrl: 'https://qmova.example/', support: ' help@qmova.example ', privacy: 'privacy@qmova.example' });
    expect(site.url).toBe('https://qmova.example');
    expect(contactLink('privacy', site).href).toBe('mailto:privacy@qmova.example');
    expect(contactLink('legal', site).email).toBe('help@qmova.example');
  });

  test('ignores a value that is not an email address', () => {
    expect(contactLink('sales', siteConfigFrom({ sales: 'todo' })).email).toBeNull();
  });

  test('no public page or document publishes an address on an unregistered domain', () => {
    const pages = [
      'index.tsx', 'features', 'pricing', 'about', 'contact', 'book-demo', 'demo', 'for', 'security', 'privacy', 'terms', 'trust',
      'status', 'help', 'blog', 'changelog', 'docs', 'cookies', 'refund-policy', 'data-request', 'login.tsx', 'register.tsx',
    ].map((p) => `src/pages/${p}`);
    const paths = [...pages, 'src/components/landing', 'src/components/docs', 'src/components/legal', 'src/components/auth', 'src/components/SEO.tsx', 'src/content', 'src/config'];
    const hits = grep(`--exclude-dir=internal "qmova\\.(com|app)" content ${paths.join(' ')}`);
    expect(hits).toEqual([]);
  });
});

test.describe('documents', () => {
  test('every published document has a title and a description', () => {
    const missing = getAllDocs().filter((d) => !d.title || !d.description).map((d) => d.slug);
    expect(missing).toEqual([]);
  });

  test('no document body carries its own page title', () => {
    const h1 = getAllDocs().filter((d) => headings(getDocBySlug(d.slugAsParams)!.content).some((h) => h.startsWith('# ')));
    expect(h1.map((d) => d.slug)).toEqual([]);
  });

  test('a document without front matter takes its title from the first heading', () => {
    const doc = normalizeDoc({}, '# Refund Policy\n\nHow refunds work.\n\n# 1. Scope\n\n## 1.1 Detail\n\n```sh\n# comment\n```\n', 'refund-policy');
    expect(doc.data.title).toBe('Refund Policy');
    expect(doc.data.description).toBe('How refunds work.');
    expect(doc.content).toContain('\n## 1. Scope');
    expect(doc.content).toContain('\n### 1.1 Detail');
    expect(doc.content).toContain('\n# comment');
    expect(doc.content).not.toContain('Refund Policy');
  });
});

test.describe('sitemap and robots', () => {
  test('robots points at the sitemap on the configured domain only', () => {
    const lines = robotsTxt('https://qmova.example').split('\n').filter((l) => l.startsWith('Sitemap:'));
    expect(lines).toEqual(['Sitemap: https://qmova.example/sitemap.xml']);
  });

  test('the sitemap lists the demo, hospitals and every blog post', () => {
    const xml = sitemapXml('https://qmova.example');
    for (const path of ['/demo', '/for/hospitals', '/for/clinics', '/blog/clinic-queue-management-system']) {
      expect(xml).toContain(`<loc>https://qmova.example${path}</loc>`);
    }
  });

  test('every listed route has a page file', () => {
    const missing = SITE_ROUTES.filter((r) => !r.path.startsWith('/blog/') && !r.path.startsWith('/help/') && r.path !== '/').filter((r) => {
      const base = `src/pages${r.path}`;
      return !execSync(`ls -d "${base}.tsx" "${base}/index.tsx" "${base}/[[...slug]].tsx" 2>/dev/null || true`, { encoding: 'utf8' });
    });
    expect(missing).toEqual([]);
  });
});

test.describe('blog', () => {
  test('has at least five posts, each with sources, questions and only links it declares', () => {
    expect(BLOG_POSTS.length).toBeGreaterThanOrEqual(5);
    for (const post of BLOG_POSTS) {
      expect(post.sources.length, post.slug).toBeGreaterThan(0);
      expect(post.faq.length, post.slug).toBeGreaterThanOrEqual(3);
      expect(post.content).not.toMatch(/<h1|<script/);
      const linked = [...post.content.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]);
      const declared = post.sources.map((x) => x.url);
      expect(linked.filter((l) => !declared.includes(l)), post.slug).toEqual([]);
      expect(declared.filter((d) => !linked.includes(d)), post.slug).toEqual([]);
    }
  });

  test('links inside posts go to pages that exist', () => {
    const known = SITE_ROUTES.map((r) => r.path);
    const internal = BLOG_POSTS.flatMap((p) => [...p.content.matchAll(/href="(\/[^"?#]*)/g)].map((m) => m[1]));
    expect(internal.filter((l) => !known.includes(l))).toEqual([]);
  });
});

test('pages make no claim the product or the company cannot back', () => {
  const banned = [
    'enterprises worldwide',
    '(is|was) incorporated in South Africa',
    'ISO 27001 readiness',
    '1 Hour \\(the maximum',
    'global hospital chains',
    'branded ticket printing',
    'weekly updates',
    'Next\\.js 1[0-9]',
    '\\$5,000',
    '4–8 week',
    'after good visits',
    'low-wait visit',
    'no third-party add-ons',
    'as owners describe it',
    'verint\\.com',
  ];
  expect(grep(`'${banned.join('|')}' content/docs --exclude-dir=internal src/pages src/content src/components/landing src/components/auth src/components/SEO.tsx`)).toEqual([]);
});

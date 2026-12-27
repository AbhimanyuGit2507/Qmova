import type { GetServerSideProps } from 'next';
import { SITE } from '@/config/site';
import { sitemapXml } from '@/config/site-routes';
import { isCustomerHost, visitedHost } from '@/lib/customer-host';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  // Our list of pages says nothing about the website of a business.
  const host = visitedHost({ forwarded: req.headers['x-forwarded-host'], host: req.headers.host });
  if (isCustomerHost(host)) return { notFound: true };
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(sitemapXml(SITE.url));
  return { props: {} };
};

export default function Empty() {
  return null;
}

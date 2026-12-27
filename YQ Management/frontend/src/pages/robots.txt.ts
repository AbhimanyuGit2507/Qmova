import type { GetServerSideProps } from 'next';
import { SITE } from '@/config/site';
import { customerRobotsTxt, robotsTxt } from '@/config/site-routes';
import { isCustomerHost, visitedHost } from '@/lib/customer-host';

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  const host = visitedHost({ forwarded: req.headers['x-forwarded-host'], host: req.headers.host });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(isCustomerHost(host) ? customerRobotsTxt : robotsTxt(SITE.url));
  return { props: {} };
};

export default function Empty() {
  return null;
}

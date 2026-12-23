import type { GetServerSideProps } from 'next';
import { SITE } from '@/config/site';
import { robotsTxt } from '@/config/site-routes';

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(robotsTxt(SITE.url));
  return { props: {} };
};

export default function Empty() {
  return null;
}

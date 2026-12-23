import type { GetServerSideProps } from 'next';
import { SITE } from '@/config/site';
import { sitemapXml } from '@/config/site-routes';

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(sitemapXml(SITE.url));
  return { props: {} };
};

export default function Empty() {
  return null;
}

import { GetServerSideProps } from 'next';
import { portalBaseFromHeaders } from '@/lib/portal-routes';

export const getServerSideProps: GetServerSideProps = async (context) => {
  const portalBase = portalBaseFromHeaders(context.req.headers);
  
  // Convert query object to query string
  const { subdomain, ...restQuery } = context.query;
  const queryString = new URLSearchParams(restQuery as Record<string, string>).toString();
  
  const basePath = `${portalBase}/booking`;
  const destination = queryString ? `${basePath}?${queryString}` : basePath;

  return {
    redirect: {
      destination,
      permanent: false,
    },
  };
};

export default function TenantIndex() {
  return null;
}

import type { GetServerSideProps } from 'next';

/**
 * Tenant-scoped ticket status route redirects cleanly to the canonical
 * customer status tracker (`/customer/status/[id]`).
 */
export const getServerSideProps: GetServerSideProps = async (context) => {
  const tokenId = typeof context.params?.tokenId === 'string' ? context.params.tokenId : '';
  return {
    redirect: {
      destination: tokenId ? `/customer/status/${encodeURIComponent(tokenId)}` : '/customer/lookup',
      permanent: false,
    },
  };
};

export default function TenantStatusRedirect() {
  return null;
}

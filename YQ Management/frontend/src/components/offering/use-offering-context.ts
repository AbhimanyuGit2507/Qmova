import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { departmentsOf } from '@/lib/departments';

/**
 * Business-level facts the offering editor needs: the currency to price in and
 * whether online payments can be offered. Queries share the app-wide cache keys.
 */
export function useOfferingContext(enabled = true) {
  const tenantQuery = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled,
    staleTime: 60_000,
  });

  const paymentQuery = useQuery<AnyFixMe>({
    queryKey: ['tenant-payment-status'],
    queryFn: () => fetchApi('/tenant-payments/status').catch(() => null),
    enabled,
    staleTime: 60_000,
  });

  const servicesQuery = useQuery<AnyFixMe[] | null>({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled,
    staleTime: 60_000,
  });

  const tenant = tenantQuery.data;
  const status = paymentQuery.data;

  const services = Array.isArray(servicesQuery.data) ? servicesQuery.data : [];
  const priced = services.filter(
    (s) => s?.basePrice && s?.priceCurrency,
  );
  const currencyFromServices = priced.length ? priced[priced.length - 1].priceCurrency : undefined;

  const currency: string =
    tenant?.currency || tenant?.taxConfig?.currency || status?.currency || currencyFromServices || 'ZAR';

  const onlinePaymentsActive = Boolean(
    (status?.isOnlinePaymentsEnabled ?? true) &&
      (status?.chargesEnabled || status?.status === 'ENABLED') &&
      (status?.stripe?.connected || status?.paystack?.connected || status?.accountId),
  );

  return {
    departments: departmentsOf(services),
    currency: String(currency).toUpperCase(),
    onlinePaymentsActive,
    paymentsLoading: paymentQuery.isLoading,
    loading: tenantQuery.isLoading || paymentQuery.isLoading,
  };
}

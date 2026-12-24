import { useQuery } from '@tanstack/react-query';
import { resolveCanonicalIndustry, type CanonicalIndustrySpec } from '@yq/shared';
import { useAuth } from '../components/AuthContext';
import { fetchApi } from '../lib/api';

/** The kind of business this workspace said it is, e.g. `dental_clinic`. */
export function useBusinessType(): string | undefined {
  const { user } = useAuth();
  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });
  return tenant?.businessType;
}

/** The words and desk that fit this workspace's kind of business. */
export function useIndustry(): CanonicalIndustrySpec {
  return resolveCanonicalIndustry(useBusinessType());
}

export default useIndustry;

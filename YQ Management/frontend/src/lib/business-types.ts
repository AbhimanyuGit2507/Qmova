import { useQuery } from '@tanstack/react-query';
import { fetchApi } from './api';

export interface BusinessType {
  key: string;
  name: string;
  description: string;
  services: { name: string }[];
}

export interface BusinessIndustry {
  key: string;
  name: string;
  subTypes: BusinessType[];
}

/** The industries and business types offered at sign-up and in settings. */
export function useBusinessTypes() {
  const { data } = useQuery({
    queryKey: ['business-catalog'],
    queryFn: () => fetchApi('/onboarding/business-catalog') as Promise<BusinessIndustry[]>,
    staleTime: Infinity,
  });
  const industries = Array.isArray(data) ? data : [];
  const nameOf = (key: string) =>
    industries.flatMap((i) => i.subTypes).find((t) => t.key === key)?.name ??
    // Older types that are no longer offered.
    key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return { industries, nameOf };
}

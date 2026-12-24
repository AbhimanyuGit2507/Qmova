import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';

/** A form filled in at a desk: vital signs, a job sheet, a colour card... */
export interface VisitRecord {
  id: string;
  templateKey: string;
  data?: Record<string, unknown> | null;
  rows?: string[] | null;
  updatedAt?: string;
}

/** What the team wrote down on a visit. The server leaves out what the reader may not see. */
export function useVisitRecords(visitId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['visit-records', visitId],
    queryFn: async () => (await fetchApi<VisitRecord[]>(`/visits/${visitId}/records`)) ?? [],
    enabled: Boolean(visitId) && enabled,
    retry: false,
  });
}

export interface VisitFile {
  id: string;
  url: string;
  caption?: string | null;
  kind?: string;
}

/** Photos and documents added to a visit. */
export function useVisitFiles(visitId: string | null | undefined) {
  return useQuery({
    queryKey: ['visit-files', visitId],
    queryFn: async () => (await fetchApi<VisitFile[]>(`/visits/${visitId}/attachments`)) ?? [],
    enabled: Boolean(visitId),
    retry: false,
  });
}

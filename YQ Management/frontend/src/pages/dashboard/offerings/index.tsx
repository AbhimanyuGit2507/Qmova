import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2, Unlink } from 'lucide-react';
import AdminLayout from '@/components/AdminLayout';
import { ServicesSettings, type ServiceFlowSummary } from '@/components/settings/ServicesSettings';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { Button, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';
import { fetchApi } from '@/lib/api';

interface FlowRow extends ServiceFlowSummary {
  name?: string;
  serviceId?: string | null;
}

/** Services, their visit flows and catalogs, in one list. */
export default function OfferingsPage() {
  const queryClient = useQueryClient();
  const [deleteFlowId, setDeleteFlowId] = useState<string | null>(null);

  const { data: flows } = useQuery<FlowRow[] | null>({
    queryKey: ['service-flows'],
    queryFn: () => fetchApi('/service-flows'),
  });

  const flowsByService: Record<string, FlowRow> = {};
  const unattached: FlowRow[] = [];
  for (const f of flows ?? []) {
    if (f.serviceId) flowsByService[f.serviceId] = f;
    else unattached.push(f);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/service-flows/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      toast.success('Flow deleted');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not delete the flow'),
  });

  return (
    <AdminLayout pageTitle="Offerings">
      <Head>
        <title>Offerings | Qmova</title>
      </Head>
      <div className="w-full space-y-6">
        <ServicesSettings flowsByService={flowsByService} />

        {unattached.length > 0 && (
          <SectionCard>
            <SectionCardHeader
              icon={<Unlink strokeWidth={1.75} />}
              title="Unattached flows"
              description="These visit flows are not linked to any service, so no customer goes through them. Open one to attach it, or delete it."
            />
            <SectionCardBody>
              <ul className="divide-y divide-border">
                {unattached.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href={`/dashboard/journeys/${f.id}`} className="min-w-0 truncate text-sm font-medium text-on-surface hover:underline">
                      {f.name || 'Untitled flow'}
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${f.name || 'flow'}`}
                      onClick={() => setDeleteFlowId(f.id)}
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            </SectionCardBody>
          </SectionCard>
        )}
      </div>

      <ConfirmModal
        isOpen={!!deleteFlowId}
        onClose={() => setDeleteFlowId(null)}
        onConfirm={async () => {
          if (!deleteFlowId) return;
          await deleteMutation.mutateAsync(deleteFlowId);
          setDeleteFlowId(null);
        }}
        title="Delete flow"
        description="This flow is not used by any service. Delete it? This cannot be undone."
        confirmText="Delete flow"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </AdminLayout>
  );
}

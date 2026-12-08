import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { Download, ShieldCheck, Database, Shield, ExternalLink } from 'lucide-react';
import {
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';

export default function PrivacySettings() {
  const [isExporting, setIsExporting] = useState(false);

  const { data: acceptedPolicies = [], isLoading } = useQuery({
    queryKey: ['policies', 'accepted'],
    queryFn: () => fetchApi('/policies/accepted'),
  });

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const data = await fetchApi('/users/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qmova_data_export_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Data export downloaded successfully');
    } catch (err) {
      console.error(err);
      toast.error('Failed to export data');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Shield strokeWidth={1.75} />}
          title="Accepted Policies"
          description="Legal agreements accepted for your user account."
        />
        <SectionCardBody className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : acceptedPolicies.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck />}
              title="No policies accepted yet"
              description="Review and accept our Terms of Service and Privacy Policy."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    try {
                      await fetchApi('/policies/accept', {
                        method: 'POST',
                        body: JSON.stringify({ type: 'TERMS_OF_SERVICE', version: '1.0' }),
                      });
                      await fetchApi('/policies/accept', {
                        method: 'POST',
                        body: JSON.stringify({ type: 'PRIVACY_POLICY', version: '1.0' }),
                      });
                      if (typeof window !== 'undefined') {
                        localStorage.setItem('qmova_policies_accepted_v1', 'true');
                      }
                      toast.success('Policies accepted');
                      window.location.reload();
                    } catch {
                      toast.error('Failed to accept policies');
                    }
                  }}
                >
                  Accept Policies
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {acceptedPolicies.map(
                (acceptance: {
                  id: string;
                  acceptedAt: string;
                  policy: { type: string; version: string };
                }) => (
                  <div
                    key={acceptance.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-on-surface capitalize">
                        {acceptance.policy.type.replace(/_/g, ' ').toLowerCase()}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-on-surface-variant">
                        Version {acceptance.policy.version} · Accepted{' '}
                        {new Date(acceptance.acceptedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const url =
                          acceptance.policy.type === 'TERMS_OF_SERVICE'
                            ? '/docs/legal/terms-of-service'
                            : '/docs/legal/privacy-policy';
                        window.open(url, '_blank');
                      }}
                    >
                      View
                      <ExternalLink className="size-3.5" strokeWidth={1.75} />
                    </Button>
                  </div>
                ),
              )}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Database strokeWidth={1.75} />}
          title="Personal Data Export"
          description="Request a machine-readable JSON export of your personal and workspace activity."
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportData}
              loading={isExporting}
            >
              <Download className="size-3.5" strokeWidth={1.75} />
              Request Data Export
            </Button>
          }
        />
      </SectionCard>
    </div>
  );
}

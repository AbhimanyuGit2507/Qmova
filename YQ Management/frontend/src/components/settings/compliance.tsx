import React, { useState } from 'react';
import { useAuth } from '../AuthContext';
import { Download, Trash2, AlertTriangle, Scale } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { useRouter } from 'next/router';
import {
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function ComplianceSettings() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  if (!user) return null;
  const isOwner = user.role === 'OWNER' || user.role === 'SUPER_ADMIN';

  const handleExport = async () => {
    setIsExporting(true);
    setExportSuccess(false);
    try {
      const data = await fetchApi('/tenant/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qmova-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      setExportSuccess(true);
    } catch (err) {
      console.error('Failed to export data', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setIsDeleting(true);
    try {
      await fetchApi('/users/me', { method: 'DELETE' });
      await logout();
      router.push('/');
    } catch (err) {
      console.error('Failed to delete account', err);
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Scale strokeWidth={1.75} />}
          title="Export Workspace Data"
          description="Download a machine-readable JSON copy of all workspace data under our Data Retention Policy."
          actions={
            <Button
              type="button"
              size="sm"
              onClick={handleExport}
              loading={isExporting}
              disabled={!isOwner}
            >
              <Download className="size-3.5" strokeWidth={1.75} />
              {isExporting ? 'Preparing Export...' : 'Export JSON Data'}
            </Button>
          }
        />
        {(!isOwner || exportSuccess) && (
          <SectionCardBody className="pt-4">
            {!isOwner && (
              <Notice tone="danger">Only workspace administrators can export workspace data.</Notice>
            )}
            {exportSuccess && (
              <Notice tone="success">Export successfully generated and downloaded.</Notice>
            )}
          </SectionCardBody>
        )}
      </SectionCard>

      <SectionCard className="border-danger/30">
        <SectionCardHeader
          icon={<Trash2 className="text-danger" strokeWidth={1.75} />}
          title="Danger Zone: Delete Account"
          description="Permanently delete your account. Workspace owners will also permanently remove workspace data, customers, and visit histories."
          actions={
            !showDeleteConfirm ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
              >
                Delete Account
              </Button>
            ) : null
          }
        />
        {showDeleteConfirm && (
          <SectionCardBody className="space-y-4 bg-danger-soft/30">
            <div className="flex items-start gap-2.5 text-sm text-on-surface">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={1.75} />
              <div>
                <p className="font-semibold">Confirm Permanent Deletion</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Type <code className="rounded bg-danger-soft px-1.5 py-0.5 font-mono font-semibold text-danger">DELETE</code> to proceed. This cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field label="Confirmation">
                  <Input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="font-mono"
                  />
                </Field>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteConfirmText('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleDeleteAccount}
                  disabled={deleteConfirmText !== 'DELETE'}
                  loading={isDeleting}
                >
                  Confirm Deletion
                </Button>
              </div>
            </div>
          </SectionCardBody>
        )}
      </SectionCard>
    </div>
  );
}

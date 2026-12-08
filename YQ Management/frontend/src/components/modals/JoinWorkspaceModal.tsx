import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Notice,
} from '../ui';

interface JoinWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (workspaceName?: string) => void;
  onCustomSubmit?: (cleanCode: string) => Promise<boolean>;
  title?: string;
  description?: string;
}

export function JoinWorkspaceModal({
  isOpen,
  onClose,
  onSuccess,
  onCustomSubmit,
  title = 'Join a Workspace',
  description = 'Enter the 8-character invite code from your team manager to join their workspace.',
}: JoinWorkspaceModalProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (isLoading) return;
    setInviteCode('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = inviteCode.trim().replace(/[-\s]/g, '').toUpperCase();

    if (!cleanCode) {
      setError('Please enter your invite code');
      return;
    }
    if (cleanCode.length < 6) {
      setError('Invite codes are typically 8 characters long');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (onCustomSubmit) {
        const success = await onCustomSubmit(cleanCode);
        if (success) {
          handleClose();
        }
        return;
      }

      const res = await fetchApi('/auth/join-with-invite', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: cleanCode }),
      });

      const workspaceName = res?.workspaceName || 'your new workspace';
      toast.success(`Successfully joined ${workspaceName}! Reloading...`, { duration: 4000 });

      if (onSuccess) {
        onSuccess(workspaceName);
      }

      handleClose();

      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 1200);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Invalid or expired invite code. Please check with your administrator.';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      size="sm"
      flush
    >
      <DialogBody className="p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col items-center pt-1 text-center">
            <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-info-soft text-primary">
              <Shield className="size-5" />
            </div>

            <DialogTitle className="text-lg">{title}</DialogTitle>
            <DialogDescription className="mt-1 max-w-sm leading-relaxed">
              {description}
            </DialogDescription>
          </div>

          {error && (
            <Notice tone="danger" icon={<AlertCircle />} className="text-xs">
              {error}
            </Notice>
          )}

          <Field label="Invite Code" hint="Case-insensitive • 8 characters">
            <Input
              type="text"
              autoFocus
              maxLength={12}
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value.toUpperCase());
                if (error) setError(null);
              }}
              placeholder="e.g. ABCD1234"
              className="h-11 text-center font-mono text-base font-bold tracking-[0.25em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
              disabled={isLoading}
            />
          </Field>

          <div className="mt-1 flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isLoading}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !inviteCode.trim()}
              loading={isLoading}
              className="flex-1"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogBody>
    </Dialog>
  );
}

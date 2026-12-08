import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  fieldBase,
} from '../ui';

interface CreateStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationId?: string;
}

export function CreateStaffModal({ isOpen, onClose, locationId }: CreateStaffModalProps) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState('ACTIVE');

  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/staff', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      toast.success('Staff member created successfully');
      handleClose();
    },
    onError: () => toast.error('Error creating staff member'),
  });

  const handleClose = () => {
    setName('');
    setStatus('ACTIVE');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    createMutation.mutate({
      name: name.trim(),
      status,
      ...(locationId && { locationId }),
    });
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
      <DialogHeader onClose={handleClose}>
        <DialogTitle>New Staff Member</DialogTitle>
        <DialogDescription>Add an on-ground provider or desk specialist.</DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-4">
          <Field label="Full Name" required>
            <Input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Dr. Jane Smith"
              required
            />
          </Field>

          <Field label="Status">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={cn(fieldBase, 'h-9 cursor-pointer')}
            >
              <option value="ACTIVE">Active</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={createMutation.isPending || !name.trim()}
            loading={createMutation.isPending}
          >
            {createMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {createMutation.isPending ? 'Creating...' : 'Add Staff'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

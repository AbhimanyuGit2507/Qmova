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

interface CreateResourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationId?: string;
}

export function CreateResourceModal({ isOpen, onClose, locationId }: CreateResourceModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState('ROOM');
  const [status, setStatus] = useState('ACTIVE');

  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/resource', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      toast.success('Resource created successfully');
      handleClose();
    },
    onError: () => toast.error('Error creating resource'),
  });

  const handleClose = () => {
    setName('');
    setType('ROOM');
    setStatus('ACTIVE');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    createMutation.mutate({
      name: name.trim(),
      type,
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
        <DialogTitle>New Resource</DialogTitle>
        <DialogDescription>Add a room, station, vehicle, or physical equipment unit.</DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-4">
          <Field label="Resource Name" required>
            <Input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Massage Room 1, MRI Machine"
              required
            />
          </Field>

          <Field label="Resource Type">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={cn(fieldBase, 'h-9 cursor-pointer')}
            >
              <option value="ROOM">Room</option>
              <option value="EQUIPMENT">Equipment</option>
              <option value="VEHICLE">Vehicle</option>
              <option value="OTHER">Other</option>
            </select>
          </Field>

          <Field label="Status">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={cn(fieldBase, 'h-9 cursor-pointer')}
            >
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Maintenance</option>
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
            {createMutation.isPending ? 'Creating...' : 'Create Resource'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

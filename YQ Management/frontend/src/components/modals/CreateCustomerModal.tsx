import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import PhoneInput from '../PhoneInput';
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

interface CreateCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (customer: AnyFixMe) => void;
}

export function CreateCustomerModal({ isOpen, onClose, onSuccess }: CreateCustomerModalProps) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data: { name: string; phone?: string; email?: string; notes?: string }) =>
      fetchApi('/customer', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer created successfully');
      if (onSuccess) onSuccess(data);
      handleClose();
    },
    onError: () => toast.error('Error creating customer'),
  });

  const handleClose = () => {
    setName('');
    setAge('');
    setGender('');
    setPhone('');
    setEmail('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const noteParts: string[] = [];
    if (age) noteParts.push(`Age: ${age}`);
    if (gender) noteParts.push(`Gender: ${gender}`);
    const notesStr = noteParts.length > 0 ? noteParts.join(' | ') : undefined;

    createMutation.mutate({
      name: name.trim(),
      phone: phone || undefined,
      email: email || undefined,
      notes: notesStr,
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
        <DialogTitle>Add Customer</DialogTitle>
        <DialogDescription>Create a customer profile for walk-ins or bookings.</DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-4">
          <Field label="Full Name" required>
            <Input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. John Doe"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Age" hint="Optional">
              <Input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                min={0}
                max={150}
                placeholder="e.g. 30"
              />
            </Field>

            <Field label="Gender" hint="Optional">
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className={cn(fieldBase, 'cursor-pointer')}
              >
                <option value="">Select gender...</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </Field>
          </div>

          <Field label="Phone Number">
            <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
              <PhoneInput
                value={phone}
                onChange={setPhone}
                className="w-full text-sm text-on-surface"
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </Field>

          <Field label="Email Address">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="john@example.com"
            />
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
            {createMutation.isPending ? 'Adding...' : 'Add Customer'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

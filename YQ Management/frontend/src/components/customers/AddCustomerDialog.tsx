import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import PhoneInput from '@/components/PhoneInput';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, Field, Input } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { useBranchZone } from '@/hooks/useBranchZone';
import { countryForZone } from '@/lib/country-codes';
import type { Country } from 'react-phone-number-input';
import { customerSavedMessage } from '@/lib/customer-saved';

/** Saves a customer record only: no visit, no queue ticket. */
export function AddCustomerDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const country = countryForZone(useBranchZone()) as Country | undefined;

  const close = () => {
    setName('');
    setPhone('');
    setEmail('');
    onClose();
  };

  const save = useMutation({
    mutationFn: () =>
      fetchApi('/customer', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), phone: phone || undefined, email: email.trim() || undefined }),
      }),
    onSuccess: (record) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(customerSavedMessage(record));
      close();
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save the customer'),
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()} size="sm" flush>
      <DialogHeader onClose={close}>
        <DialogTitle>Add customer</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save.mutate();
        }}
      >
        <DialogBody className="space-y-4">
          <Field label="Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </Field>
          <Field label="Phone">
            <PhoneInput defaultCountry={country} value={phone} onChange={setPhone} className="w-full text-sm text-on-surface" />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!name.trim()}>
            Save customer
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

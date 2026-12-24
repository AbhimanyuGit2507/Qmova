import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Select,
  SelectItem,
} from '@/components/ui';
import { fetchApi } from '../../lib/api';
import { countryCodes } from '../../lib/country-codes';

const FIELDS = [
  { key: 'legalName', label: 'Registered business name', max: 200 },
  { key: 'taxNumber', label: 'VAT or GST number', max: 30 },
  { key: 'addressLine1', label: 'Address', max: 200 },
  { key: 'addressLine2', label: 'Address, second line', max: 200 },
  { key: 'city', label: 'City', max: 100 },
  { key: 'region', label: 'Province or state', max: 100 },
  { key: 'postalCode', label: 'Postal code', max: 20 },
] as const;

type FieldKey = (typeof FIELDS)[number]['key'] | 'countryCode';
type Profile = Partial<Record<FieldKey, string | null>>;

const COUNTRIES = [...countryCodes].sort((a, b) => a.name.localeCompare(b.name));

/** Who the invoices are made out to. */
export function BillingDetailsCard() {
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Profile>({});
  const { data, isLoading } = useQuery({
    queryKey: ['billing-profile'],
    queryFn: async () =>
      (await fetchApi<{ profile: Profile | null }>('/billing/profile')) ?? { profile: null },
  });
  const values: Profile = { ...data?.profile, ...edits };

  const save = useMutation({
    mutationFn: () =>
      fetchApi<{ profile: Profile }>('/billing/profile', {
        method: 'PUT',
        body: JSON.stringify(
          Object.fromEntries(
            [...FIELDS.map((f) => f.key), 'countryCode' as const].map((key) => [
              key,
              values[key] || null,
            ]),
          ),
        ),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['billing-profile'], saved);
      setEdits({});
      toast.success('Billing details saved');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save billing details'),
  });

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<FileText strokeWidth={1.75} />}
        title="Billing details"
        description="Shown on your invoices. Fill these in before an invoice is issued; an issued invoice does not change."
      />
      <SectionCardBody>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <Field key={f.key} label={f.label}>
                <Input
                  value={values[f.key] ?? ''}
                  maxLength={f.max}
                  disabled={isLoading}
                  onChange={(e) => setEdits({ ...edits, [f.key]: e.target.value })}
                />
              </Field>
            ))}
            <Field label="Country">
              <Select
                value={values.countryCode ?? null}
                disabled={isLoading}
                placeholder="Choose a country"
                onValueChange={(countryCode) => setEdits({ ...edits, countryCode })}
              >
                {COUNTRIES.map((c) => (
                  <SelectItem key={c.country} value={c.country}>
                    {c.name}
                  </SelectItem>
                ))}
              </Select>
            </Field>
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={Object.keys(edits).length === 0}
            loading={save.isPending}
          >
            Save billing details
          </Button>
        </form>
      </SectionCardBody>
    </SectionCard>
  );
}

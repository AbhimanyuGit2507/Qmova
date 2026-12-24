import React, { useState, useEffect } from 'react';
import { Save, Building2, Receipt } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useLocation } from '../LocationContext';
import { taxDefaults, taxMismatch, taxPreset } from '../../lib/tax-defaults';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import {
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Switch,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

const REGIMES = [
  { country: 'IN', label: 'India (GST)' },
  { country: 'ZA', label: 'South Africa (VAT)' },
  { country: 'US', label: 'United States (Sales Tax)' },
  { country: 'GB', label: 'United Kingdom (VAT)' },
  { country: 'OTHER', label: 'Other / Custom' },
];

export default function TaxSettings() {
  const { user } = useAuth();
  const { allowedLocations } = useLocation();
  const branchTimezone = allowedLocations[0]?.timezone;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [savedCountry, setSavedCountry] = useState<string | null>(null);
  const [operatingCountries, setOperatingCountries] = useState<string[]>([]);

  const [form, setForm] = useState({
    country: 'OTHER',
    taxRegime: 'Tax',
    businessLegalName: '',
    taxNumber: '',
    defaultTaxRatePercent: '0',
    taxInclusive: false,
    invoicePrefix: 'INV',
  });
  const [sent, setSent] = useState(0);

  useEffect(() => {
    const loadTenant = async () => {
      try {
        const data = await fetchApi('/tenant/me');
        setTenantId(data.id);
        const saved = data.taxConfig || {};
        setSavedCountry(saved.country ?? null);
        setOperatingCountries(data.operatingCountries ?? []);
        const fallback = saved.country
          ? { country: saved.country as string, ...taxPreset(saved.country) }
          : taxDefaults(data.operatingCountries, branchTimezone);
        setForm((prev) => ({
          ...prev,
          country: fallback.country,
          taxRegime: saved.taxRegime || fallback.taxRegime,
          businessLegalName: saved.businessLegalName || '',
          taxNumber: saved.taxNumber || '',
          defaultTaxRatePercent: saved.defaultTaxRatePercent?.toString() ?? fallback.defaultTaxRatePercent,
          taxInclusive: saved.taxInclusive ?? fallback.taxInclusive,
        }));
        setSent(data.invoiceCounter ?? 0);
        if (data.invoicePrefix) {
          setForm((prev) => ({ ...prev, invoicePrefix: data.invoicePrefix }));
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Your tax details could not be loaded. Reload the page.');
      } finally {
        setLoading(false);
      }
    };
    if (user?.tenantId) {
      loadTenant();
    }
  }, [user, branchTimezone]);

  const handleSave = async (values = form) => {
    if (!tenantId) return;
    const rate = Number(values.defaultTaxRatePercent.replace(',', '.'));
    if (!(rate >= 0 && rate <= 100)) {
      toast.error('Enter a tax rate between 0 and 100.');
      return;
    }
    if (!/^[A-Z0-9-]{1,10}$/.test(values.invoicePrefix)) {
      toast.error('Start invoice numbers with 1 to 10 letters or digits.');
      return;
    }
    setSaving(true);
    try {
      const taxConfig = {
        country: values.country,
        taxRegime: values.taxRegime,
        businessLegalName: values.businessLegalName.trim(),
        taxNumber: values.taxNumber.trim(),
        defaultTaxRatePercent: rate,
        taxInclusive: values.taxInclusive,
      };

      await fetchApi(`/tenant/${tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          taxConfig,
          invoicePrefix: values.invoicePrefix,
        }),
      });
      setSavedCountry(values.country);
      toast.success('Saved');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Not saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const updateCountry = (country: string) => {
    const preset = taxPreset(country);
    setForm((prev) => ({
      ...prev,
      country,
      taxRegime: preset.taxRegime,
      defaultTaxRatePercent: preset.defaultTaxRatePercent,
      taxInclusive: preset.taxInclusive,
    }));
  };

  const mismatch = taxMismatch(savedCountry, operatingCountries, branchTimezone);
  const regimeName = (country: string) => REGIMES.find((r) => r.country === country)?.label ?? country;

  const applyCountryDefault = () => {
    if (!mismatch) return;
    const values = { ...form, ...mismatch };
    setForm(values);
    void handleSave(values);
  };

  if (loading) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      {mismatch && (
        <Notice
          tone="warning"
          title={`Invoices are set to ${regimeName(savedCountry!)}`}
          action={
            <Button type="button" size="sm" variant="outline" onClick={applyCountryDefault} loading={saving}>
              Switch to {regimeName(mismatch.country)} and save
            </Button>
          }
        >
          Your business looks like it is in another country. The default there is {mismatch.taxRegime}{' '}
          {mismatch.defaultTaxRatePercent}%. Nothing changes until you choose it.
        </Notice>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<Building2 strokeWidth={1.75} />}
          title="Business and tax details"
          description="These are printed on every receipt and invoice your customers get."
        />
        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Country and tax">
              <select
                value={form.country}
                onChange={(e) => updateCountry(e.target.value)}
                className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
              >
                {REGIMES.map((r) => (
                  <option key={r.country} value={r.country}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Registered business name" hint="Only if it is different from the name customers know.">
              <Input
                type="text"
                value={form.businessLegalName}
                onChange={(e) => setForm({ ...form, businessLegalName: e.target.value })}
                placeholder="e.g. Sunrise Clinic (Pty) Ltd"
                maxLength={120}
              />
            </Field>

            <Field
              label={`${form.taxRegime} number`}
              hint="Leave this empty if you are not registered. Your receipts then do not say “Tax invoice”."
            >
              <Input
                type="text"
                value={form.taxNumber}
                onChange={(e) => setForm({ ...form, taxNumber: e.target.value.toUpperCase() })}
                maxLength={40}
                placeholder={`Your ${form.taxRegime} number`}
              />
            </Field>

            <Field label="Tax rate (%)" hint="Use 0 if you do not charge tax.">
              <Input
                inputMode="decimal"
                value={form.defaultTaxRatePercent}
                onChange={(e) => setForm({ ...form, defaultTaxRatePercent: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface-container-low/50 p-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface">My prices already include tax</p>
              <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                On: a R100 service costs the customer R100, tax included. Off: tax is added on top of the price.
              </p>
            </div>
            <Switch
              aria-label="My prices already include tax"
              checked={form.taxInclusive}
              onCheckedChange={(checked) => setForm({ ...form, taxInclusive: checked })}
              className="mt-0.5"
            />
          </div>
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Receipt strokeWidth={1.75} />}
          title="Invoice numbers"
          description="Every bill gets the next number."
        />
        <SectionCardBody>
          <div className="max-w-sm">
            <Field
              label="Start invoice numbers with"
              hint={
                <>
                  Next invoice:{' '}
                  <strong className="font-mono text-on-surface">
                    {form.invoicePrefix || 'INV'}-{new Date().getFullYear()}-{String(sent + 1).padStart(4, '0')}
                  </strong>
                </>
              }
            >
              <Input
                type="text"
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="font-mono"
                maxLength={10}
                placeholder="INV"
              />
            </Field>
          </div>
        </SectionCardBody>
        <SectionCardFooter hint="Used from the next bill on. Bills already made stay as they are.">
          <Button type="button" size="sm" onClick={() => handleSave()} loading={saving}>
            <Save className="size-3.5" strokeWidth={1.75} />
            Save
          </Button>
        </SectionCardFooter>
      </SectionCard>
    </div>
  );
}

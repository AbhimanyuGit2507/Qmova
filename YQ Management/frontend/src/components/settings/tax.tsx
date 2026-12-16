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
        if (data.invoicePrefix) {
          setForm((prev) => ({ ...prev, invoicePrefix: data.invoicePrefix }));
        }
      } catch (err) {
        console.error('Failed to load tenant', err);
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
    setSaving(true);
    try {
      const taxConfig = {
        country: values.country,
        taxRegime: values.taxRegime,
        businessLegalName: values.businessLegalName,
        taxNumber: values.taxNumber,
        defaultTaxRatePercent: parseFloat(values.defaultTaxRatePercent) || 0,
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
      toast.success('Tax & Invoicing settings saved successfully');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save tax settings');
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
          Your business appears to be in another country. The default there is {mismatch.taxRegime}{' '}
          {mismatch.defaultTaxRatePercent}%. Nothing changes until you choose it.
        </Notice>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<Building2 strokeWidth={1.75} />}
          title="Tax Compliance"
          description="Configure your business legal details and regional tax settings."
        />
        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Country & Tax Regime">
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

            <Field label="Business Legal Name">
              <Input
                type="text"
                value={form.businessLegalName}
                onChange={(e) => setForm({ ...form, businessLegalName: e.target.value })}
                placeholder="e.g. Acme Corp Ltd."
              />
            </Field>

            <Field label={`Tax Registration Number (${form.taxRegime})`}>
              <Input
                type="text"
                value={form.taxNumber}
                onChange={(e) => setForm({ ...form, taxNumber: e.target.value })}
                className="uppercase"
                placeholder={`Your ${form.taxRegime} number`}
              />
            </Field>

            <Field label="Default Tax Rate (%)">
              <Input
                type="number"
                step="0.01"
                value={form.defaultTaxRatePercent}
                onChange={(e) => setForm({ ...form, defaultTaxRatePercent: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface-container-low/50 p-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface">Prices are Tax Inclusive</p>
              <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                If enabled, service prices already include tax and invoices reverse-calculate tax from the total. If disabled, tax is added on top of the subtotal.
              </p>
            </div>
            <Switch
              aria-label="Prices are Tax Inclusive"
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
          title="Invoice Preferences"
          description="Set how your invoices are numbered and generated."
        />
        <SectionCardBody>
          <div className="max-w-sm">
            <Field
              label="Invoice Number Prefix"
              hint={
                <>
                  Next invoice will be:{' '}
                  <strong className="font-mono text-on-surface">
                    {form.invoicePrefix || 'INV'}-2026-XXXX
                  </strong>
                </>
              }
            >
              <Input
                type="text"
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                className="uppercase font-mono"
                placeholder="INV"
              />
            </Field>
          </div>
        </SectionCardBody>
        <SectionCardFooter hint="Applies to newly generated customer receipts and PDF invoices.">
          <Button type="button" size="sm" onClick={() => handleSave()} loading={saving}>
            <Save className="size-3.5" strokeWidth={1.75} />
            Save Settings
          </Button>
        </SectionCardFooter>
      </SectionCard>
    </div>
  );
}

import { tr, useLanguage } from '@/lib/i18n';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { fetchApi } from '../../../lib/api';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { CustomerPortalShell } from '../../../components/customer/CustomerPortalShell';
import { Button, Field, Input, Notice } from '@/components/ui';

function getFieldKey(field: AnyFixMe, idx: number): string {
  return field?.id || field?.name || `field_${idx}`;
}

export default function FormStepPage() {
  useLanguage();
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const stepId = typeof router.query.stepId === 'string' ? router.query.stepId : '';
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [visitData, setVisitData] = useState<AnyFixMe>(null);
  const [step, setStep] = useState<AnyFixMe>(null);
  const [formData, setFormData] = useState<Record<string, AnyFixMe>>({});
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!router.isReady || !token || !stepId) return;
    let cancelled = false;

    const loadData = async () => {
      try {
        const res = await fetchApi<AnyFixMe>(`/public-visit/${encodeURIComponent(token)}`);
        if (!res) throw new Error(tr('Visit Not Found'));
        if (cancelled) return;
        setVisitData(res);

        const steps = res.token?.visitSteps || res.steps || [];
        const currentStep = steps.find(
          (s: AnyFixMe) => s.id === stepId || s.templateStepId === stepId,
        );
        if (!currentStep) throw new Error(tr('This form step could not be found.'));
        if (currentStep.type !== 'FORM') throw new Error(tr('This step is not a customer form.'));

        setStep(currentStep);

        if (currentStep.formData) {
          setFormData(currentStep.formData);
        }
        if (currentStep.status === 'COMPLETED' || currentStep.status === 'DONE') {
          setSuccess(true);
        }
      } catch (err: AnyFixMe) {
        if (!cancelled) setLoadError(err?.message || tr('Failed to load form.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [router.isReady, token, stepId]);

  const rawSchema =
    step?.templateStep?.formConfig?.fields ||
    step?.templateStep?.customerView?.fields ||
    step?.templateStep?.formSchema ||
    [];
  const schema: AnyFixMe[] = Array.isArray(rawSchema) ? rawSchema : [];
  const isFormEmpty = schema.length === 0;

  const runSubmit = async () => {
    if (!token || !step) return;

    for (let idx = 0; idx < schema.length; idx++) {
      const field = schema[idx];
      const key = getFieldKey(field, idx);
      if (field.required) {
        const val = formData[key];
        if (
          field.type === 'multiselect' &&
          (!Array.isArray(val) || val.length === 0)
        ) {
          setSubmitError(tr('Please select at least one option for "{label}".', { label: field.label || key }));
          return;
        }
        if (
          field.type !== 'multiselect' &&
          (val === undefined || val === null || val === '' || val === false)
        ) {
          setSubmitError(tr('Please complete "{label}".', { label: field.label || key }));
          return;
        }
      }
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      await fetchApi(`/public-visit/${encodeURIComponent(token)}/submit-form/${encodeURIComponent(step.id)}`, {
        method: 'POST',
        body: JSON.stringify({ formData }),
      });
      setSuccess(true);
    } catch (err: AnyFixMe) {
      setSubmitError(err?.message || tr('Failed to submit form'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSubmit();
  };

  const handleInputChange = (name: string, value: AnyFixMe) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const tenant = visitData?.token?.tenant || null;
  const pageTitle = tenant?.name ? `${step?.name || tr('Customer Form')} | ${tenant.name}` : (step?.name || tr('Customer Form'));

  return (
    <CustomerPortalShell
      title={pageTitle}
      tenant={tenant}
      subtitle={step?.name}
      backHref={token ? `/customer/status/${encodeURIComponent(token)}` : undefined}
      backLabel={tr('Back to Ticket')}
      maxWidth="sm"
    >
      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <div className="h-7 w-2/3 rounded-lg bg-surface-container animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-surface-container animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-surface-container animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-surface-container animate-pulse" />
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-danger/30 bg-card p-6 text-center space-y-4 shadow-xs">
          <div className="size-12 rounded-2xl bg-danger-soft text-danger flex items-center justify-center mx-auto">
            <AlertCircle className="size-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-on-surface">{tr('Form unavailable')}</h1>
            <p className="text-sm text-on-surface-variant">{loadError}</p>
          </div>
          {token && (
            <Link
              href={`/customer/status/${encodeURIComponent(token)}`}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-surface-container px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-high transition-colors"
            >
              {tr('Back to Ticket')}
            </Link>
          )}
        </div>
      ) : success ? (
        <div className="rounded-2xl border border-success/30 bg-card p-7 text-center space-y-5 shadow-xs">
          <div className="size-14 rounded-2xl bg-success-soft text-success flex items-center justify-center mx-auto">
            <CheckCircle2 className="size-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-on-surface">{tr('Submitted')}</h1>
            <p className="text-sm text-on-surface-variant">
              {step?.name && <strong>{step.name}: </strong>}
              {tr('Thank you. Your details have been saved to your visit.')}
            </p>
          </div>
          <Button
            type="button"
            size="lg"
            block
            onClick={() => router.push(`/customer/status/${encodeURIComponent(token)}`)}
            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            {tr('View Live Ticket Pass')}
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-on-surface">
              {step?.name || tr('Please fill out this form')}
            </h1>
            {step?.templateStep?.customerInstruction && (
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {step.templateStep.customerInstruction}
              </p>
            )}
          </div>

          {isFormEmpty ? (
            <div className="text-center py-4 space-y-4">
              <p className="text-sm text-on-surface-variant">
                {tr('No additional questions are required for this step. Tap below to confirm completion.')}
              </p>
              {submitError && <Notice tone="danger">{submitError}</Notice>}
              <Button
                type="button"
                size="lg"
                block
                loading={submitting}
                onClick={() => void runSubmit()}
                className="min-h-12 font-bold"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                <span>{tr('Continue')}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {schema.map((field: AnyFixMe, idx: number) => {
                const key = getFieldKey(field, idx);
                const label = field.label || field.name || tr('Question {idx}', { idx: idx + 1 });
                const val = formData[key];
                return (
                  <Field key={key} label={label} required={Boolean(field.required)}>
                    {field.type === 'textarea' ? (
                      <textarea
                        required={Boolean(field.required)}
                        value={val || ''}
                        onChange={(e) => handleInputChange(key, e.target.value)}
                        rows={3}
                        placeholder={field.placeholder || ''}
                        className="w-full rounded-xl border border-input bg-surface-container-lowest p-3 text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                        style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                      />
                    ) : field.type === 'select' || field.type === 'dropdown' ? (
                      <select
                        required={Boolean(field.required)}
                        value={val || ''}
                        onChange={(e) => handleInputChange(key, e.target.value)}
                        className="w-full min-h-12 rounded-xl border border-input bg-surface-container-lowest px-3.5 text-base sm:text-sm text-on-surface outline-none focus:ring-2"
                        style={{ '--tw-ring-color': 'var(--brand, var(--primary))' } as React.CSSProperties}
                      >
                        <option value="">{tr('Select an option')}</option>
                        {(field.options || []).map((opt: string) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'radio' ? (
                      <fieldset className="space-y-2 rounded-xl border border-border bg-surface-container-low/50 p-3">
                        <legend className="sr-only">{label}</legend>
                        {(field.options || []).map((opt: string) => (
                          <label key={opt} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-on-surface">
                            <input
                              type="radio"
                              name={key}
                              value={opt}
                              checked={(val || '') === opt}
                              onChange={() => handleInputChange(key, opt)}
                              required={Boolean(field.required) && !val}
                              className="size-4 shrink-0"
                              style={{ accentColor: 'var(--brand, #1571FF)' }}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </fieldset>
                    ) : field.type === 'multiselect' ? (
                      <fieldset className="space-y-2 rounded-xl border border-border bg-surface-container-low/50 p-3">
                        <legend className="sr-only">{label}</legend>
                        {(field.options || []).map((opt: string) => {
                          const currentVals: string[] = Array.isArray(val) ? val : [];
                          const isChecked = currentVals.includes(opt);
                          return (
                            <label key={opt} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-on-surface">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...currentVals, opt]
                                    : currentVals.filter((v: string) => v !== opt);
                                  handleInputChange(key, next);
                                }}
                                className="size-4 rounded shrink-0"
                                style={{ accentColor: 'var(--brand, #1571FF)' }}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ) : field.type === 'checkbox' ? (
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-container-low/40 px-3.5 py-2 text-sm text-on-surface">
                        <input
                          type="checkbox"
                          required={Boolean(field.required)}
                          checked={Boolean(val)}
                          onChange={(e) => handleInputChange(key, e.target.checked)}
                          className="size-4 rounded shrink-0"
                          style={{ accentColor: 'var(--brand, #1571FF)' }}
                        />
                        <span>{field.description || field.placeholder || tr('Yes, I confirm')}</span>
                      </label>
                    ) : (
                      <Input
                        type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                        min={field.min ?? undefined}
                        max={field.max ?? undefined}
                        required={Boolean(field.required)}
                        value={val ?? ''}
                        onChange={(e) => handleInputChange(key, e.target.value)}
                        placeholder={field.placeholder || ''}
                        inputSize="touch"
                      />
                    )}
                  </Field>
                );
              })}

              {submitError && <Notice tone="danger">{submitError}</Notice>}

              <Button
                type="submit"
                size="lg"
                block
                loading={submitting}
                className="min-h-12 text-base font-bold mt-2"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                <span>{tr('Submit Form')}</span>
                <ArrowRight className="size-4" />
              </Button>
            </form>
          )}
        </div>
      )}
    </CustomerPortalShell>
  );
}

import { QuestionField } from '@/components/forms/QuestionField';
import { tr, useLanguage } from '@/lib/i18n';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { fetchApi } from '../../../lib/api';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { CustomerPortalShell } from '../../../components/customer/CustomerPortalShell';
import { Button, Notice } from '@/components/ui';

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
                return (
                  <QuestionField
                    key={key}
                    question={{ ...field, label: field.label || field.name || tr('Question {idx}', { idx: idx + 1 }) }}
                    value={formData[key]}
                    onChange={(next) => handleInputChange(key, next)}
                  />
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

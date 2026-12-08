import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Shield,
} from 'lucide-react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

export function AcceptPoliciesModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const isAccepted =
      localStorage.getItem('qmova_policies_accepted_v2') ||
      localStorage.getItem('qmova_policies_accepted_v1');
    if (!isAccepted && router.pathname.startsWith('/dashboard')) {
      const timer = setTimeout(() => setIsOpen(true), 1200);
      return () => clearTimeout(timer);
    }
  }, [router.pathname]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    if (scrollHeight - scrollTop - clientHeight < 35) {
      setHasScrolledToBottom(true);
    }
  };

  const handleAccept = async () => {
    if (!accepted || !hasScrolledToBottom || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await fetchApi('/policies/accept', {
        method: 'POST',
        body: JSON.stringify({ type: 'TERMS_OF_SERVICE', version: '2.0' }),
      }).catch(() => {});
      await fetchApi('/policies/accept', {
        method: 'POST',
        body: JSON.stringify({ type: 'PRIVACY_POLICY', version: '2.0' }),
      }).catch(() => {});

      localStorage.setItem('qmova_policies_accepted_v2', 'true');
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
      setIsOpen(false);
    } catch (err) {
      console.error('Error recording policy acceptance:', err);
      localStorage.setItem('qmova_policies_accepted_v2', 'true');
      setIsOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => {}} size="lg" flush>
      <DialogHeader>
        <div className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Shield className="size-5" />
          </div>
          <div>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              Qmova Legal Governance Update
              <Badge tone="success" size="sm">
                Version 2.0
              </Badge>
            </DialogTitle>
            <DialogDescription>
              Review and accept our updated Terms of Service and Privacy Policy before continuing.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 space-y-5 overflow-y-auto p-5 text-sm leading-relaxed text-on-surface-variant"
        style={{ scrollBehavior: 'smooth' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
          <span>Scroll to the bottom of this document to unlock acceptance.</span>
          <div className="flex items-center gap-3 font-medium text-primary">
            <Link
              href="/docs/legal/terms-of-service"
              target="_blank"
              className="flex items-center gap-1 hover:underline"
            >
              Terms <ExternalLink className="size-3" />
            </Link>
            <Link
              href="/docs/legal/privacy-policy"
              target="_blank"
              className="flex items-center gap-1 hover:underline"
            >
              Privacy <ExternalLink className="size-3" />
            </Link>
          </div>
        </div>

        <section className="space-y-2.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <FileText className="size-4 text-primary" />
            1. Commercial Terms of Service &amp; Operational Disclaimers
          </h4>
          <p className="text-xs leading-relaxed">
            By operating a Qmova Workspace, you acknowledge that Qmova provides multi-tenant visit
            management, digital queuing, appointment booking, and workflow software. You agree to
            the following core provisions:
          </p>
          <ul className="list-disc space-y-2 pl-5 text-xs">
            <li>
              <strong className="text-on-surface">Non-Merchant Facilitator Status:</strong> All
              payments facilitated via integrated gateways (Ozow Instant EFT, Stripe Connect, or
              Pay-at-Counter) flow directly to your merchant account. Qmova acts solely as a
              technology facilitator and is NOT the Merchant of Record. Automated platform
              application fees are non-refundable. You maintain sole authority and responsibility
              for managing patron refunds and disputes.
            </li>
            <li>
              <strong className="text-on-surface">Qmova AI Copilot Governance:</strong> All AI
              Copilot features (including wait-time analyses, catalog pricing recommendations, and
              workflow mutations) generate preview diff cards for human review. No live
              configuration change is executed without your explicit confirmation. Qmova disclaims
              all liability for operational downtime, lost revenue, or pricing discrepancies
              resulting from confirmed AI recommendations.
            </li>
            <li>
              <strong className="text-on-surface">
                Queue Dynamics &amp; Medical Triage Safe Harbor:
              </strong>{' '}
              Wait times and queue positions are dynamic algorithmic approximations. Real-world
              venue congestion, medical emergency triage, and no-shows are the sole operational
              responsibility of the Customer. Qmova bears no liability for patron walkaways or
              medical outcomes.
            </li>
            <li>
              <strong className="text-on-surface">WhatsApp Messaging Conduit:</strong> Where you
              link your WhatsApp account, you warrant that all outbound messages comply with
              Meta&apos;s Business Policies, POPIA, and anti-spam legislation. Qmova acts as a
              passive technical conduit.
            </li>
            <li>
              <strong className="text-on-surface">Limitation of Liability:</strong> To the maximum
              extent permitted by applicable law, Qmova&apos;s aggregate liability is capped at
              the total amount paid by Customer in the preceding twelve (12) months (or $100 USD).
              All disputes are subject to binding arbitration under South African arbitration law
              with an express class action waiver.
            </li>
          </ul>
        </section>

        <div className="h-px w-full bg-border" />

        <section className="space-y-2.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Shield className="size-4 text-success" />
            2. Privacy Policy &amp; POPIA / GDPR Data Governance
          </h4>
          <p className="text-xs leading-relaxed">
            We protect personal information in strict compliance with the Protection of Personal
            Information Act (POPIA 4 of 2013) and the General Data Protection Regulation (GDPR):
          </p>
          <ul className="list-disc space-y-2 pl-5 text-xs">
            <li>
              <strong className="text-on-surface">Responsible Party vs. Operator:</strong> The
              Customer is the Responsible Party (Data Controller) and owns all customer records,
              booking questions, and patron profiles. Qmova acts as the Operator (Data Processor)
              processing data solely under your instructions. We never sell or broker patron data.
            </li>
            <li>
              <strong className="text-on-surface">Zero AI Model Training:</strong> Prompt data,
              workspace configuration details, and patron intake responses submitted through Qmova AI
              Copilot are processed ephemerally and are strictly NOT used to train third-party
              foundation models.
            </li>
            <li>
              <strong className="text-on-surface">Special Personal Health Information:</strong> For
              healthcare and clinic workspaces, sensitive intake data (ID numbers, medical aid
              details, clinical symptoms) is protected with TLS 1.3 encryption in transit, AES-256 at
              rest, and logical tenant isolation.
            </li>
            <li>
              <strong className="text-on-surface">Retention &amp; Anonymization:</strong> Completed
              queue records are automatically anonymized after 30 days by default, and Customers can
              execute on-demand GDPR/POPIA right-to-be-forgotten deletion workflows anytime.
            </li>
          </ul>
        </section>

        <div className="pt-2 text-center">
          <Badge tone="neutral" variant="outline" size="sm" className="font-mono">
            <CheckCircle2 className="size-3.5 text-success" />
            OFFICIAL QMOVA LEGAL GOVERNANCE • VERSION 2.0 VERIFIED
          </Badge>
        </div>
      </div>

      <DialogFooter className="flex-col items-stretch gap-3 sm:flex-col">
        <label
          className={cn(
            'flex items-start gap-3 rounded-xl border p-3 transition-colors',
            hasScrolledToBottom
              ? 'cursor-pointer border-border bg-card hover:bg-surface-container-low'
              : 'cursor-not-allowed border-border bg-surface-container opacity-55',
          )}
        >
          <input
            type="checkbox"
            checked={accepted}
            disabled={!hasScrolledToBottom}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 size-4 rounded border-input accent-primary"
          />
          <div className="text-xs text-on-surface-variant">
            <span className="font-semibold text-on-surface">
              I agree on behalf of my organization
            </span>{' '}
            to the updated Qmova Terms of Service, Privacy Policy, AI Copilot Governance, and Payment
            Terms.
          </div>
        </label>

        <div className="flex items-center justify-between gap-4">
          <span className="text-xs">
            {!hasScrolledToBottom ? (
              <span className="flex items-center gap-1.5 text-warning">
                <AlertTriangle className="size-3.5" /> Scroll to the bottom to enable confirmation
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-success">
                <CheckCircle2 className="size-3.5" /> Ready to confirm
              </span>
            )}
          </span>

          <Button
            type="button"
            onClick={handleAccept}
            disabled={!accepted || !hasScrolledToBottom || isSubmitting}
            loading={isSubmitting}
          >
            <span>Confirm &amp; Continue</span>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
}

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, FileText, CheckCircle2, AlertTriangle, ExternalLink, Lock, Sparkles, CreditCard, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { fetchApi } from '../../lib/api';

export function AcceptPoliciesModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    // Check if policies are already accepted
    const isAccepted = localStorage.getItem('qmova_policies_accepted_v2') || localStorage.getItem('qmova_policies_accepted_v1');
    // Only show on dashboard routes if not accepted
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
      // Still set local storage so user is not blocked
      localStorage.setItem('qmova_policies_accepted_v2', 'true');
      setIsOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-6 bg-zinc-950/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-3xl bg-zinc-900 border border-zinc-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        >
          {/* Header */}
          <div className="p-5 sm:p-6 border-b border-zinc-800 bg-zinc-950/90 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  Qmova Legal Governance Update
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Version 2.0
                  </span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Please review and accept our updated Terms of Service and Privacy Policy before continuing.
                </p>
              </div>
            </div>
          </div>

          {/* Scrollable Content Area */}
          <div 
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-zinc-300 text-sm leading-relaxed"
            style={{ scrollBehavior: 'smooth' }}
          >
            {/* Callout */}
            <div className="p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 text-xs flex items-center justify-between gap-3">
              <span className="text-zinc-400">
                Scroll to the bottom of this document to unlock acceptance.
              </span>
              <div className="flex items-center gap-3 text-sky-400 font-medium">
                <Link href="/docs/legal/terms-of-service" target="_blank" className="hover:underline flex items-center gap-1">
                  Terms <ExternalLink className="w-3 h-3" />
                </Link>
                <Link href="/docs/legal/privacy-policy" target="_blank" className="hover:underline flex items-center gap-1">
                  Privacy <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* Terms of Service Section */}
            <section className="space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-400" />
                1. Commercial Terms of Service &amp; Operational Disclaimers
              </h3>
              <p className="text-xs sm:text-sm text-zinc-300">
                By operating a Qmova Workspace, you acknowledge that Qmova provides multi-tenant visit management, digital queuing, appointment booking, and workflow software. You agree to the following core provisions:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs text-zinc-400">
                <li>
                  <strong className="text-zinc-200">Non-Merchant Facilitator Status:</strong> All payments facilitated via integrated gateways (Ozow Instant EFT, Stripe Connect, or Pay-at-Counter) flow directly to your merchant account. Qmova acts solely as a technology facilitator and is NOT the Merchant of Record. Automated platform application fees are non-refundable. You maintain sole authority and responsibility for managing patron refunds and disputes.
                </li>
                <li>
                  <strong className="text-zinc-200">Qmova AI Copilot Governance:</strong> All AI Copilot features (including wait-time analyses, catalog pricing recommendations, and workflow mutations) generate preview diff cards for human review. No live configuration change is executed without your explicit confirmation. Qmova disclaims all liability for operational downtime, lost revenue, or pricing discrepancies resulting from confirmed AI recommendations.
                </li>
                <li>
                  <strong className="text-zinc-200">Queue Dynamics &amp; Medical Triage Safe Harbor:</strong> Wait times and queue positions are dynamic algorithmic approximations. Real-world venue congestion, medical emergency triage, and no-shows are the sole operational responsibility of the Customer. Qmova bears no liability for patron walkaways or medical outcomes.
                </li>
                <li>
                  <strong className="text-zinc-200">WhatsApp Messaging Conduit:</strong> Where you link your WhatsApp account, you warrant that all outbound messages comply with Meta&apos;s Business Policies, POPIA, and anti-spam legislation. Qmova acts as a passive technical conduit.
                </li>
                <li>
                  <strong className="text-zinc-200">Limitation of Liability:</strong> To the maximum extent permitted by applicable law, Qmova&apos;s aggregate liability is capped at the total amount paid by Customer in the preceding twelve (12) months (or $100 USD). All disputes are subject to binding arbitration under South African arbitration law with an express class action waiver.
                </li>
              </ul>
            </section>

            <div className="h-px w-full bg-zinc-800" />

            {/* Privacy Policy Section */}
            <section className="space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                2. Privacy Policy &amp; POPIA / GDPR Data Governance
              </h3>
              <p className="text-xs sm:text-sm text-zinc-300">
                We protect personal information in strict compliance with the Protection of Personal Information Act (POPIA 4 of 2013) and the General Data Protection Regulation (GDPR):
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs text-zinc-400">
                <li>
                  <strong className="text-zinc-200">Responsible Party vs. Operator:</strong> The Customer is the Responsible Party (Data Controller) and owns all customer records, booking questions, and patron profiles. Qmova acts as the Operator (Data Processor) processing data solely under your instructions. We never sell or broker patron data.
                </li>
                <li>
                  <strong className="text-zinc-200">Zero AI Model Training:</strong> Prompt data, workspace configuration details, and patron intake responses submitted through Qmova AI Copilot are processed ephemerally and are strictly NOT used to train third-party foundation models.
                </li>
                <li>
                  <strong className="text-zinc-200">Special Personal Health Information:</strong> For healthcare and clinic workspaces, sensitive intake data (ID numbers, medical aid details, clinical symptoms) is protected with TLS 1.3 encryption in transit, AES-256 at rest, and logical tenant isolation.
                </li>
                <li>
                  <strong className="text-zinc-200">Retention &amp; Anonymization:</strong> Completed queue records are automatically anonymized after 30 days by default, and Customers can execute on-demand GDPR/POPIA right-to-be-forgotten deletion workflows anytime.
                </li>
              </ul>
            </section>

            <div className="pt-4 text-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-800 text-[11px] font-mono text-zinc-400 border border-zinc-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>OFFICIAL QMOVA LEGAL GOVERNANCE • VERSION 2.0 VERIFIED</span>
              </span>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-5 sm:p-6 border-t border-zinc-800 shrink-0 bg-zinc-950/95 space-y-3">
            <label className={`flex items-start gap-3 cursor-pointer p-3.5 rounded-xl border transition-all ${
              hasScrolledToBottom 
                ? 'border-zinc-700 hover:bg-zinc-800/60 bg-zinc-900/60' 
                : 'border-zinc-800 bg-zinc-900/20 cursor-not-allowed opacity-50'
            }`}>
              <div className="pt-0.5">
                <input 
                  type="checkbox" 
                  checked={accepted}
                  disabled={!hasScrolledToBottom}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 text-sky-500 focus:ring-sky-500 focus:ring-offset-zinc-900"
                />
              </div>
              <div className="text-xs text-zinc-300">
                <span className="font-semibold text-white">
                  I agree on behalf of my organization
                </span>{' '}
                to the updated Qmova Terms of Service, Privacy Policy, AI Copilot Governance, and Payment Terms.
              </div>
            </label>

            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-xs text-zinc-400">
                {!hasScrolledToBottom ? (
                  <span className="text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Please scroll to the bottom to enable confirmation
                  </span>
                ) : (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ready to confirm
                  </span>
                )}
              </span>

              <button
                onClick={handleAccept}
                disabled={!accepted || !hasScrolledToBottom || isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg shadow-sky-600/20"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Confirm &amp; Continue</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

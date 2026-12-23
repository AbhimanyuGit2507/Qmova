import React, { useState, useRef } from 'react';
import { Shield, FileText, CheckCircle2, X, ExternalLink, AlertTriangle, Lock } from 'lucide-react';
import Link from 'next/link';

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: () => void;
  type: 'terms' | 'privacy';
}

export default function TermsModal({ isOpen, onClose, onAccept, type }: TermsModalProps) {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Scrolling starts over when the dialog opens or switches document.
  const openKey = isOpen ? type : null;
  const [seenKey, setSeenKey] = useState<string | null>(openKey);
  if (openKey !== seenKey) {
    setSeenKey(openKey);
    if (openKey) setHasScrolledToBottom(false);
  }

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    
    // Check if user has scrolled near the bottom (within 30px)
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    if (isAtBottom && !hasScrolledToBottom) {
      setHasScrolledToBottom(true);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[120] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-zinc-900 border border-zinc-700/80 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
              {type === 'terms' ? <FileText className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                {type === 'terms' ? 'Qmova Terms of Service' : 'Qmova Privacy & Data Protection Policy'}
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                  Version 2.0 (Active)
                </span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {type === 'terms' 
                  ? 'Commercial B2B SaaS Agreement, Service Levels & Operational Disclaimers' 
                  : 'POPIA & GDPR Compliant Responsible Party vs. Operator Data Governance'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Scrollable Legal Body */}
        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className="p-5 sm:p-8 overflow-y-auto flex-1 text-sm text-zinc-300 leading-relaxed space-y-7 font-sans divide-y divide-zinc-800/80"
          style={{ scrollBehavior: 'smooth' }}
        >
          {/* Executive Callout */}
          <div className="p-4 bg-sky-950/30 border border-sky-500/20 rounded-xl text-sky-200 text-xs sm:text-sm flex items-start gap-3">
            <Lock className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sky-300">Important Legal Notice & Binding Agreement</p>
              <p className="mt-1 opacity-90">
                Please scroll through and read this agreement in full. By clicking &ldquo;I Accept &amp; Agree&rdquo;, you legally bind your business or organization to these terms.
              </p>
            </div>
          </div>

          {type === 'terms' ? (
            /* ==================== TERMS OF SERVICE CONTENT ==================== */
            <div className="space-y-6 pt-6">
              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">1.</span> Commercial B2B SaaS Platform License
                </h3>
                <p>
                  Qmova (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;our&rdquo;) provides multi-tenant visit management, dynamic queue orchestration, appointment booking, digital check-in, and operational workflow software. We grant you (&ldquo;Customer&rdquo; or &ldquo;Tenant&rdquo;) a non-exclusive, non-transferable, revocable, subscription-based commercial license to access and use the Platform for your internal business operations across authorized physical venues and services.
                </p>
                <p className="text-xs text-zinc-400">
                  You represent that you possess full corporate authority to bind your organization. Unauthorized commercial resale, white-labeling outside your plan entitlement, reverse engineering, or scraping of the Qmova platform is strictly prohibited.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">2.</span> Payment Gateway Facilitation &amp; Non-Merchant Status
                </h3>
                <p>
                  Qmova facilitates payments directly between End-Users (patrons, patients, clients) and Tenants using integrated third-party payment gateways, including <strong>Ozow Instant EFT</strong>, <strong>Stripe Connect</strong>, and supported Point-of-Sale / Pay-at-Counter workflows.
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-300">
                  <li><strong>Technology Conduit Only:</strong> Qmova acts strictly as a technical software conduit and is NOT the Merchant of Record, bank, or escrow agent. Principal funds flow directly to your linked settlement account.</li>
                  <li><strong>Non-Refundable Platform Fees:</strong> Automated platform application fees (commissions) deducted at the time of transaction are non-refundable.</li>
                  <li><strong>Refunds &amp; Disputes:</strong> The Customer maintains sole discretion, control, and legal liability for issuing refunds, handling chargebacks, or arbitrating disputes regarding service quality, cancellations, or patient claims. Qmova does not automatically refund missed appointments or cancelled tickets.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">3.</span> Qmova AI Copilot &amp; Autonomous Tools Governance
                </h3>
                <p>
                  Qmova incorporates AI Copilot intelligence (powered by dedicated enterprise inference models) to generate operational insights, analyze wait times, draft service catalogs, and propose configuration mutations.
                </p>
                <div className="p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 text-xs space-y-2">
                  <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400" /> Human Review Required for All Staged Changes
                  </p>
                  <p>
                    All AI-generated recommendations, pricing modifications, catalog additions, and journey flow transitions are presented as <strong>visual diff preview cards</strong> for human review. No live mutation takes effect without explicit confirmation by an authorized Workspace user.
                  </p>
                  <p className="text-zinc-400">
                    Qmova disclaims all liability for loss of revenue, operational downtime, or scheduling errors resulting from confirmed Copilot modifications. Copilot does not provide medical, diagnostic, legal, or licensed financial advice.
                  </p>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">4.</span> Queue Dynamics, Wait-Time Estimates &amp; Triage Safe Harbor
                </h3>
                <p>
                  All queue positions, projected wait times, and Smart TV announcements are calculated algorithmically based on statistical estimates. Real-world venue conditions, medical emergency triage, staff shortages, and unexpected customer walkaways remain unpredictable operational realities.
                </p>
                <p className="text-xs text-zinc-400">
                  Qmova expressly disclaims liability for patient triage delays, missed appointments, patron walkaway losses, or medical outcomes occurring at your facility. Healthcare and emergency providers remain solely responsible for clinical triage protocols.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">5.</span> Customer-Owned WhatsApp &amp; Anti-Spam Compliance
                </h3>
                <p>
                  Where you connect a WhatsApp instance (through the official WhatsApp Business Platform or by QR code), you connect your own corporate phone identity. You warrant that all messages, queue updates, and notifications sent via WhatsApp strictly comply with Meta&apos;s Business Messaging Policies, the Protection of Personal Information Act (POPIA), GDPR, and applicable anti-spam regulations.
                </p>
                <p className="text-xs text-zinc-400">
                  Qmova acts as a passive communications conduit. You are solely responsible for obtaining express patron opt-in before dispatching messages. We reserve the right to suspend any messaging integration that triggers abuse flags or violates third-party carrier terms.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">6.</span> Subscription Billing, 14-Day Trial &amp; Cancellation
                </h3>
                <p>
                  Paid subscription plans (Growth, Plus, Enterprise) are billed in advance on a recurring monthly or annual basis. 
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-300">
                  <li><strong>Free Trial:</strong> You may cancel anytime during your 14-day trial period without charge.</li>
                  <li><strong>No Prorated Refunds:</strong> Paid subscription fees are non-refundable once billed. Upon cancellation, your workspace remains active until the end of your prepaid period.</li>
                  <li><strong>Suspension for Non-Payment:</strong> Accounts with overdue invoices are subject to automated suspension after a 7-day grace period.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-sky-400">7.</span> Limitation of Liability &amp; Dispute Resolution
                </h3>
                <p>
                  TO THE MAXIMUM EXTENT PERMITTED BY LAW, QMOVA&apos;S TOTAL AGGREGATE LIABILITY FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THE SERVICES SHALL BE STRICTLY LIMITED TO THE LESSER OF: (A) THE TOTAL AMOUNT PAID BY CUSTOMER IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM, OR (B) $100 USD (OR ZAR 1,800).
                </p>
                <p className="text-xs text-zinc-400">
                  IN NO EVENT SHALL QMOVA BE LIABLE FOR INDIRECT, CONSEQUENTIAL, PUNITIVE, OR SPECIAL DAMAGES, OR FOR LOSS OF PROFITS, DATA, PATRONS, OR REPUTATION. All disputes are subject to final and binding arbitration under the rules of the Arbitration Foundation of Southern Africa (AFSA) with an explicit Class Action Waiver.
                </p>
              </section>
            </div>
          ) : (
            /* ==================== PRIVACY POLICY CONTENT ==================== */
            <div className="space-y-6 pt-6">
              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-emerald-400">1.</span> Roles: Responsible Party (Controller) vs. Operator (Processor)
                </h3>
                <p>
                  In accordance with the South African Protection of Personal Information Act (POPIA 4 of 2013) and the EU General Data Protection Regulation (GDPR):
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-300">
                  <li><strong>Customer as Responsible Party / Controller:</strong> You control your workspace, determine what booking questions to ask, define which fields are mandatory, and own the customer records collected.</li>
                  <li><strong>Qmova as Operator / Processor:</strong> Qmova processes personal information strictly on your documented instructions to facilitate queue management, appointment scheduling, and customer notifications. We never sell, monetize, or broker your patrons&apos; data.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-emerald-400">2.</span> Special Personal Information &amp; Clinic Health Data
                </h3>
                <p>
                  Qmova is designed to support medical clinics, healthcare practices, and professional service venues. Where you collect sensitive intake data (e.g., SA ID / Passport numbers, Medical Aid membership numbers, clinical symptoms, doctor referral scripts):
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-300">
                  <li>All personal information is encrypted in transit using TLS 1.3 and at rest using AES-256 encryption.</li>
                  <li>Data is isolated by multi-tenant schema segregation and accessible only by authorized authenticated workspace staff.</li>
                  <li>You warrant that you have obtained the requisite consent under Section 26&ndash;33 of POPIA before capturing special personal health information.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-emerald-400">3.</span> Qmova AI Copilot Privacy &amp; Zero Model Training Guarantee
                </h3>
                <p>
                  When you use Qmova AI Copilot:
                </p>
                <div className="p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 text-xs space-y-1.5">
                  <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-400" /> Zero Public AI Model Training
                  </p>
                  <p>
                    Your workspace queries, configuration drafts, and patron intake metrics are processed ephemerally through dedicated enterprise endpoints. <strong>We do not use your proprietary business data or customer PII to train public or third-party AI models.</strong>
                  </p>
                  <p className="text-zinc-400">
                    All telemetry and token tracking metrics stored in the Super Admin dashboard are anonymized and retained solely for audit logging, quota tracking, and system security.
                  </p>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-emerald-400">4.</span> Data Retention, Anonymization &amp; Right to Deletion
                </h3>
                <p>
                  Visit and ticket records are retained according to your configured Workspace Data Retention policy. By default, completed queue records are automatically anonymized after 30 days to protect patron privacy while preserving aggregate throughput metrics.
                </p>
                <p className="text-xs text-zinc-400">
                  You may trigger on-demand data exports (JSON/CSV) or permanent customer data deletion through your workspace settings or our REST API at any time in compliance with patron right-to-be-forgotten requests.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="text-emerald-400">5.</span> Subprocessors &amp; Cross-Border Transfers
                </h3>
                <p>
                  We utilize enterprise cloud infrastructure providers (including European and South African AWS/PostgreSQL data centers, Cloudflare edge security, and Redis cache clusters) bound by strict Data Processing Addenda (DPAs) to guarantee equivalent data protection standards regardless of geographic processing location.
                </p>
              </section>
            </div>
          )}

          {/* End of Document Stamp */}
          <div className="pt-8 pb-4 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-800/80 border border-zinc-700 text-xs text-zinc-400 font-mono">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>OFFICIAL QMOVA LEGAL GOVERNANCE • ALL CLAUSES ACTIVE</span>
            </div>
          </div>
        </div>
        
        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-6 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-zinc-950/95 shrink-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            {!hasScrolledToBottom ? (
              <span className="flex items-center gap-1.5 text-amber-400 font-medium">
                <AlertTriangle className="w-4 h-4" /> Please scroll to the bottom to unlock acceptance
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4" /> Document fully reviewed
              </span>
            )}
            <span className="hidden sm:inline text-zinc-600">|</span>
            <Link 
              href={type === 'terms' ? '/docs/legal/terms-of-service' : '/docs/legal/privacy-policy'} 
              target="_blank" 
              className="text-sky-400 hover:underline flex items-center gap-1"
            >
              Full Policy Docs <ExternalLink className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button 
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-zinc-700 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button 
              disabled={!hasScrolledToBottom}
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-500 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-sky-600/20"
            >
              <span>I Accept &amp; Agree</span>
              <CheckCircle2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

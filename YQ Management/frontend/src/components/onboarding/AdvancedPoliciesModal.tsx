import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Check, FileText, Scale, Shield } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

export function AdvancedPoliciesModal({
  onAccepted,
  userId,
}: {
  onAccepted: () => void;
  userId?: string;
}) {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (scrollRef.current) {
      if (scrollRef.current.scrollHeight <= scrollRef.current.clientHeight) {
        setHasScrolledToBottom(true);
      }
    }
  }, []);

  const handleScroll = () => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      if (scrollTop + clientHeight >= scrollHeight - 20) {
        setHasScrolledToBottom(true);
      }
    }
  };

  const handleAccept = async () => {
    if (!isChecked) return;
    setIsSubmitting(true);
    try {
      await fetchApi('/policies/accept', {
        method: 'POST',
        body: JSON.stringify({ type: 'TERMS_OF_SERVICE', version: '1.0' }),
      });
      await fetchApi('/policies/accept', {
        method: 'POST',
        body: JSON.stringify({ type: 'PRIVACY_POLICY', version: '1.0' }),
      });
      if (userId) {
        localStorage.setItem(`qmova_policies_accepted_${userId}`, 'true');
      }
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
      toast.success('Policies accepted');
      onAccepted();
      queryClient.invalidateQueries({ queryKey: ['policies', 'accepted'] });
    } catch {
      toast.error('Failed to accept policies. Please check your connection.');
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={() => {}} size="lg" flush>
      <DialogHeader>
        <div className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Scale className="size-5" />
          </div>
          <div>
            <DialogTitle id="policies-dialog-title">Legal &amp; Privacy Agreements</DialogTitle>
            <DialogDescription className="mt-0.5">
              Review the brief summaries below or open the full policies before continuing.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 space-y-6 overflow-y-auto p-6 text-sm leading-relaxed text-on-surface-variant"
        style={{ scrollBehavior: 'smooth' }}
      >
        <section>
          <h4 className="mb-3 flex items-center justify-between text-base font-semibold text-on-surface">
            <span className="flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              Terms of Service (Summary)
            </span>
            <Link
              href="/docs/legal/terms-of-service"
              target="_blank"
              className="text-xs font-medium text-primary hover:underline"
            >
              Read Full Document →
            </Link>
          </h4>
          <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4 text-xs leading-relaxed">
            <p>
              <strong className="text-on-surface">1. Acceptance of Terms:</strong> By accessing and
              using Qmova, you agree to be bound by these Terms of Service and all applicable laws
              and regulations.
            </p>
            <p>
              <strong className="text-on-surface">2. Use License:</strong> Permission is granted to
              temporarily use the materials and services on Qmova for personal, non-commercial
              transitory viewing only.
            </p>
            <p>
              <strong className="text-on-surface">3. Disclaimer:</strong> The materials on Qmova are
              provided on an &apos;as is&apos; basis. We make no warranties, expressed or implied,
              and hereby disclaim and negate all other warranties including, without limitation,
              implied warranties or conditions of merchantability.
            </p>
            <p>
              <strong className="text-on-surface">4. Limitations:</strong> In no event shall Qmova
              or its suppliers be liable for any damages (including, without limitation, damages for
              loss of data or profit, or due to business interruption) arising out of the use or
              inability to use the materials on Qmova.
            </p>
            <p>
              <strong className="text-on-surface">5. Governing Law:</strong> These terms and
              conditions are governed by and construed in accordance with the laws of the applicable
              jurisdiction.
            </p>
          </div>
        </section>

        <section>
          <h4 className="mb-3 flex items-center justify-between text-base font-semibold text-on-surface">
            <span className="flex items-center gap-2">
              <Shield className="size-4 text-success" />
              Privacy Policy (Summary)
            </span>
            <Link
              href="/docs/legal/privacy-policy"
              target="_blank"
              className="text-xs font-medium text-primary hover:underline"
            >
              Read Full Document →
            </Link>
          </h4>
          <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4 text-xs leading-relaxed">
            <p>
              <strong className="text-on-surface">1. Information Collection:</strong> We collect
              information from you when you register on our site, place an order, subscribe to our
              newsletter, respond to a survey, or fill out a form.
            </p>
            <p>
              <strong className="text-on-surface">2. Information Usage:</strong> Any of the
              information we collect from you may be used to personalize your experience, improve our
              website, improve customer service, process transactions, or send periodic emails.
            </p>
            <p>
              <strong className="text-on-surface">3. Information Protection:</strong> We implement
              a variety of security measures to maintain the safety of your personal information when
              you enter, submit, or access your personal information.
            </p>
            <p>
              <strong className="text-on-surface">4. Cookie Usage:</strong> Cookies are small files
              that a site or its service provider transfers to your device through your Web browser
              that enable systems to recognize your browser and remember preferences.
            </p>
            <p>
              <strong className="text-on-surface">5. Information Disclosure:</strong> We do not
              sell, trade, or otherwise transfer to outside parties your personally identifiable
              information without trusted processor agreements.
            </p>
          </div>
        </section>
      </div>

      <DialogFooter className="flex-col items-stretch gap-3 sm:flex-col">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <label
            className={cn(
              'group flex flex-1 cursor-pointer items-start gap-3 sm:items-center',
              !hasScrolledToBottom && 'opacity-65',
            )}
          >
            <div
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border transition-colors sm:mt-0',
                !hasScrolledToBottom
                  ? 'cursor-not-allowed border-border bg-surface-container'
                  : isChecked
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-outline-variant bg-surface-container-lowest group-hover:border-primary',
              )}
            >
              {isChecked && <Check className="size-3.5" strokeWidth={2.5} />}
            </div>
            <input
              type="checkbox"
              className="sr-only"
              disabled={!hasScrolledToBottom || isSubmitting}
              checked={isChecked}
              onChange={(e) => setIsChecked(e.target.checked)}
            />
            <span className="text-xs font-medium text-on-surface">
              I have read the full{' '}
              <Link
                href="/docs/legal/terms-of-service"
                target="_blank"
                className="text-primary hover:underline"
              >
                Terms and Conditions
              </Link>
              ,{' '}
              <Link
                href="/docs/legal/privacy-policy"
                target="_blank"
                className="text-primary hover:underline"
              >
                Privacy Policy
              </Link>
              , and other legal notices.
            </span>
          </label>

          <Button
            type="button"
            onClick={handleAccept}
            disabled={!isChecked || isSubmitting}
            loading={isSubmitting}
            className="w-full shrink-0 sm:w-auto"
          >
            Accept &amp; Continue
            <ArrowRight className="size-4" />
          </Button>
        </div>

        {!hasScrolledToBottom && (
          <p className="text-center text-xs font-medium text-warning sm:text-left">
            * Scroll to the bottom of the policies to enable the checkbox.
          </p>
        )}
      </DialogFooter>
    </Dialog>
  );
}

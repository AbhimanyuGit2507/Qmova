import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';

export function AdvancedPoliciesModal({ onAccepted, userId }: { onAccepted: () => void; userId?: string }) {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  // Check if content doesn't overflow on mount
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
      await fetchApi('/policies/accept', { method: 'POST', body: JSON.stringify({ type: 'TERMS_OF_SERVICE', version: '1.0' }) });
      await fetchApi('/policies/accept', { method: 'POST', body: JSON.stringify({ type: 'PRIVACY_POLICY', version: '1.0' }) });
      if (userId) {
        localStorage.setItem(`qmova_policies_accepted_${userId}`, 'true');
      }
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
      toast.success('Policies accepted');
      onAccepted();
      queryClient.invalidateQueries({ queryKey: ['policies', 'accepted'] });
    } catch (e) {
      toast.error('Failed to accept policies. Please check your connection.');
      setIsSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="policies-dialog-title" className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in duration-300">
      <div className="bg-surface dark:bg-dark-card border border-border dark:border-dark-border rounded-3xl shadow-2xl max-w-3xl w-full flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-border dark:border-dark-border bg-surface-container-lowest dark:bg-black/20 shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-[24px]">gavel</span>
            </div>
            <div>
              <h2 id="policies-dialog-title" className="text-xl font-headline-sm font-bold tracking-tight text-on-surface dark:text-white">Legal & Privacy Agreements</h2>
              <p className="text-sm font-body-sm text-on-surface-variant dark:text-outline mt-1">
                Below are brief summaries. Please read the full policies via the provided links before proceeding.
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className="p-6 sm:p-8 overflow-y-auto font-body-md text-on-surface-variant dark:text-outline leading-relaxed space-y-8 flex-1"
          style={{ scrollBehavior: 'smooth' }}
        >
          <section>
            <h3 className="text-lg font-bold text-on-surface dark:text-white mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">description</span>
                Terms of Service (Summary)
              </div>
              <Link href="/docs/legal/terms-of-service" target="_blank" className="text-sm text-primary hover:underline font-medium">Read Full Document &rarr;</Link>
            </h3>
            <div className="space-y-4 text-sm bg-surface-container-lowest dark:bg-black/10 p-5 rounded-2xl border border-border dark:border-dark-border">
              <p><strong>1. Acceptance of Terms:</strong> By accessing and using Qmova, you agree to be bound by these Terms of Service and all applicable laws and regulations.</p>
              <p><strong>2. Use License:</strong> Permission is granted to temporarily use the materials and services on Qmova for personal, non-commercial transitory viewing only.</p>
              <p><strong>3. Disclaimer:</strong> The materials on Qmova are provided on an &apos;as is&apos; basis. We make no warranties, expressed or implied, and hereby disclaim and negate all other warranties including, without limitation, implied warranties or conditions of merchantability.</p>
              <p><strong>4. Limitations:</strong> In no event shall Qmova or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on Qmova.</p>
              <p><strong>5. Governing Law:</strong> These terms and conditions are governed by and construed in accordance with the laws of the applicable jurisdiction.</p>
            </div>
          </section>
          
          <section>
            <h3 className="text-lg font-bold text-on-surface dark:text-white mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-500 text-[20px]">shield</span>
                Privacy Policy (Summary)
              </div>
              <Link href="/docs/legal/privacy-policy" target="_blank" className="text-sm text-primary hover:underline font-medium">Read Full Document &rarr;</Link>
            </h3>
            <div className="space-y-4 text-sm bg-surface-container-lowest dark:bg-black/10 p-5 rounded-2xl border border-border dark:border-dark-border">
              <p><strong>1. Information Collection:</strong> We collect information from you when you register on our site, place an order, subscribe to our newsletter, respond to a survey, or fill out a form.</p>
              <p><strong>2. Information Usage:</strong> Any of the information we collect from you may be used to personalize your experience, improve our website, improve customer service, process transactions, or send periodic emails.</p>
              <p><strong>3. Information Protection:</strong> We implement a variety of security measures to maintain the safety of your personal information when you enter, submit, or access your personal information.</p>
              <p><strong>4. Cookie Usage:</strong> Yes (Cookies are small files that a site or its service provider transfers to your computers hard drive through your Web browser (if you allow) that enables the sites or service providers systems to recognize your browser and capture and remember certain information).</p>
              <p><strong>5. Information Disclosure:</strong> We do not sell, trade, or otherwise transfer to outside parties your personally identifiable information. This does not include trusted third parties who assist us in operating our website, conducting our business, or servicing you, so long as those parties agree to keep this information confidential.</p>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-border dark:border-dark-border bg-surface-container-lowest dark:bg-black/20 shrink-0">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            
            <div className="flex items-center gap-3 w-full sm:w-auto flex-1">
              <label className={`flex items-start sm:items-center justify-between w-full gap-4 cursor-pointer group ${!hasScrolledToBottom ? 'opacity-70' : ''}`}>
                <span className="text-sm font-medium text-on-surface dark:text-white">
                  I have read the full <Link href="/docs/legal/terms-of-service" target="_blank" className="text-primary hover:underline">Terms and Conditions</Link>, <Link href="/docs/legal/privacy-policy" target="_blank" className="text-primary hover:underline">Privacy Policy</Link>, and other legal notices.
                </span>
                <div className={`mt-0.5 sm:mt-0 w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center transition-colors ${!hasScrolledToBottom ? 'bg-surface-container-highest/30 border-border dark:border-dark-border cursor-not-allowed' : isChecked ? 'bg-primary border-primary text-white' : 'bg-surface dark:bg-dark-canvas border-outline group-hover:border-primary'}`}>
                  {isChecked && <span className="material-symbols-outlined text-[16px] font-bold">check</span>}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  disabled={!hasScrolledToBottom || isSubmitting}
                  checked={isChecked}
                  onChange={(e) => setIsChecked(e.target.checked)}
                />
              </label>
            </div>

            <button 
              onClick={handleAccept}
              disabled={!isChecked || isSubmitting}
              className="w-full sm:w-auto px-8 h-[48px] bg-primary hover:bg-primary-container text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <>
                  Accept & Continue
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </>
              )}
            </button>

          </div>
          {!hasScrolledToBottom && (
            <p className="text-xs text-alert text-center sm:text-left mt-3 font-medium">
              * Please scroll to the bottom of the policies to enable the checkbox.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
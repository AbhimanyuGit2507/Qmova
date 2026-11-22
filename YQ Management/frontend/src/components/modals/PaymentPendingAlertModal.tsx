import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CreditCard, X, ShieldAlert } from 'lucide-react';

export interface PendingPaymentAlertData {
  visit: Record<string, unknown>;
  actionType: 'COMPLETE_VISIT' | 'ADVANCE_STAGE';
  amount: number; // In major units (e.g. 350.00)
  currency: string;
  customerName: string;
  ticketNumber: string;
  serviceName: string;
  reason: string;
  stepName?: string;
  isToken?: boolean;
  pendingPaymentId?: string;
  onRecordPayment: () => void;
  onProceedUnpaid: () => Promise<void> | void;
}

interface PaymentPendingAlertModalProps {
  data: PendingPaymentAlertData | null;
  isOpen: boolean;
  onClose: () => void;
}

export const PaymentPendingAlertModal: React.FC<PaymentPendingAlertModalProps> = ({
  data,
  isOpen,
  onClose,
}) => {
  const [isOverriding, setIsOverriding] = React.useState(false);

  if (!isOpen || !data) return null;

  const isComplete = data.actionType === 'COMPLETE_VISIT';
  const formattedAmount = `${data.currency} ${Number(data.amount || 0).toFixed(2)}`;

  const handleOverride = async () => {
    setIsOverriding(true);
    try {
      await data.onProceedUnpaid();
      onClose();
    } catch (err) {
      console.error('Failed to override unpaid payment:', err);
    } finally {
      setIsOverriding(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-card dark:bg-dark-card border-2 border-amber-500/80 dark:border-amber-500/60 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col"
        >
          {/* Header Warning Bar */}
          <div className="px-6 py-4 border-b border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/40 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-md shrink-0 animate-pulse">
                <AlertTriangle className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="font-bold text-base text-amber-950 dark:text-amber-200">
                  {isComplete ? 'Payment Pending: Complete Visit?' : 'Payment Pending: Advance Stage?'}
                </h3>
                <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                  Revenue gate protection: uncollected fee detected
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isOverriding}
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 space-y-4">
            {/* Main Prompt Alert */}
            <div className="p-4 rounded-xl bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/30 space-y-2">
              <p className="text-sm font-semibold text-on-surface dark:text-zinc-100 leading-snug">
                Are you sure you want to {isComplete ? 'complete this visit' : 'advance to the next stage'}?
              </p>
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                Payment of <span className="font-black font-mono text-base text-amber-600 dark:text-amber-400 underline decoration-2">{formattedAmount}</span> is currently pending for <span className="font-bold text-on-surface dark:text-white">{data.customerName}</span> ({data.ticketNumber}).
              </p>
            </div>

            {/* Breakdown Details */}
            <div className="rounded-xl bg-surface-container/40 dark:bg-zinc-900/40 border border-border/60 dark:border-dark-border/60 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-outline">Customer / Ticket:</span>
                <span className="font-bold text-on-surface dark:text-white font-mono">
                  {data.customerName} • {data.ticketNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-outline">Service Booked:</span>
                <span className="font-semibold text-on-surface dark:text-zinc-200">{data.serviceName}</span>
              </div>
              {data.stepName && (
                <div className="flex items-center justify-between">
                  <span className="text-outline">Current Stage:</span>
                  <span className="font-semibold text-primary dark:text-sky-400">{data.stepName}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-border/40">
                <span className="text-outline">Payment Status / Reason:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">{data.reason}</span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold pt-1">
                <span className="text-on-surface dark:text-white">Amount Owed:</span>
                <span className="font-mono text-base font-black text-rose-600 dark:text-rose-400">
                  {formattedAmount}
                </span>
              </div>
            </div>

            <p className="text-xs text-outline leading-relaxed">
              To prevent revenue leakage, please collect and record payment before concluding service. Authorized staff may override if this service is billed on account or waived.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-border dark:border-dark-border bg-surface-container/30 dark:bg-zinc-900/30 flex flex-col sm:flex-row items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isOverriding}
              className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-outline hover:text-on-surface dark:hover:text-white rounded-xl hover:bg-surface-container transition-colors cursor-pointer text-center"
            >
              Cancel / Keep in Service
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleOverride}
                disabled={isOverriding}
                className="px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 rounded-xl border border-amber-500/40 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                title="Staff override: mark visit completed/advance without collecting payment now"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                {isOverriding ? 'Processing...' : isComplete ? 'Complete Unpaid (Override)' : 'Advance Unpaid (Override)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  data.onRecordPayment();
                }}
                disabled={isOverriding}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Record Payment Now
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

import { getLocale, tr, trn } from '@/lib/i18n';
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, Loader2, AlertCircle } from 'lucide-react';
import { PaymentStep } from './PaymentStep';
import { OtpVerifyForm } from '../customer/OtpVerifyForm';
import { PortalStickyFooter } from '../customer/CustomerPortalShell';
import { formatMinorCurrency } from '../../lib/currency';
import { fetchApi } from '../../lib/api';
import type { ResolvedTheme } from '../ThemeProvider';
import type { ServiceBookingDetails } from './SlotAndDetailsStep';
import { maskContactForOtp, type BookingService } from './types';

/** Tax/currency/gateway figures shared by review and checkout. */
export interface BookingCheckoutSummary {
  currency: AnyFixMe;
  totalGuests: number;
  menuSubtotalCents: number;
  taxRate: number;
  isTaxInclusive: boolean;
  taxLabel: string;
  gross: { net: number; tax: number; total: number };
  dueNow: { net: number; tax: number; total: number };
  minOnlineThreshold: number;
  isOnlineBooking: boolean;
  isOnlineViable: boolean;
  allowsPayAtCounter: boolean;
}

export interface ConfirmStepProps {
  accompanyingGuests: number;
  checkoutSummary: BookingCheckoutSummary;
  createdVisits: AnyFixMe[];
  email: string;
  name: string;
  errorMsg: string;
  handleBack: () => void;
  handleConfirm: (forceCounterPay?: boolean) => void;
  isNavigatingToStatusRef: React.RefObject<boolean>;
  isRedirectingToGatewayRef: React.RefObject<boolean>;
  loading: boolean;
  otp: string;
  otpChannel: 'whatsapp' | 'email';
  otpCooldown: number;
  otpSent: boolean;
  phone: string;
  primaryColor: string;
  redirectToStatus: (visitsData: AnyFixMe[]) => void;
  resetIdempotencyKey: () => void;
  resolvedTheme: ResolvedTheme;
  selectedLocationObj: AnyFixMe;
  selectedServiceIds: string[];
  serviceDetails: Record<string, ServiceBookingDetails>;
  services: BookingService[];
  setCreatedVisits: React.Dispatch<React.SetStateAction<AnyFixMe[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string>>;
  setIsPayAtCounter: React.Dispatch<React.SetStateAction<boolean>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setOtp: React.Dispatch<React.SetStateAction<string>>;
  setOtpSent: React.Dispatch<React.SetStateAction<boolean>>;
  setStep: React.Dispatch<React.SetStateAction<number>>;
  step: number;
  submitJoin: (otpCode?: string, counterPay?: boolean) => Promise<void>;
  tenant: AnyFixMe;
  triggerJoinSequence: (forceCounterPay?: boolean) => Promise<void>;
  idempotencyKey: string;
}

/**
 * Booking screen 4: review, then (only when needed) online payment or the
 * OTP sheet, as sub-states of one Confirm screen.
 */
export function ConfirmStep({
  accompanyingGuests,
  checkoutSummary,
  createdVisits,
  email,
  name,
  errorMsg,
  handleBack,
  handleConfirm,
  isNavigatingToStatusRef,
  isRedirectingToGatewayRef,
  loading,
  otp,
  otpChannel,
  otpCooldown,
  otpSent,
  phone,
  primaryColor,
  redirectToStatus,
  resetIdempotencyKey,
  resolvedTheme,
  selectedLocationObj,
  selectedServiceIds,
  serviceDetails,
  services,
  setCreatedVisits,
  setErrorMsg,
  setIsPayAtCounter,
  setLoading,
  setOtp,
  setOtpSent,
  setStep,
  step,
  submitJoin,
  tenant,
  triggerJoinSequence,
  idempotencyKey,
}: ConfirmStepProps) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {/* STEP 4: Confirmation & Review */}
      {step === 4 && (
        <motion.div
          key="step4"
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="space-y-5 flex-1 w-full max-w-lg mx-auto"
        >
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              {tr('Review your booking')}
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant">
              {tr('Double-check your details before confirming your spot.')}
            </p>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-border/70">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{tr('Name')}</p>
                <p className="font-bold text-base text-on-surface mt-0.5">{name}</p>
              </div>
              {phone && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{tr('Phone / WhatsApp')}</p>
                  <p className="font-bold text-base font-mono text-on-surface mt-0.5">{phone}</p>
                </div>
              )}
              {email && (
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{tr('Email')}</p>
                  <p className="font-semibold text-sm text-on-surface mt-0.5 truncate">{email}</p>
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-2.5">
                {tr('Selected Services')}
              </p>
              <div className="space-y-2.5">
                {selectedServiceIds.map((sid) => {
                  const s = services.find((x) => x.id === sid);
                  const details = serviceDetails[sid];
                  const sCurrency = (s as AnyFixMe)?.priceCurrency || (s as AnyFixMe)?.currency || checkoutSummary.currency;
                  const baseCents = Number((s as AnyFixMe)?.basePrice || 0);

                  return (
                    <div key={sid} className="bg-surface-container-low rounded-xl p-3 border border-border">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-on-surface truncate">{s?.name}</p>
                        <span className="shrink-0 font-mono font-bold text-sm text-on-surface tabular-nums">
                          {baseCents > 0 ? formatMinorCurrency(baseCents, sCurrency) : tr('Free')}
                        </span>
                      </div>
                      {details?.joinMode === 'appointment' && details.selectedSlot ? (
                        <p
                          className="text-xs sm:text-sm font-semibold mt-1"
                          style={{ color: 'var(--brand-ink)' }}
                        >
                          {tr('Appointment: {value}', { value: new Date(details.selectedSlot).toLocaleString(getLocale(), {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                            timeZone: selectedLocationObj?.timezone || undefined,
                          }) })}
                        </p>
                      ) : (
                        <p className="text-xs sm:text-sm font-semibold text-warning mt-1">
                          {tr('Join Walk-In Now')}
                        </p>
                      )}
                      {details?.selectedItems && details.selectedItems.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-border/60 space-y-1">
                          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                            {tr('Add-ons & Items')}
                          </p>
                          {details.selectedItems.map((item: AnyFixMe) => (
                            <div
                              key={item.id || item.itemId || item.name}
                              className="flex items-center justify-between text-xs text-on-surface-variant"
                            >
                              <span className="truncate pr-2">
                                <span className="font-semibold text-on-surface">{item.qty}x</span> {item.name}
                              </span>
                              <span className="font-mono font-semibold text-on-surface shrink-0 tabular-nums">
                                {formatMinorCurrency(
                                  item.lineTotal || (item.unitPrice || 0) * (item.qty || 1),
                                  sCurrency,
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {checkoutSummary.gross.total > 0 && (
              <div className="bg-surface-container-low rounded-xl p-4 border border-border space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border/70">
                  <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                    {tr('Payment Summary')}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-success-soft text-success">
                    {checkoutSummary.isOnlineViable ? tr('Pay Online (Card / EFT)') : tr('Pay at Counter')}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-on-surface-variant">
                    <span>{checkoutSummary.isTaxInclusive ? tr('Subtotal without tax') : tr('Subtotal')}</span>
                    <span className="font-medium text-on-surface font-mono tabular-nums">
                      {formatMinorCurrency(checkoutSummary.gross.net, checkoutSummary.currency)}
                    </span>
                  </div>

                  {checkoutSummary.menuSubtotalCents > 0 && (
                    <div className="flex justify-between text-on-surface-variant">
                      <span>{tr('Items Subtotal')}</span>
                      <span className="font-medium text-on-surface font-mono tabular-nums">
                        {formatMinorCurrency(checkoutSummary.menuSubtotalCents, checkoutSummary.currency)}
                      </span>
                    </div>
                  )}

                  {accompanyingGuests > 0 && (
                    <div className="flex justify-between text-on-surface-variant text-[11px]">
                      <span>{tr('Party Size')}</span>
                      <span>
                        {trn('1 person', '{count} people', accompanyingGuests + 1)}
                      </span>
                    </div>
                  )}

                  {checkoutSummary.taxRate > 0 && (
                    <div className="flex justify-between text-on-surface-variant">
                      <span>{checkoutSummary.taxLabel}</span>
                      <span className="font-medium text-on-surface font-mono tabular-nums">
                        {formatMinorCurrency(checkoutSummary.gross.tax, checkoutSummary.currency)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-border flex justify-between items-baseline">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-on-surface">
                      {tr('Total Amount')}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {checkoutSummary.isTaxInclusive ? tr('Taxes included') : tr('Total Amount Due')}
                    </p>
                  </div>
                  <p className="text-2xl font-black text-on-surface font-mono tabular-nums">
                    {formatMinorCurrency(checkoutSummary.gross.total, checkoutSummary.currency)}
                  </p>
                </div>

                {checkoutSummary.isOnlineBooking && !checkoutSummary.isOnlineViable && (
                  <p className="text-xs text-warning bg-warning-soft p-2.5 rounded-xl border border-warning/25">
                    {tr('Amount is below the online card minimum ({amount}). You can confirm now and pay at the counter upon arrival.', { amount: formatMinorCurrency(checkoutSummary.minOnlineThreshold, checkoutSummary.currency) })}
                  </p>
                )}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 bg-danger-soft border border-danger/25 rounded-xl text-danger text-xs font-medium flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <PortalStickyFooter>
            <div className="flex w-full gap-3">
              <button
                type="button"
                onClick={handleBack}
                disabled={loading}
                className="min-h-12 px-5 rounded-xl font-bold text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors disabled:opacity-50 cursor-pointer"
              >
                {tr('Back')}
              </button>

              {checkoutSummary.isOnlineViable && checkoutSummary.dueNow.total > 0 ? (
                <div className="flex-1 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setIsPayAtCounter(false);
                      handleConfirm(false);
                    }}
                    className="w-full min-h-12 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                        <span>{tr('Processing...')}</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {tr('Pay Online • {amount}', { amount: formatMinorCurrency(checkoutSummary.dueNow.total, checkoutSummary.currency) })}
                        </span>
                      </>
                    )}
                  </button>
                  {checkoutSummary.allowsPayAtCounter && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setIsPayAtCounter(true);
                        resetIdempotencyKey();
                        handleConfirm(true);
                      }}
                      className="w-full min-h-11 rounded-xl font-semibold text-xs sm:text-sm text-on-surface-variant hover:text-on-surface bg-card hover:bg-surface-container transition-colors flex items-center justify-center gap-1.5 border border-dashed border-border disabled:opacity-50 cursor-pointer"
                    >
                      {tr('Pay at Counter Instead')}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setIsPayAtCounter(true);
                    resetIdempotencyKey();
                    handleConfirm(true);
                  }}
                  className="flex-1 min-h-12 rounded-xl font-bold shadow-xs transition-opacity hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                      <span>{tr('Confirming...')}</span>
                    </>
                  ) : (
                    tr('Confirm Booking')
                  )}
                </button>
              )}
            </div>
          </PortalStickyFooter>
        </motion.div>
      )}

      {/* STEP 4.5: Payment */}
      {step === 4.5 && (
        <motion.div
          key="step4_5"
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex-1 w-full space-y-6"
        >
          <PaymentStep
            tenantId={tenant?.id}
            primaryColor={primaryColor}
            amount={checkoutSummary.dueNow.total}
            currency={checkoutSummary.currency}
            stripeAccountId={tenant?.paymentAccount?.connectedAccountId}
            visitId={createdVisits.find((v) => v.currentState === 'PENDING_PAYMENT')?.id}
            visitAccessToken={
              createdVisits.find((v) => v.currentState === 'PENDING_PAYMENT')?.accessToken
            }
            isDark={resolvedTheme === 'dark'}
            customerName={name || undefined}
            customerPhone={phone || undefined}
            customerEmail={(() => {
              if (email && email.includes('@') && email.includes('.')) {
                return email.trim();
              }
              for (const sid of selectedServiceIds) {
                const responses = serviceDetails[sid]?.responses || {};
                for (const key of Object.keys(responses)) {
                  const val = responses[key];
                  if (typeof val === 'string' && val.includes('@') && val.includes('.')) {
                    return val.trim();
                  }
                }
              }
              return undefined;
            })()}
            onRedirectStart={() => {
              isRedirectingToGatewayRef.current = true;
            }}
            onSuccess={() => {
              isNavigatingToStatusRef.current = true;
              redirectToStatus(createdVisits);
            }}
            onBack={async () => {
              try {
                const pendingVisits = createdVisits.filter(
                  (v: AnyFixMe) => v.currentState === 'PENDING_PAYMENT',
                );
                const pendingIds = pendingVisits.map((v: AnyFixMe) => v.id);
                const pendingTokens = pendingVisits
                  .map((v: AnyFixMe) => v.accessToken)
                  .filter(Boolean);
                if (pendingIds.length > 0 && pendingTokens.length > 0) {
                  await fetchApi('/public-visit/abandon-pending-payment', {
                    method: 'POST',
                    body: JSON.stringify({
                      visitIds: pendingIds,
                      tokens: pendingTokens,
                      idempotencyKey,
                    }),
                  });
                }
              } catch (err) {
                console.warn('Failed to abandon provisional visit on back:', err);
              }
              resetIdempotencyKey();
              setCreatedVisits([]);
              setStep(4);
            }}
            onSkip={async () => {
              isNavigatingToStatusRef.current = true;
              let visitsForStatus = createdVisits;
              try {
                const pendingIds = createdVisits.map((v: AnyFixMe) => v.id).filter(Boolean);
                const pendingTokens = createdVisits
                  .map((v: AnyFixMe) => v.accessToken)
                  .filter(Boolean);
                if (pendingIds.length > 0 && pendingTokens.length > 0) {
                  const res = await fetchApi('/public-visit/confirm-counter-payment', {
                    method: 'POST',
                    body: JSON.stringify({
                      visitIds: pendingIds,
                      tokens: pendingTokens,
                      idempotencyKey,
                    }),
                  });
                  if (res?.visits && Array.isArray(res.visits) && res.visits.length > 0) {
                    visitsForStatus = res.visits;
                  }
                }
              } catch (err) {
                console.warn('Failed to confirm counter payment on skip', err);
              }
              setCreatedVisits(visitsForStatus);
              redirectToStatus(visitsForStatus);
            }}
          />
        </motion.div>
      )}

      {/* STEP 5: OTP / Processing */}
      {step === 5 && (
        loading && !otpSent ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-3">
            <div
              className="size-11 border-4 border-border border-t-current rounded-full motion-safe:animate-spin"
              style={{ color: 'var(--brand-ink)' }}
            />
            <p className="text-on-surface-variant font-medium text-sm">
              {tr('Confirming...')}
            </p>
          </div>
        ) : otpSent ? (
          <OtpVerifyForm
            otp={otp}
            setOtp={setOtp}
            channel={otpChannel}
            maskedTarget={maskContactForOtp(
              otpChannel === 'email' ? email : phone,
              otpChannel,
            )}
            loading={loading}
            cooldownSeconds={otpCooldown}
            errorMsg={errorMsg}
            title={otpChannel === 'email' ? tr('Check your email') : tr('Check your WhatsApp')}
            submitLabel={tr('Verify & Complete Booking')}
            active={step === 5 && otpSent}
            onSubmit={(e) => {
              e.preventDefault();
              if (otp.length === 6 && !loading) submitJoin(otp);
            }}
            onResend={() => {
              setOtp('');
              setOtpSent(false);
              triggerJoinSequence();
            }}
            onBack={() => {
              setStep(4);
              setErrorMsg('');
              setLoading(false);
              setOtpSent(false);
              setOtp('');
            }}
          />
        ) : (
          <div className="w-full max-w-md mx-auto space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs text-center">
            <h1 className="text-xl font-bold text-on-surface">{tr('Unable to complete request')}</h1>
            {errorMsg && (
              <div
                role="alert"
                className="bg-danger-soft p-3.5 rounded-xl border border-danger/25 text-xs font-medium text-danger"
              >
                {errorMsg}
              </div>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setErrorMsg('');
                void triggerJoinSequence();
              }}
              className="w-full min-h-11 rounded-xl font-semibold text-sm bg-primary text-primary-foreground transition-colors disabled:opacity-50 cursor-pointer"
            >
              {tr('Try again')}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep(4);
                setErrorMsg('');
                setLoading(false);
                setOtpSent(false);
              }}
              className="w-full min-h-11 rounded-xl font-semibold text-sm bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors cursor-pointer"
            >
              {tr('Back to Review')}
            </button>
          </div>
        )
      )}
    </AnimatePresence>
  );
}

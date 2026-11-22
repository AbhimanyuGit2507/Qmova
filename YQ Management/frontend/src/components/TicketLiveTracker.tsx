import React, { useState } from 'react';
import { Bell, BellCheck, Share, Sun, Volume2, Star, CheckCircle, Smartphone } from 'lucide-react';
import { useTicketTracker } from '../hooks/useTicketTracker';
import { toast } from 'sonner';

export interface TicketLiveTrackerProps {
  ticketId: string;
  tenantId: string;
  displayId: string;
  serviceName: string;
  currentStageName: string;
  estimatedMinutes?: number;
  customerPhone?: string;
  isCompleted?: boolean;
  onReviewSubmit?: (rating: number, comment?: string) => Promise<void>;
}

export function TicketLiveTracker({
  ticketId,
  tenantId,
  displayId,
  serviceName,
  currentStageName,
  estimatedMinutes,
  customerPhone,
  isCompleted,
  onReviewSubmit,
}: TicketLiveTrackerProps) {
  const {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    isIOSNonStandalone,
    isWakeLockActive,
    subscribeToPush,
    playChime,
  } = useTicketTracker({
    ticketId,
    tenantId,
    customerPhone,
    initialStageName: currentStageName,
    isCompleted,
  });

  const [rating, setRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const handlePushClick = async () => {
    const success = await subscribeToPush();
    if (success) {
      toast.success('Lock-screen notifications enabled! We will alert you when called.');
      playChime();
    } else {
      toast.error('Notification permission was not granted or is blocked in your browser.');
    }
  };

  const handleReview = async () => {
    if (onReviewSubmit) {
      setIsSubmittingReview(true);
      try {
        await onReviewSubmit(rating, reviewComment);
        setReviewSubmitted(true);
        toast.success('Thank you for your feedback!');
      } catch {
        toast.error('Failed to submit review');
      } finally {
        setIsSubmittingReview(false);
      }
    } else {
      setReviewSubmitted(true);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-4">
      {/* 1. Main Ticket Tracking Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-xl relative overflow-hidden text-white">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div>
            <span className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">{serviceName}</span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white mt-0.5">{displayId}</h1>
          </div>
          {isWakeLockActive && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-400 font-medium bg-amber-400/10 px-2.5 py-1 rounded-full border border-amber-400/20">
              <Sun className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '6s' }} />
              <span>Screen Awake</span>
            </div>
          )}
        </div>

        {/* Current Stage */}
        <div className="py-4">
          <span className="text-xs text-zinc-400">Current Queue Stage</span>
          <div className="text-lg font-bold text-sky-400 mt-0.5 flex items-center gap-2">
            <span>{currentStageName}</span>
          </div>

          {estimatedMinutes !== undefined && !isCompleted && (
            <div className="mt-2 text-xs text-zinc-400">
              Estimated wait: <strong className="text-white">{estimatedMinutes} mins</strong>
            </div>
          )}
        </div>

        {/* Action Controls */}
        {!isCompleted && (
          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-3">
            {isPushSupported && !isPushSubscribed ? (
              <button
                onClick={handlePushClick}
                disabled={isPushLoading}
                className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-sky-600/20 disabled:opacity-50"
              >
                <Bell className="w-4 h-4" />
                <span>{isPushLoading ? 'Connecting...' : "Alert Me When It's My Turn"}</span>
              </button>
            ) : isPushSubscribed ? (
              <div className="w-full py-2 px-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2">
                <BellCheck className="w-4 h-4 text-emerald-400" />
                <span>Lock-Screen Alerts Active ($0.00 Push)</span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* 2. iOS Non-Standalone Helper Banner */}
      {isIOSNonStandalone && !isCompleted && (
        <div className="p-3.5 bg-zinc-900/90 border border-zinc-800 rounded-xl text-xs text-zinc-300 space-y-1.5 flex items-start gap-3">
          <Smartphone className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white">Want lock-screen alerts on iPhone?</span>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Tap <Share className="w-3.5 h-3.5 inline mx-0.5 text-sky-400" /> <strong>Share</strong> in Safari, then tap <strong>&ldquo;Add to Home Screen&rdquo;</strong> to enable instant turn notifications.
            </p>
          </div>
        </div>
      )}

      {/* 3. Instant Post-Visit Review Card (PWA $0.00 Layer) */}
      {isCompleted && !reviewSubmitted && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 text-white space-y-3 animate-in fade-in zoom-in duration-200">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
            <CheckCircle className="w-4 h-4" />
            <span>Visit Completed!</span>
          </div>
          <p className="text-xs text-zinc-300">How was your service experience today?</p>
          
          <div className="flex items-center gap-2 pt-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="p-1 text-zinc-600 hover:text-amber-400 transition-colors"
              >
                <Star className={`w-6 h-6 ${star <= rating ? 'text-amber-400 fill-amber-400' : ''}`} />
              </button>
            ))}
          </div>

          <textarea
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Add comments or feedback (optional)..."
            rows={2}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-sky-500 placeholder-zinc-500"
          />

          <button
            onClick={handleReview}
            disabled={isSubmittingReview}
            className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl text-xs transition-colors disabled:opacity-50"
          >
            {isSubmittingReview ? 'Submitting...' : 'Submit Review'}
          </button>
        </div>
      )}

      {isCompleted && reviewSubmitted && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-xs text-emerald-400 font-medium">
          Thank you for your feedback! Have a wonderful day.
        </div>
      )}
    </div>
  );
}


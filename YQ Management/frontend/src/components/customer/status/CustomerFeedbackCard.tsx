import React from 'react';
import { ExternalLink, Loader2, Send, Star } from 'lucide-react';
import type { FeedbackQuestion } from './status-types';

interface CustomerFeedbackCardProps {
  tenantName?: string | null;
  enableSmartReviews?: boolean;
  googleReviewUrl?: string | null;
  feedbackQuestions?: FeedbackQuestion[];
  savedRating?: number | null;
  savedFeedbackText?: string | null;
  rating: number;
  hoverRating: number;
  ratingSubmittedLocally: boolean;
  feedbackText: string;
  feedbackAnswers: Record<string, string>;
  isSubmittingRating: boolean;
  onSetRating: (star: number) => void;
  onSetHoverRating: (star: number) => void;
  onSetFeedbackText: (text: string) => void;
  onSetFeedbackAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSubmitRating: () => void;
}

export function CustomerFeedbackCard({
  tenantName,
  enableSmartReviews,
  googleReviewUrl,
  feedbackQuestions,
  savedRating,
  savedFeedbackText,
  rating,
  hoverRating,
  ratingSubmittedLocally,
  feedbackText,
  feedbackAnswers,
  isSubmittingRating,
  onSetRating,
  onSetHoverRating,
  onSetFeedbackText,
  onSetFeedbackAnswers,
  onSubmitRating,
}: CustomerFeedbackCardProps) {
  return (
    <div className="bg-gradient-to-b from-indigo-50/50 via-white to-white dark:from-zinc-900 dark:to-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm text-center space-y-3.5 sm:space-y-4 animate-in zoom-in-95 duration-400">
      {savedRating || ratingSubmittedLocally ? (
        <div className="space-y-2 py-2">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-500 flex items-center justify-center mx-auto">
            <Star className="w-5 h-5 sm:w-6 sm:h-6 fill-amber-400" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Thank You for Your Feedback!
          </h3>
          <div className="flex justify-center gap-1 text-amber-400">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                  star <= (savedRating || rating)
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300 dark:text-zinc-700'
                }`}
              />
            ))}
          </div>
          {(savedFeedbackText || feedbackText) && (
            <p className="text-xs italic text-slate-600 dark:text-zinc-400 max-w-xs mx-auto bg-slate-50 dark:bg-zinc-900 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-zinc-800">
              &ldquo;{savedFeedbackText || feedbackText}&rdquo;
            </p>
          )}
          {(savedRating || rating) >= 4 &&
            enableSmartReviews !== false &&
            googleReviewUrl && (
              <div className="pt-2">
                <a
                  href={googleReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                >
                  <span>Share a Quick Google Review</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Rate Your Experience
            </span>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              How was your visit today?
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Your feedback helps {tenantName || 'us'} serve you better.
            </p>
          </div>

          <div className="flex justify-center items-center gap-1.5 sm:gap-2 py-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => onSetRating(star)}
                onMouseEnter={() => onSetHoverRating(star)}
                onMouseLeave={() => onSetHoverRating(0)}
                aria-label={`Rate ${star} out of 5`}
                aria-pressed={rating === star}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-transform hover:scale-125 active:scale-95 focus:outline-none cursor-pointer"
              >
                <Star
                  className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
                    star <= (hoverRating || rating)
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-300 dark:text-zinc-700'
                  }`}
                />
              </button>
            ))}
          </div>

          {rating > 0 && (
            <div className="space-y-3 pt-1 animate-in fade-in duration-200">
              <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block">
                {rating === 5 && '🌟 Outstanding!'}
                {rating === 4 && '😊 Very Good!'}
                {rating === 3 && '🙂 Good'}
                {rating === 2 && '😐 Could Be Better'}
                {rating === 1 && '🙁 Disappointed'}
              </span>

              {Array.isArray(feedbackQuestions) && feedbackQuestions.length > 0 && (
                <div className="space-y-2 text-left">
                  {feedbackQuestions.map((q) => {
                    const qKey = q.id || q.question || q.label || '';
                    return (
                      <div key={qKey} className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 block">
                          {q.question || q.label}
                        </label>
                        <input
                          type="text"
                          value={feedbackAnswers[qKey] || ''}
                          onChange={(e) =>
                            onSetFeedbackAnswers((prev) => ({
                              ...prev,
                              [qKey]: e.target.value,
                            }))
                          }
                          placeholder="Your answer..."
                          className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 outline-none focus:ring-2 focus:ring-indigo-500/30"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <textarea
                rows={2}
                placeholder="Tell us what you loved or how we can improve (optional)..."
                value={feedbackText}
                onChange={(e) => onSetFeedbackText(e.target.value)}
                className="w-full text-base sm:text-sm p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />

              <button
                onClick={onSubmitRating}
                disabled={isSubmittingRating}
                className="w-full min-h-11 py-2.5 px-4 rounded-xl font-bold text-xs transition-opacity hover:opacity-90 shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                {isSubmittingRating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Submit Feedback
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}


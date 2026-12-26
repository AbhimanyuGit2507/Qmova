import React from 'react';
import { tr, trn } from '@/lib/i18n';
import type { TicketMoment } from '@/lib/ticket-moment';


interface TicketHeroProps {
  moment: TicketMoment;
  position?: number;
  waitMinutes?: number | null;
  /** What is left to pay at the desk, already written out. */
  toPay?: string | null;
  /** The booked date and time, already written out. */
  when?: string | null;
  soon?: boolean;
  /** For someone early for a booking: when they are helped, already written out. */
  turnAt?: string | null;
  /** The stage being worked on, for visits with more than one. */
  stage?: { name: string; number: number; total: number } | null;
  /** What someone waits for between two stages, e.g. the doctor after the nurse. */
  upNext?: string | null;
  /** The counter or person to go to when called. */
  goTo?: string | null;
}

const TONES: Record<TicketMoment, string> = {
  called: 'bg-call text-call-foreground',
  pay: 'bg-emerald-700 text-white',
  order: 'bg-success-soft text-success border border-success/30',
  serving: 'bg-success-soft text-success border border-success/30',
  next: 'bg-warning-soft text-on-surface border border-warning/40',
  paused: 'bg-warning-soft text-on-surface border border-warning/40',
  early: 'bg-success-soft text-on-surface border border-success/30',
  waiting: 'bg-surface-container-low text-on-surface border border-border',
  booked: 'bg-surface-container-low text-on-surface border border-border',
};

/** The one thing a customer opens their ticket for: what happens now. */
export function TicketHero({ moment, position = 0, waitMinutes, toPay, when, soon, turnAt, stage, upNext, goTo }: TicketHeroProps) {
  const urgent = moment === 'called' || moment === 'pay';
  const ahead = Math.max(0, position - 1);
  const [title, detail] = {
    called: [tr("It's your turn"), goTo ? tr('Please go to {place} now.', { place: goTo }) : tr('Please go to the front desk now.')],
    pay: [tr('Please pay at the front desk'), toPay ? tr('{amount} to pay', { amount: toPay }) : null],
    order: [tr('Choose your order'), tr('Make your selection below and send it to the team.')],
    serving: stage
      ? [stage.name, tr('Step {n} of {total}', { n: stage.number, total: stage.total })]
      : [tr("You're being helped now"), null],
    paused: [tr('Short break'), tr('Nobody is called right now. You keep your place.')],
    early: [tr("You're checked in"), turnAt ? tr('Your turn is at about {time}.', { time: turnAt }) : null],
    next: [tr("You're next"), tr('Please stay close by.')],
    waiting: [
      position > 0 ? trn('{count} person ahead of you', '{count} people ahead of you', ahead) : tr('In Line'),
      waitMinutes ? tr('About {m} min to go', { m: waitMinutes }) : null,
    ],
    booked: [when || tr('Appointment'), soon ? tr('Happening Soon') : null],
  }[moment];

  return (
    <div
      role="status"
      aria-live={urgent ? 'assertive' : 'polite'}
      data-moment={moment}
      className={`rounded-xl p-4 text-center ${TONES[moment]}`}
    >
      <p className={`font-extrabold leading-tight ${urgent ? 'text-3xl' : 'text-xl'}`}>{title}</p>
      {upNext && (moment === 'waiting' || moment === 'next') && (
        <p className="mt-1 text-sm font-semibold">{tr('For: {stage}', { stage: upNext })}</p>
      )}
      {detail && <p className={`mt-1 ${urgent ? 'text-base font-semibold' : 'text-sm'}`}>{detail}</p>}
    </div>
  );
}

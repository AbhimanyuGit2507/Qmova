import React from 'react';
import QRCode from 'react-qr-code';
import type { TvDisplayConfig } from '@yq/shared';
import { formatBranchTime } from '@/lib/branch-time';
import type { CalledToken, UpcomingToken } from './tv-types';
import css from './tv-board.module.css';

/** Minutes as people say them: "25 min", "2 h 20 min". */
export function sayWait(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = Math.round((minutes % 60) / 5) * 5;
  const hours = Math.floor(minutes / 60) + (rest === 60 ? 1 : 0);
  return `${hours} h${rest % 60 ? ` ${rest} min` : ''}`;
}

export const whereTo = (place?: string | null) => (place ? `Go to ${place}` : 'Please come to the desk');

const numberSize = (call: CalledToken, others: number) =>
  Math.min(others ? 14 : 19, 53 / (Math.max(3, (call.displayId || '').length) * 0.68));

/** Units of height the panel has on a normal wide screen with everything switched on. */
const PANEL_HEIGHT = 27;

/**
 * How many units of height the call needs, so the letters shrink together when
 * the panel is lower than that. Mirrors the sizes in tv-board.module.css.
 */
export function callHeight(call: CalledToken, others: number, named: boolean): number {
  const number = numberSize(call, others);
  const lines = Math.ceil(whereTo(call.resourceName).length / 25);
  return Math.ceil(3.3 + number * 1.05 + (named ? 4.3 : 0) + 1 + lines * 5 + (others ? 3 + others * 4.2 : 0));
}

/** The left half: who is called now, or what to do while nobody is. */
export function TvCallPanel({ calls, showNames }: { calls: CalledToken[]; showNames: boolean }) {
  const [now, ...rest] = calls;
  if (!now)
    return (
      <section className={css.call} aria-live="polite">
        <p className={css.idleTitle}>Please take a seat</p>
        <p className={css.idleText}>Your ticket number shows here when it is your turn.</p>
      </section>
    );
  const others = rest.slice(0, 3);
  // Several people at once: the numbers and places matter more than the name.
  const named = showNames && Boolean(now.customerName) && others.length === 0;
  const ticket = now.displayId || '';
  const needs = callHeight(now, others.length, named);
  const sizes = {
    '--letters': Math.max(3, ticket.length),
    '--needs': needs,
    '--most': others.length ? 14 : 19,
    '--fit': Math.min(1, PANEL_HEIGHT / needs),
    '--number': numberSize(now, others.length),
  } as React.CSSProperties;
  return (
    <section className={`${css.call} ${css.calling}`} aria-live="assertive" data-testid="tv-now-calling">
      <div className={css.callText} style={sizes}>
        <p className={css.callLabel}>Now calling</p>
        <p key={`${now.id}-${now.calledAt}`} className={`${css.callNumber} ${css.beat}`}>
          {ticket}
        </p>
        {named && <p className={css.callName}>{now.customerName}</p>}
        <p className={css.callPlace}>{whereTo(now.resourceName)}</p>
        {others.length > 0 && (
          <div className={css.alsoCalled}>
            {others.map((c) => (
              <p key={c.id}>
                <strong>{c.displayId}</strong>
                {whereTo(c.resourceName)}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function TvBeingHelped({ tickets }: { tickets: CalledToken[] }) {
  if (tickets.length === 0) return null;
  const columns = tickets.some((t) => t.resourceName) ? 2 : 4;
  return (
    <section>
      <h2 className={css.sectionTitle}>Being helped now</h2>
      <div className={css.helped} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {tickets.slice(0, columns).map((t) => (
          <div key={t.id}>
            <strong>{t.displayId}</strong>
            <span className={css.muted}>{t.resourceName}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

interface TvNextProps {
  tickets: UpcomingToken[];
  /** Nothing could be loaded: an empty list says nothing about the line. */
  unavailable: boolean;
  showNames: boolean;
  display: Required<TvDisplayConfig>;
  timezone?: string;
}

export function TvNextInLine({ tickets, unavailable, showNames, display, timezone }: TvNextProps) {
  const manyServices = new Set(tickets.map((t) => t.serviceName)).size > 1;
  const wait = (t: UpcomingToken, i: number) => {
    const booked = t.currentState === 'SCHEDULED' || t.currentState === 'CREATED';
    if (booked && t.scheduledTime) return formatBranchTime(new Date(t.scheduledTime), timezone);
    if (!display.showEstimatedWait) return '';
    return t.waitMinutes ? sayWait(t.waitMinutes) : i === 0 ? 'Next' : 'Soon';
  };
  return (
    <section className={css.next}>
      <h2 className={css.sectionTitle}>
        Next in line
        {tickets.length > 0 && <span>{tickets.length} waiting</span>}
      </h2>
      {tickets.length === 0 ? (
        <p className={css.idleText}>
          {unavailable ? 'The line could not be loaded. Please ask at the desk.' : 'Nobody is waiting.'}
        </p>
      ) : (
        <div className={css.rows}>
          {tickets.slice(0, 12).map((t, i) => (
            <div key={t.id} className={css.row}>
              <span className={css.rowNumber}>{t.displayId}</span>
              <span className={css.rowName}>{showNames ? t.customerName : manyServices ? t.serviceName : ''}</span>
              <span className={css.rowWait}>{wait(t, i)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface TvJoinProps {
  url: string;
  checkIn: boolean;
  /** Minutes for somebody who joins now; null when it is not known or not shown. */
  wait: number | null;
  paused: string;
}

export function TvJoin({ url, checkIn, wait, paused }: TvJoinProps) {
  return (
    <section className={css.join}>
      <div className={css.qr}>
        {url && <QRCode value={url} size={256} fgColor="#000000" bgColor="#ffffff" style={{ width: '100%', height: '100%' }} />}
      </div>
      <div>
        <h2 className={css.joinTitle}>{checkIn ? 'Check in with your phone' : 'Join the line with your phone'}</h2>
        <p className={css.muted}>Point the camera at the code.</p>
        {paused ? (
          <p className={css.joinWait}>{paused}</p>
        ) : (
          wait !== null && (
            <p className={css.joinWait}>{wait > 0 ? `Wait now: about ${sayWait(wait)}` : 'No wait right now'}</p>
          )
        )}
      </div>
    </section>
  );
}

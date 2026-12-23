import React, { useEffect, useReducer, useRef, useState } from "react";
import { RotateCcw, Star, UserPlus, Volume2, VolumeX } from "lucide-react";
import {
  DEMO_ROOM,
  DEMO_SERVICES,
  MINUTES_PER_VISIT,
  aheadOfMe,
  demoReducer,
  inRoom,
  initialDemo,
  myTicket,
  nextStep,
  waiting,
  type DemoAction,
  type DemoState,
} from "@/lib/demo-queue";
import { playChimeSound } from "@/lib/tts-player";

const PRACTICE = "Harbour Family Practice";
const NAVY_BUTTON =
  "h-12 rounded-full bg-[var(--night-900)] px-5 text-[15px] font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed";
const GOLD_BUTTON =
  "h-12 rounded-full bg-[var(--marigold-500)] px-5 text-[15px] font-semibold text-[var(--night-950)] hover:bg-[var(--marigold-400)] disabled:opacity-40 disabled:cursor-not-allowed";

type ScreenProps = { state: DemoState; act: (a: DemoAction) => void };

async function announce(ticket: string) {
  await playChimeSound("classic");
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const [letter, digits] = ticket.split("-");
  const call = new SpeechSynthesisUtterance(`Ticket ${letter}, ${digits.split("").join(" ")}. Please go to ${DEMO_ROOM}.`);
  call.lang = "en-ZA";
  call.rate = 0.92;
  window.speechSynthesis.speak(call);
}

function TvScreen({ state, sound, onSound }: { state: DemoState; sound: boolean; onSound: () => void }) {
  const now = inRoom(state);
  const next = waiting(state).slice(0, 4);
  return (
    <section aria-label="Waiting-room TV">
      <div className="rounded-[18px] border-[8px] sm:border-[12px] border-[#0A1118] bg-[var(--night-800)] text-white shadow-[0_40px_80px_-40px_rgba(3,12,18,0.9)]">
        <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-4 text-[14px] text-white/80">
          <span>{PRACTICE}</span>
          <button type="button" onClick={onSound} aria-pressed={sound} className="inline-flex shrink-0 whitespace-nowrap h-11 items-center gap-2 rounded-full px-3 text-white hover:bg-white/10">
            {sound ? <Volume2 className="w-5 h-5" aria-hidden="true" /> : <VolumeX className="w-5 h-5" aria-hidden="true" />}
            {sound ? "Sound on" : "Sound off"}
          </button>
        </div>
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-[1.5fr_1fr] sm:items-end sm:pb-7">
          <div>
            <p className="text-[15px] text-[var(--sky-300)]">Now calling</p>
            <p key={now?.number ?? "none"} className="qh-ticket qh-called font-semibold leading-none text-[64px] sm:text-[92px] xl:text-[108px]">
              {now?.number ?? "–"}
            </p>
            <p className="mt-2 text-[22px] sm:text-[28px] font-bold text-[var(--marigold-400)]">{now ? DEMO_ROOM : "Nobody yet"}</p>
          </div>
          <div>
            <p className="text-[15px] text-[var(--sky-300)]">Next</p>
            <ul className="mt-2 flex flex-wrap gap-2 sm:grid sm:grid-cols-2">
              {next.map((t) => (
                <li key={t.number} className="qh-ticket rounded-lg bg-white/10 px-3 py-2 text-[17px] font-semibold">
                  {t.number}
                </li>
              ))}
              {next.length === 0 && <li className="text-[15px] text-white/80">Nobody waiting</li>}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function PhoneScreen({ state, act }: ScreenProps) {
  const [name, setName] = useState("");
  const [service, setService] = useState(DEMO_SERVICES[0]);
  const me = myTicket(state);
  const ahead = aheadOfMe(state);

  let body: React.ReactNode;
  if (!me) {
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act({ type: "join", name, service });
        }}
        className="mt-5 grid gap-4"
      >
        <p className="qh-display text-[30px] leading-[1.05]">Join the line</p>
        <label className="grid gap-1.5 text-[14px] font-semibold">
          Your name
          <input className="qa-input !h-12 px-4 font-normal" value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="grid gap-1.5 text-[14px] font-semibold">
          What are you here for?
          <select className="qa-input !h-12 px-4 font-normal" value={service} onChange={(e) => setService(e.target.value)}>
            {DEMO_SERVICES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button type="submit" className={GOLD_BUTTON}>
          Take a ticket
        </button>
        <p className="text-[13.5px] text-[var(--ink-soft)]">{waiting(state).length} people are waiting.</p>
      </form>
    );
  } else if (me.status === "waiting") {
    body = (
      <>
        <p className="mt-5 text-[14px] text-[var(--ink-soft)]">Your ticket</p>
        <p className="qh-ticket text-[56px] font-semibold leading-none">{me.number}</p>
        <dl className="mt-5 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white p-3">
            <dt className="text-[13px] text-[var(--ink-soft)]">Ahead of you</dt>
            <dd className="text-[26px] font-bold leading-tight">{ahead}</dd>
          </div>
          <div className="rounded-xl bg-white p-3">
            <dt className="text-[13px] text-[var(--ink-soft)]">Estimated wait</dt>
            <dd className="text-[26px] font-bold leading-tight">{(ahead + 1) * MINUTES_PER_VISIT} min</dd>
          </div>
        </dl>
        <p className="mt-4 rounded-xl bg-[var(--lamp-100)] p-3.5 text-[14.5px] leading-[1.5]">
          {ahead === 0 ? "You're next. Please stay close." : "You can step outside. This page updates by itself."}
        </p>
      </>
    );
  } else if (me.status === "done") {
    body = (
      <div className="mt-5">
        <p className="qh-display text-[30px] leading-[1.05]">How was your visit?</p>
        <div role="group" aria-label="Rate your visit from 1 to 5" className="mt-5 grid grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => act({ type: "rate", rating: n })}
              aria-label={`${n} out of 5`}
              aria-pressed={state.rating === n}
              className="grid h-12 place-items-center rounded-xl hover:bg-white"
            >
              <Star className={`w-7 h-7 text-[#9A6000] ${state.rating && n <= state.rating ? "fill-[var(--marigold-500)]" : ""}`} aria-hidden="true" />
            </button>
          ))}
        </div>
        <p className="mt-4 text-[14.5px] leading-[1.5] text-[var(--ink-soft)]">
          {state.rating ? "Thank you. The practice sees your rating beside this visit." : "One tap is enough."}
        </p>
      </div>
    );
  } else {
    body = (
      <div className="mt-5 rounded-2xl bg-[var(--marigold-500)] p-5 text-[var(--night-950)]">
        <p className="qh-ticket text-[17px] font-semibold">{me.number}</p>
        <p className="mt-1 text-[27px] font-bold leading-[1.15]">
          {me.status === "called" ? `It's your turn. Go to ${DEMO_ROOM}.` : `You're in ${DEMO_ROOM} now.`}
        </p>
      </div>
    );
  }

  return (
    <section aria-label="Patient's phone" className="mx-auto w-full max-w-[340px]">
      <div className="qh-ui !rounded-[40px] p-2.5">
        <div className="min-h-[430px] rounded-[31px] bg-[var(--moon-50)] px-5 pt-6 pb-5 text-[var(--ink)]">
          <p className="text-[14px] font-semibold text-[var(--ink-soft)]">{PRACTICE}</p>
          {body}
        </div>
      </div>
    </section>
  );
}

const STATUS_TEXT = { waiting: "Waiting", called: "Called", serving: "In the room", done: "Finished" } as const;

function DeskScreen({ state, act }: ScreenProps) {
  const now = inRoom(state);
  const list = waiting(state);
  return (
    <section aria-label="Front desk" className="qh-ui !rounded-[18px] p-4 sm:p-6 text-[var(--ink)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[17px] font-bold">Front desk</p>
        <button
          type="button"
          onClick={() => act({ type: "walkIn" })}
          disabled={state.tickets.length >= 12}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--moon-200)] px-4 text-[14.5px] font-semibold hover:bg-[var(--moon-50)] disabled:opacity-40"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          Add a walk-in
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--moon-50)] p-4">
        <div className="min-w-0">
          <p className="text-[14px] text-[var(--ink-soft)]">{now ? `${STATUS_TEXT[now.status]}, ${DEMO_ROOM}` : `${DEMO_ROOM} is free`}</p>
          <p className="truncate text-[19px] font-bold">
            {now ? (
              <>
                <span className="qh-ticket">{now.number}</span> {now.name}
              </>
            ) : (
              "Call the next patient"
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {now?.status === "called" && (
            <button type="button" onClick={() => act({ type: "start" })} className={NAVY_BUTTON}>
              Start visit
            </button>
          )}
          {now?.status === "serving" && (
            <button type="button" onClick={() => act({ type: "finish" })} className={NAVY_BUTTON}>
              Finish
            </button>
          )}
          <button type="button" onClick={() => act({ type: "callNext" })} disabled={list.length === 0} className={GOLD_BUTTON}>
            Call next
          </button>
        </div>
      </div>

      <ul className="mt-3">
        {list.map((t) => (
          <li
            key={t.number}
            className={`flex items-center gap-4 rounded-xl px-3 py-3 text-[15px] ${t.mine ? "bg-[var(--lamp-100)] font-semibold" : ""}`}
          >
            <span className="qh-ticket font-semibold">{t.number}</span>
            <span className="min-w-0 flex-1 truncate">{t.mine ? `${t.name} (you)` : t.name}</span>
            <span className="text-[14px] font-normal text-[var(--ink-soft)]">{t.service}</span>
          </li>
        ))}
        {list.length === 0 && <li className="px-3 py-4 text-[15px] text-[var(--ink-soft)]">Nobody is waiting. Add a walk-in to keep going.</li>}
      </ul>
    </section>
  );
}

/** One sample queue on three screens. What you do on one shows on the others. */
export default function DemoStage() {
  const [state, act] = useReducer(demoReducer, initialDemo);
  const [sound, setSound] = useState(true);
  const [tab, setTab] = useState<"phone" | "desk">("phone");
  // Bumped by "Start again" so the phone form comes back empty.
  const [round, setRound] = useState(0);
  const step = nextStep(state);
  const called = inRoom(state);
  const calledNumber = called?.status === "called" ? called.number : null;
  const lastCalled = useRef<string | null>(null);

  useEffect(() => {
    if (calledNumber && calledNumber !== lastCalled.current && sound) void announce(calledNumber);
    lastCalled.current = calledNumber;
  }, [calledNumber, sound]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return (
    <div>
      <div className="flex flex-col gap-3 rounded-2xl bg-white/10 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[17px] font-semibold leading-[1.45]" role="status">
          {step.text}
        </p>
        <div className="flex shrink-0 gap-2">
          {step.screen !== tab && (
            <button type="button" onClick={() => setTab(step.screen === "phone" ? "phone" : "desk")} className={`${GOLD_BUTTON} lg:hidden`}>
              Open the {step.screen}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              act({ type: "reset" });
              setRound(round + 1);
              setTab("phone");
            }}
            className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-white hover:bg-white/10"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Start again
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px] lg:gap-8 lg:items-start">
        <div className="grid min-w-0 gap-6">
          <TvScreen
            state={state}
            sound={sound}
            onSound={() => {
              if (sound) window.speechSynthesis?.cancel();
              setSound(!sound);
            }}
          />
          <div className="grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1 lg:hidden" role="group" aria-label="Choose a screen">
            {(["phone", "desk"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className="h-11 rounded-full text-[15px] font-semibold text-white aria-pressed:bg-white aria-pressed:text-[var(--night-950)]"
              >
                {t === "phone" ? "Patient's phone" : "Front desk"}
              </button>
            ))}
          </div>
          <div className={tab === "desk" ? "" : "hidden lg:block"}>
            <DeskScreen state={state} act={act} />
          </div>
        </div>
        <div className={tab === "phone" ? "" : "hidden lg:block"}>
          <PhoneScreen key={round} state={state} act={act} />
        </div>
      </div>
    </div>
  );
}

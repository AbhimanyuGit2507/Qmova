import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, Clock, MapPin, PackageCheck, PartyPopper, Search, Users } from 'lucide-react';
import type { FindBy, FinderKind } from '@yq/shared';
import { LanguageSwitcher, useCustomerLanguage } from '@/components/customer/LanguageSwitcher';
import { RsvpCard, type Rsvp, type RsvpAnswer } from '@/components/seating/RsvpCard';
import { useTheme } from '@/components/ThemeProvider';
import { Button, Spinner } from '@/components/ui';
import { ApiError, fetchApi, getBackendUrl } from '@/lib/api';
import { SEAT_NAME_KEY } from '@/lib/guest-list';
import { getBrandCssVars } from '@/lib/brand-theme';
import { finderTexts, type FinderTexts } from '@/lib/finder-texts';
import { getLocale, tr, trn, useLanguage } from '@/lib/i18n';

interface EventPage {
  title: string;
  subtitle: string | null;
  date: string | null;
  welcome: string | null;
  open: boolean;
  kind: FinderKind;
  findBy: FindBy;
  tableWord: string;
  coverUrl: string | null;
  /** null when the page is all about the event. */
  business: string | null;
  logoUrl: string | null;
  color: string;
  whiteLabel: boolean;
}
interface Place {
  name: string | null;
  place: string | null;
  guests: { name: string | null; seat: string | null; extra: number; you: boolean }[];
}
interface FoundGuest {
  status: 'found';
  token: string;
  name: string;
  family: boolean;
  tables: Place[];
  tablemates: string[];
  mapUrl: string | null;
  checkIn: boolean;
  arrived: boolean;
  familyArrived: boolean;
  people: number;
  /** The place is a secret until the day before. */
  later: boolean;
  /** null when nothing is being prepared. */
  ready: boolean | null;
  coming: boolean | null;
  rsvp: Rsvp | null;
}
type Answer = FoundGuest | { status: 'none' } | { status: 'many' } | { status: 'choose'; choices: { token: string; name: string; hint: string | null }[] };

/** A tablet at the door shows one guest after the other. */
const TABLET_RESET_MS = 25_000;
const saved = {
  get: (code: string) => {
    try {
      return localStorage.getItem(`seat:${code}`);
    } catch {
      return null;
    }
  },
  set: (code: string, token: string | null) => {
    try {
      if (token) localStorage.setItem(`seat:${code}`, token);
      else localStorage.removeItem(`seat:${code}`);
    } catch {
      // Private browsing: they type their name again.
    }
  },
};

export default function FindYourSeatPage() {
  useLanguage();
  const router = useRouter();
  const tablet = router.query.tablet === '1';
  useCustomerLanguage(tablet ? 'kiosk' : 'personal');
  const { resolvedTheme } = useTheme();
  const code = typeof router.query.code === 'string' ? router.query.code : null;
  const [name, setName] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [starting, setStarting] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const path = `/seat/${encodeURIComponent(code ?? '')}`;

  const page = useQuery<EventPage | null>({
    queryKey: ['seat', code],
    queryFn: () => fetchApi(path, { expectedStatuses: [404] }),
    enabled: Boolean(code),
    retry: (count, err) => (err as ApiError).status !== 404 && count < 3,
  });

  const show = useCallback(
    (next: Answer | null) => {
      setAnswer(next);
      if (next?.status === 'found') {
        if (code && !tablet) saved.set(code, next.token);
        window.scrollTo({ top: 0 });
        setTimeout(() => result.current?.focus(), 0);
      }
    },
    [code, tablet],
  );
  const post = useCallback((what: string, body: object) => fetchApi<Answer>(`${path}/${what}`, { method: 'POST', body: JSON.stringify(body), expectedStatuses: [404] }), [path]);
  const find = useMutation({ mutationFn: (typed: string) => post('find', { name: typed }), onSuccess: show });
  const pick = useMutation({ mutationFn: (token: string) => post('guest', { token }), onSuccess: show });
  const reply = useMutation({ mutationFn: (body: { token: string; people: RsvpAnswer[] }) => post('reply', body), onSuccess: (next) => setAnswer(next) });
  const arrive = useMutation({ mutationFn: (body: { token: string; everyone: boolean }) => post('arrive', body), onSuccess: (next) => setAnswer(next) });

  // Someone who looked before sees their seat at once.
  const { mutate: findName } = find;
  const isOpen = page.data?.open;
  useEffect(() => {
    if (!code || !isOpen) return;
    let given: string | null = null;
    try {
      given = sessionStorage.getItem(SEAT_NAME_KEY);
      sessionStorage.removeItem(SEAT_NAME_KEY);
    } catch {
      // Nothing was handed over.
    }
    const token = tablet ? null : saved.get(code);
    const first = token ? post('guest', { token }) : Promise.resolve(null);
    void first
      .then((res) => {
        if (res?.status === 'found') setAnswer(res);
        else {
          saved.set(code, null);
          if (given && !tablet) {
            setName(given);
            findName(given);
          }
        }
      })
      .catch(() => {})
      .finally(() => setStarting(false));
  }, [code, isOpen, tablet, post, findName]);

  // The host may move people until the last minute.
  const token = answer?.status === 'found' ? answer.token : null;
  useEffect(() => {
    if (!token || tablet) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      void post('guest', { token })
        .then((next) => next?.status === 'found' && setAnswer((now) => (now?.status === 'found' && now.token === next.token && !now.family ? next : now)))
        .catch(() => {});
    };
    const timer = setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [token, tablet, post]);

  const again = useCallback(() => {
    if (code) saved.set(code, null);
    setAnswer(null);
    setName('');
    find.reset();
    arrive.reset();
    reply.reset();
    setTimeout(() => input.current?.focus(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the mutations are stable
  }, [code]);
  useEffect(() => {
    if (!tablet || (!answer && !name)) return;
    const timer = setTimeout(again, TABLET_RESET_MS);
    return () => clearTimeout(timer);
  }, [tablet, answer, name, again]);

  const data = page.data;
  const text = finderTexts(data?.kind, data?.findBy, data?.tableWord);
  const cover = data?.coverUrl && (data.coverUrl.startsWith('/') ? `${getBackendUrl()}${data.coverUrl}` : data.coverUrl);
  const day = data?.date
    ? new Date(`${data.date}T12:00:00Z`).toLocaleDateString(getLocale() ?? 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    : null;
  const failed = find.error || pick.error;
  const closed = (failed as ApiError | null)?.status === 404;

  const body = () => {
    if (page.isError) {
      const gone = (page.error as ApiError).status === 404;
      return (
        <Card>
          <h1 className="text-xl font-semibold">{gone ? tr('This page does not exist.') : tr('That did not work. Please try again.')}</h1>
          <p className="text-on-surface-variant">{gone ? tr('Scan the code on the banner again, or ask someone at the door.') : tr('Check your connection.')}</p>
          {!gone && (
            <Button size="touch" onClick={() => void page.refetch()}>
              {tr('Try again')}
            </Button>
          )}
        </Card>
      );
    }
    if (!data) return <Waiting />;
    if (!data.open || closed)
      return (
        <Card>
          <h2 className="text-xl font-semibold">{text.closed}</h2>
          <p className="text-on-surface-variant">{text.closedHelp}</p>
        </Card>
      );
    if (starting) return <Waiting />;
    if (answer?.status === 'found') return <Seat key={answer.token} {...{ answer, arrive, reply, result, tablet, text }} onAgain={again} />;
    return (
      <Card>
        {data.welcome && <p className="whitespace-pre-line text-on-surface-variant">{data.welcome}</p>}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) find.mutate(name);
            else input.current?.focus();
          }}
        >
          <label htmlFor="seat-name" className="block text-xl font-semibold">
            {text.question}
          </label>
          <input
            id="seat-name"
            ref={input}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (answer) setAnswer(null);
            }}
            maxLength={120}
            autoComplete={tablet || data.findBy !== 'name' ? 'off' : 'name'}
            autoCapitalize={data.findBy === 'name' ? 'words' : 'characters'}
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder={text.placeholder}
            aria-describedby="seat-answer"
            className="h-14 w-full rounded-xl border border-border bg-card px-4 text-lg text-on-surface outline-none placeholder:text-on-surface-variant/70 focus:border-(--brand) focus:ring-3 focus:ring-(--brand)/25"
          />
          <Button type="submit" block loading={find.isPending} className="h-14 rounded-xl text-base">
            <Search className="size-5" aria-hidden />
            {text.find}
          </Button>
        </form>
        <div id="seat-answer" role="status" className="space-y-3 empty:hidden">
          {failed && !closed && <p className="text-danger">{tr('That did not work. Please try again.')}</p>}
          {answer?.status === 'none' && (
            <div className="space-y-1">
              <p className="font-semibold">{text.notFound}</p>
              <p className="text-on-surface-variant">{text.notFoundHelp}</p>
            </div>
          )}
          {answer?.status === 'many' && <p className="font-semibold">{tr('Several guests have that name. Please type your surname too.')}</p>}
          {answer?.status === 'choose' && (
            <div className="space-y-2">
              <p className="font-semibold">{answer.choices.length === 1 ? tr('Is this you?') : tr('Which one are you?')}</p>
              <ul className="space-y-2">
                {answer.choices.map((c) => (
                  <li key={c.token}>
                    <button
                      type="button"
                      disabled={pick.isPending}
                      onClick={() => pick.mutate(c.token)}
                      className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-left transition-colors hover:border-(--brand) disabled:opacity-60"
                    >
                      <span>
                        <span className="block font-medium">{c.name}</span>
                        {c.hint && <span className="block text-sm text-on-surface-variant">{c.hint}</span>}
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-on-surface-variant" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div className="min-h-dvh bg-canvas text-on-surface" style={getBrandCssVars(data?.color, resolvedTheme === 'dark')}>
      <Head>
        <title>{data ? `${text.title} | ${data.title}` : tr('Find your place')}</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded by the business
        <img src={cover} alt="" className="h-44 w-full object-cover sm:h-64" onError={(e) => void (e.currentTarget.hidden = true)} />
      )}
      <header className="bg-(--brand) px-5 pb-20 pt-5 text-(--brand-fg)">
        <div className="mx-auto max-w-lg">
          <div className="flex min-h-11 items-center justify-between gap-3">
            {data?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the business's own address
              <img src={data.logoUrl} alt={data.business ?? ''} className="h-10 max-w-40 rounded-md bg-white object-contain p-1" onError={(e) => void (e.currentTarget.hidden = true)} />
            ) : (
              <p className="text-sm font-medium">{data?.business}</p>
            )}
            <LanguageSwitcher />
          </div>
          <h1 className="title-face mt-6 text-balance break-words text-3xl leading-tight sm:text-4xl">{data?.title}</h1>
          {(day || data?.subtitle) && (
            <p className="mt-2 text-base leading-relaxed">
              {day}
              {day && data?.subtitle && <br />}
              {data?.subtitle}
            </p>
          )}
        </div>
      </header>
      <main className="mx-auto -mt-12 max-w-lg space-y-4 px-4 pb-12">{body()}</main>
      {data && !data.whiteLabel && <footer className="pb-8 text-center text-xs text-on-surface-variant">{'Powered by Qmova'}</footer>}
    </div>
  );
}

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <section className={`space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6 ${className}`}>{children}</section>
);
const Waiting = () => (
  <Card className="flex justify-center py-14">
    <Spinner />
  </Card>
);

function Seat({
  answer,
  arrive,
  reply,
  result,
  tablet,
  text,
  onAgain,
}: {
  answer: FoundGuest;
  arrive: { mutate: (body: { token: string; everyone: boolean }) => void; isPending: boolean; isError: boolean };
  reply: { mutate: (body: { token: string; people: RsvpAnswer[] }) => void; isPending: boolean; error: Error | null };
  text: FinderTexts;
  result: React.RefObject<HTMLHeadingElement | null>;
  tablet: boolean;
  onAgain: () => void;
}) {
  const [own, ...others] = answer.tables;
  const me = own.guests.find((g) => g.you);
  const beside = own.guests.filter((g) => !g.you);
  const several = answer.people > 1;
  const asks = answer.rsvp;
  // Weeks before the day there is an answer to give, and nothing to see yet.
  const early = Boolean(asks) && !own.name;
  return (
    <>
      {asks && (
        <Card>
          <RsvpCard
            rsvp={asks}
            sending={reply.isPending}
            error={reply.error ? ((reply.error as ApiError).status === 400 ? reply.error.message : tr('That did not work. Please try again.')) : null}
            onSend={(people) => reply.mutate({ token: answer.token, people })}
          />
        </Card>
      )}
      {early ? (
        answer.coming && <p className="px-2 text-center text-on-surface-variant">{tr('Come back here closer to the day to see where you sit.')}</p>
      ) : (
      <Card className="text-center">
        <p className="text-base text-on-surface-variant">{answer.name}</p>
        {answer.ready !== null && (
          <div className="space-y-2" role="status">
            {answer.arrived ? <Check className="mx-auto size-10 text-(--brand-ink)" aria-hidden /> : answer.ready ? <PackageCheck className="mx-auto size-10 text-(--brand-ink)" aria-hidden /> : <Clock className="mx-auto size-10 text-on-surface-variant" aria-hidden />}
            <h2 ref={result} tabIndex={-1} className="title-face text-3xl leading-tight outline-none">
              {answer.arrived ? tr('Collected') : answer.ready ? tr('Ready to collect') : tr('Not ready yet')}
            </h2>
            {!answer.ready && !answer.arrived && <p className="text-on-surface-variant">{tr('Keep this page open. It changes by itself when your order is ready.')}</p>}
            {answer.ready && !answer.arrived && own.name && (
              <>
                <p className="text-2xl font-semibold text-(--brand-ink)">{own.name}</p>
                {own.place && <p>{own.place}</p>}
              </>
            )}
          </div>
        )}
        {answer.ready !== null ? null : own.name ? (
          <div className="space-y-2">
            <h2 ref={result} tabIndex={-1} className="title-face break-words text-5xl leading-none text-(--brand-ink) outline-none sm:text-6xl">
              {own.name}
            </h2>
            {me?.seat && <p className="text-xl font-semibold">{tr('Seat {number}', { number: me.seat })}</p>}
            {own.place && (
              <p className="flex items-center justify-center gap-1.5 text-base">
                <MapPin className="size-4 shrink-0" aria-hidden />
                {own.place}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <h2 ref={result} tabIndex={-1} className="text-xl font-semibold outline-none">
              {tr('You are on the list.')}
            </h2>
            <p className="text-on-surface-variant">{answer.later ? tr('Come back here closer to the day to see where you sit.') : answer.coming === false ? tr('You told us that you cannot come. Please ask someone at the door.') : text.noSpot}</p>
          </div>
        )}
        {answer.checkIn && (
          <div className="border-t border-border pt-4">
            {answer.familyArrived ? (
              <p role="status" className="flex items-center justify-center gap-2 font-semibold">
                <PartyPopper className="size-5" aria-hidden />
                {text.welcome}
              </p>
            ) : (
              <div className="grid gap-2">
                {!answer.arrived && !answer.family && (
                  <Button size="touch" block variant={several ? 'outline' : 'default'} className="order-2 h-12" loading={arrive.isPending} onClick={() => arrive.mutate({ token: answer.token, everyone: false })}>
                    {several ? tr('Only I am here') : tr('I am here')}
                  </Button>
                )}
                {several && (
                  <Button size="touch" block className="order-1 h-12" loading={arrive.isPending} onClick={() => arrive.mutate({ token: answer.token, everyone: true })}>
                    <Check className="size-5" aria-hidden />
                    {trn('We are here, all {count} of us', 'We are here, all {count} of us', answer.people)}
                  </Button>
                )}
                {arrive.isError && (
                  <p role="alert" className="text-sm text-danger">
                    {tr('That did not work. Please try again.')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
      )}

      {!early && (beside.length > 0 || others.length > 0) && (
        <Card>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Users className="size-5 text-on-surface-variant" aria-hidden />
            {answer.family ? text.everyone : tr('Your family and group')}
          </h3>
          <ul className="space-y-3">
            {[{ ...own, guests: answer.family ? own.guests : beside }, ...others]
              .filter((t) => t.guests.length)
              .map((t, i) => (
                <li key={t.name ?? i} className="rounded-xl bg-(--brand-soft) p-4">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                    <span>{t.name ?? text.noSpotShort}</span>
                    {t === own || (i === 0 && beside.length > 0 && !answer.family) ? <span className="text-sm font-normal text-on-surface-variant">{tr('with you')}</span> : null}
                  </p>
                  {i > 0 && t.place && <p className="text-sm text-on-surface-variant">{t.place}</p>}
                  <ul className="mt-1.5 space-y-0.5">
                    {t.guests.map((g, n) => (
                      <li key={n}>
                        {g.name}
                        {g.extra > 0 && <span className="text-on-surface-variant"> +{g.extra}</span>}
                        {g.seat && <span className="text-on-surface-variant">, {tr('seat {number}', { number: g.seat })}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
          </ul>
        </Card>
      )}

      {answer.tablemates.length > 0 && (
        <Card>
          <h3 className="text-lg font-semibold">{text.together}</h3>
          <p className="leading-relaxed">{answer.tablemates.join(', ')}</p>
        </Card>
      )}
      {answer.mapUrl && (
        <Card>
          <h3 className="text-lg font-semibold">{text.map}</h3>
          <a href={answer.mapUrl.startsWith('/') ? `${getBackendUrl()}${answer.mapUrl}` : answer.mapUrl} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded by the business */}
            <img src={answer.mapUrl.startsWith('/') ? `${getBackendUrl()}${answer.mapUrl}` : answer.mapUrl} alt={text.map} className="w-full rounded-xl border border-border" />
          </a>
        </Card>
      )}
      <Button type="button" variant={tablet ? 'default' : 'ghost'} block className="h-12 rounded-xl text-base" onClick={onAgain}>
        {tablet ? tr('Done') : tr('Look for someone else')}
      </Button>
    </>
  );
}

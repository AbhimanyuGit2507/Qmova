import * as React from 'react';
import { ChevronLeft, ChevronRight, MapPin, Search, Star } from 'lucide-react';
import { finderWords, type SetupPlan, type SetupQuestion, type SetupStage } from '@yq/shared';
import { formatMinorCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import type { PreviewScreen } from './preview-screens';

interface Props {
  plan: SetupPlan;
  service: number;
  screens: PreviewScreen[];
  at: number;
  onAt: (index: number) => void;
  businessName: string;
  currency: string;
}

const money = (price: number, currency: string) => formatMinorCurrency(Math.round(price * 100), currency).replace(/\.00$/, '');

const Title = ({ children }: { children: React.ReactNode }) => (
  <p className="title-face text-[21px] leading-[1.2] text-[#0E1733]">{children}</p>
);
const Text = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[14px] leading-relaxed text-[#45506E]">{children}</p>
);
const Big = ({ children }: { children: React.ReactNode }) => (
  <span className="mt-auto block rounded-full bg-[#FFC629] py-3 text-center text-[14px] font-semibold text-[#090E20]">
    {children}
  </span>
);
const Box = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('rounded-2xl border border-[#D5DCEC] bg-white p-3.5', className)}>{children}</div>
);

function Questions({ questions }: { questions: SetupQuestion[] }) {
  return (
    <div className="flex flex-col gap-3">
      {questions.map((q, i) => (
        <div key={i}>
          <p className="text-[13px] font-semibold leading-snug text-[#0E1733]">
            {q.ask}
            {q.must && <span className="text-[#B42318]"> *</span>}
          </p>
          {q.options.length ? (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {q.options.map((o) => (
                <span key={o} className="rounded-full border border-[#D5DCEC] bg-white px-3 py-1 text-[12.5px] text-[#0E1733]">
                  {o}
                </span>
              ))}
            </span>
          ) : (
            <span className="mt-1.5 block h-9 rounded-xl border border-[#D5DCEC] bg-white" />
          )}
        </div>
      ))}
    </div>
  );
}

function StageScreen({ stage, currency }: { stage: SetupStage; currency: string }) {
  return (
    <>
      <Title>{stage.name || 'New step'}</Title>
      <Text>{stage.customer || 'Your message to the customer shows here.'}</Text>
      {stage.where && (
        <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-[#0E1733]">
          <MapPin className="size-4 text-[#14245C]" aria-hidden /> {stage.where}
        </p>
      )}
      {stage.kind === 'collect' && (
        <Box className="flex items-center gap-3">
          <span className="title-face flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0E1733] text-[20px] text-[#FFC629]">
            {stage.count}
          </span>
          <span className="text-[14px] text-[#0E1733]">
            {stage.unit || stage.name.toLowerCase()} left for you
            {stage.scan && <span className="block text-[12.5px] text-[#45506E]">Show your code when you collect</span>}
          </span>
        </Box>
      )}
      {stage.kind === 'wait' && (
        <Box className="flex flex-col items-center py-5">
          <span className="title-face text-[34px] tabular-nums text-[#0E1733]">{stage.minutes}:00</span>
          <span className="text-[13px] text-[#45506E]">left</span>
        </Box>
      )}
      {stage.kind === 'form' && (
        <>
          <Questions questions={stage.questions} />
          <Big>Send</Big>
        </>
      )}
      {stage.kind === 'order' && (
        <Box className="flex flex-col gap-2.5">
          {stage.items.map((item, i) => (
            <span key={i} className="flex items-center justify-between gap-3 text-[14px] text-[#0E1733]">
              {item.name}
              {item.price !== null && <span className="tabular-nums text-[#45506E]">{money(item.price, currency)}</span>}
            </span>
          ))}
        </Box>
      )}
    </>
  );
}

function Screen({ screen, plan, service, businessName, currency }: Omit<Props, 'screens' | 'at' | 'onAt'> & { screen: PreviewScreen }) {
  const s = plan.services[service] ?? plan.services[0];
  switch (screen.kind) {
    case 'seat': {
      const words = finderWords(plan.seating?.kind);
      const spot = words.spot.toLowerCase();
      const find = plan.seating?.findBy === 'code' ? 'Your code' : plan.seating?.findBy === 'number' ? words.number : 'Your name';
      return (
        <>
          <Title>{plan.seating?.title || `Find your ${spot}`}</Title>
          <Text>
            Type your {find.replace('Your ', '').toLowerCase()} to see {words.group === 'Family' ? 'where you and your family sit' : `your ${spot}`}.
          </Text>
          <span className="flex h-11 items-center gap-2 rounded-xl border border-[#D5DCEC] bg-white px-3 text-[14px] text-[#45506E]">
            <Search className="size-4" aria-hidden /> {find}
          </span>
          <Box className="border-[#0E1733] bg-[#0E1733] text-center text-white">
            <span className="block text-[13px] text-white/80">Your {spot}</span>
            <span className="title-face block text-[32px] leading-tight text-[#FFC629]">{words.spot} 4</span>
            {words.group && <span className="block text-[13px] text-white/80">with your {words.group.toLowerCase()}</span>}
          </Box>
          {plan.seating?.replies && <Text>Before the day they also answer if they come{plan.seating.meals.length ? ', and choose a meal' : ''}.</Text>}
        </>
      );
    }
    case 'choose':
      return (
        <>
          <Title>{plan.welcome.title || `Welcome to ${businessName || 'your business'}`}</Title>
          <Text>{plan.welcome.message || 'What can we help you with?'}</Text>
          <div className="flex flex-col gap-2">
            {plan.services.map((row, i) => (
              <Box key={i} className={cn(i === service && 'border-[#0E1733] ring-1 ring-[#0E1733]')}>
                <span className="block text-[14.5px] font-semibold leading-snug text-[#0E1733]">{row.name || 'New service'}</span>
                {row.about && <span className="mt-0.5 block text-[12.5px] leading-snug text-[#45506E]">{row.about}</span>}
                <span className="mt-1 block text-[12.5px] text-[#45506E]">
                  {row.minutes} min{row.price !== null && `, ${money(row.price, currency)}`}
                </span>
              </Box>
            ))}
          </div>
          <Big>{s.book ? 'Choose a time' : 'Get in line'}</Big>
        </>
      );
    case 'questions':
      return (
        <>
          <Title>A few questions</Title>
          <Questions questions={screen.questions} />
          <Big>Continue</Big>
        </>
      );
    case 'ticket':
      return (
        <>
          <Title>You are in the line</Title>
          <Box className="flex flex-col items-center border-[#0E1733] bg-[#0E1733] py-5 text-white">
            <span className="text-[13px] text-white/80">Your number</span>
            <span className="title-face text-[44px] leading-tight text-[#FFC629]">A07</span>
            <span className="text-[13px] text-white/80">2 people before you</span>
          </Box>
          <Text>You can wait anywhere. This page tells you when it is your turn.</Text>
          {s.stages.length > 0 && (
            <ol className="flex flex-col gap-1.5">
              {s.stages.map((stage, i) => (
                <li key={i} className="flex items-center gap-2 text-[13px] text-[#45506E]">
                  <span className="size-2 shrink-0 rounded-full border border-[#8C97B5]" aria-hidden />
                  {stage.name || `Step ${i + 1}`}
                  {stage.optional && ' (if you need it)'}
                </li>
              ))}
            </ol>
          )}
        </>
      );
    case 'stage':
      return <StageScreen stage={screen.stage} currency={currency} />;
    case 'pay':
      return (
        <>
          <Title>{plan.pay === 'arrival' ? 'Pay to join' : 'Time to pay'}</Title>
          <Text>{s.name}</Text>
          <Box className="py-5 text-center">
            <span className="title-face text-[30px] text-[#0E1733]">{s.price !== null ? money(s.price, currency) : 'Your total'}</span>
          </Box>
          <Text>Pay at the counter, or on your phone once you connect a payment service.</Text>
        </>
      );
    default:
      return (
        <>
          <Title>Thank you for your visit</Title>
          <Text>How did it go?</Text>
          <span className="flex gap-1.5" aria-hidden>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} className="size-7 fill-[#FFC629] text-[#FFC629]" />
            ))}
          </span>
        </>
      );
  }
}

/** The visit on a phone, screen by screen, exactly as it is set up on the left. */
export function PhonePreview(props: Props) {
  const { screens, onAt, businessName } = props;
  const at = Math.min(props.at, screens.length - 1);
  const screen = screens[at];
  if (!screen) return null;
  const arrow =
    'flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629] disabled:cursor-default disabled:opacity-30';
  return (
    <section id="onb-phone-view" aria-label="What your customers see" className="scroll-mt-4 rounded-[28px] bg-[#0E1733] p-5 text-white">
      <h2 className="title-face text-[18px]">What your customers see</h2>
      <div className="mx-auto mt-4 w-full max-w-[290px] rounded-[38px] bg-[#090E20] p-2.5 ring-1 ring-white/15">
        <div className="flex h-[500px] flex-col overflow-hidden rounded-[30px] bg-[#F6F8FC]">
          <p className="truncate border-b border-[#D5DCEC] bg-white px-4 py-3 text-[13px] font-semibold text-[#0E1733]">
            {businessName || 'Your business'}
          </p>
          <div tabIndex={0} aria-label={screen.name} role="group" className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
            <Screen {...props} screen={screen} />
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className={arrow} disabled={at === 0} onClick={() => onAt(at - 1)} aria-label="Screen before">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <p className="min-w-0 text-center text-[14px]" aria-live="polite">
          <span className="block truncate font-semibold">{screen.name}</span>
          <span className="text-white/80">
            Screen {at + 1} of {screens.length}
          </span>
        </p>
        <button type="button" className={arrow} disabled={at === screens.length - 1} onClick={() => onAt(at + 1)} aria-label="Next screen">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </section>
  );
}

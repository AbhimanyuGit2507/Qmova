import { MAX_PARTY } from '../visit/party';
import {
  chatGreeting,
  chatMenu,
  ChatAction,
  ChatbotConfig,
  isRealName,
  sameName,
  takesOnlinePayments,
} from '@yq/shared';
import { payLink } from '../tenant-payments/pay-link';
import { HttpException, Logger } from '@nestjs/common';
import { ChatSession, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceService } from '../service/service.service';
import { AppointmentService } from '../appointment/appointment.service';
import { VisitService } from '../visit/visit.service';
import { TenantPaymentsService } from '../tenant-payments/tenant-payments.service';
import { ASKED_FOR_RATING } from '../communication/csat-recovery';
import { tooLateToJoin } from '../location/smart-rules';
import { whyLinesClosed } from '../queue/line-open';
import { acceptsWalkIns } from '../queue/walk-in';
import {
  branchClock,
  branchDate,
  branchDay,
  branchMoment,
  pickTime,
} from '../utils/branch-time';
import { formatMoney } from '../utils/money';
import { normalizePhoneZA, phoneMatchCondition } from '../utils/phone.util';
import { computeOnlinePaymentEligibility } from '../visit/online-payment-eligibility';
import { joinPlace, loadLines, queuePlace } from '../visit/queue-place';
import {
  aheadText,
  bookingsOf,
  cancelInChat,
  cancellableOf,
  checkInToday,
  isHere,
  minutesText,
  toPay,
  visitsOf,
  whereItStands,
} from './customer-visits';
import { portalUrl, ticketUrl } from '../utils/portal-url';

/** Which question the customer is answering. Stored on the chat session. */
enum Step {
  Menu = 0,
  Branch = 10,
  Service = 11,
  NowOrLater = 12,
  Day = 13,
  Time = 14,
  Extras = 15,
  Name = 16,
  HowToPay = 17,
  Another = 19,
  AwaitingPayment = 18,
  WhichToCancel = 21,
  ConfirmCancel = 22,
  People = 23,
}

interface Extra {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
}

interface Draft {
  branches?: string[];
  services?: string[];
  serviceId?: string;
  later?: boolean;
  days?: string[];
  /** What the numbered options said, so a customer may type a name instead. */
  labels?: string[];
  day?: string;
  slot?: { time: string };
  menu?: Omit<Extra, 'qty'>[];
  extras?: Extra[];
  /** How many are coming, for a service that asks. */
  people?: number;
  name?: string;
  knownName?: string;
  visits?: string[];
  visitId?: string;
  paymentUrl?: string;
  isHumanPaused?: boolean;
}

const BACK = '\n\nReply 0 for the menu.';
const DAYS_SHOWN = 7;
const DAYS_LOOKED_AT = 21;

const HELLO =
  /^(hi+|hello|hey|hallo|howzit|good (morning|afternoon|evening)|sawubona|molo|dumela|namaste|menu|start|reset|bot|0)[!. ]*$/i;
const THANKS =
  /^(ok(ay)?|thanks?( you)?( so much| very much)?|thx|cool|great|perfect|noted|dankie|baie dankie|ngiyabonga|👍|🙏|❤️)[!. ]*$/i;

const ASKS: [ChatAction, RegExp][] = [
  ['cancel', /\bcancel/i],
  ['checkin', /\bcheck(ed)?[ -]?in\b|\bi'?m here\b|\bi am here\b|\barrived\b/i],
  ['pay', /\b(pay|payment|bill|owe|owing|invoice)\b/i],
  [
    'human',
    /\b(human|person|agent|someone|somebody|support|speak|talk|call me)\b/i,
  ],
  [
    'status',
    /\b(status|ticket|position|how long|waiting|my booking|my appointment)\b/i,
  ],
  ['booking', /\b(book|booking|appointment|join|queue|line|reserve)\b/i],
];

/** "2", "2.", "option 2" */
const choice = (text: string, options: number): number | null => {
  const m = text.match(/^\D{0,10}(\d{1,3})\D{0,3}$/);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= options ? n - 1 : null;
};

const numbered = (lines: string[]) =>
  lines.map((l, i) => `${i + 1}. ${l}`).join('\n');

const SERVICE = {
  location: true,
  serviceFlow: true,
  queues: { where: { status: { not: 'CLOSED' } }, select: { id: true } },
} satisfies Prisma.ServiceInclude;
type ChatService = Prisma.ServiceGetPayload<{ include: typeof SERVICE }>;

/**
 * The WhatsApp assistant that works from a menu: tickets, bookings, checking
 * in, paying and cancelling, in one conversation with one phone number.
 */
export class WhatsappChatbot {
  private readonly logger = new Logger(WhatsappChatbot.name);
  private tenant: { id: string; name: string };
  private config: ChatbotConfig;
  private phone: string;
  private jid: string;
  private session: ChatSession;
  private draft: Draft;

  constructor(
    private prisma: PrismaService,
    private sendMsg: (jid: string, text: string) => Promise<void>,
    private sendListMsg: (jid: string, payload: any) => Promise<void>,
    private serviceService?: ServiceService,
    private appointmentService?: AppointmentService,
    private visitService?: VisitService,
    private tenantPaymentsService?: TenantPaymentsService,
  ) {}

  async process(
    tenant: any,
    phone: string,
    jid: string,
    rawText: string,
  ): Promise<{
    handled: boolean;
    isHumanPaused: boolean;
    isHandoverEvent?: boolean;
  }> {
    this.tenant = tenant;
    this.config = tenant.chatbotConfig ?? {};
    this.phone = phone;
    this.jid = jid;
    const text = rawText.trim();
    const done = { handled: true, isHumanPaused: false };
    await this.openSession();

    try {
      const hello = HELLO.test(text);
      if (this.draft.isHumanPaused) {
        if (!hello) return { handled: true, isHumanPaused: true };
        await this.showMenu();
        return done;
      }
      if (hello) {
        await this.showMenu();
        return done;
      }
      const idle = [Step.Menu, ASKED_FOR_RATING].includes(this.session.step);
      if (idle && THANKS.test(text)) return done;
      if (!idle) {
        if (/^(cancel|stop|back|quit)[!. ]*$/i.test(text)) {
          await this.stop();
          return done;
        }
        if (await this.answer(text)) return done;
      }
      const menu = chatMenu(this.config);
      const picked = choice(text, menu.length);
      const action =
        picked !== null
          ? menu[picked].action
          : ASKS.find(([, words]) => words.test(text))?.[0];
      if (action && !menu.some((m) => m.action === action)) {
        await this.say(
          `Please ask our team for that.${menu.some((m) => m.action === 'human') ? ' Reply with the word *person* and someone will answer you here.' : ''}${BACK}`,
        );
        return done;
      }
      if (action === 'human') {
        await this.handOver();
        return { handled: true, isHumanPaused: true, isHandoverEvent: true };
      }
      if (action) await this.start(action);
      else
        await this.showMenu(
          /^\[[\w ]+\]$/.test(text)
            ? 'I cannot open photos, files or voice notes. Our team can see them.\n\n'
            : "Sorry, I didn't understand that.\n\n",
        );
      return done;
    } catch (err) {
      this.logger.error(
        `Could not answer a message for tenant ${this.tenant.id}`,
        err instanceof Error ? err.stack : String(err),
      );
      await this.goTo(Step.Menu, {}).catch(() => undefined);
      await this.say(
        `Sorry, something went wrong on our side. Please try again.${BACK}`,
      ).catch(() => undefined);
      return done;
    }
  }

  // ---- Conversation --------------------------------------------------------

  private say(text: string) {
    return this.sendMsg(this.jid, text);
  }

  private async showMenu(before = '') {
    await this.goTo(Step.Menu, {});
    await this.say(before + chatGreeting(this.config, this.tenant.name));
  }

  /** Reads the session, and forgets a booking or handover left lying too long. */
  private async openSession() {
    const key = {
      tenantId: this.tenant.id,
      phone: normalizePhoneZA(this.phone),
    };
    const before = await this.prisma.chatSession.findUnique({
      where: { tenantId_phone: key },
    });
    this.session = before
      ? await this.prisma.chatSession.update({
          where: { id: before.id },
          data: { lastActive: new Date() },
        })
      : await this.prisma.chatSession.create({
          data: { ...key, step: Step.Menu, context: {} },
        });
    this.draft = (this.session.context as Draft | null) ?? {};
    const idle = before?.lastActive
      ? Date.now() - new Date(before.lastActive).getTime()
      : 0;
    const limit = this.draft.isHumanPaused
      ? (Number(this.config.humanHandoverHours) || 12) * 3_600_000
      : (Number(this.config.sessionTimeoutMinutes) || 30) * 60_000;
    if (idle > limit) await this.goTo(Step.Menu, {});
  }

  /** Moves to a question. `draft` replaces what was noted so far. */
  private async goTo(step: Step, draft: Draft) {
    this.draft = draft;
    this.session = {
      ...this.session,
      step,
      context: draft as Prisma.JsonObject,
    };
    await this.prisma.chatSession.update({
      where: { id: this.session.id },
      data: {
        step,
        context: draft as Prisma.InputJsonObject,
        lastActive: new Date(),
      },
    });
  }

  private async start(action: Exclude<ChatAction, 'human'>) {
    if (action === 'status') return this.showVisits();
    if (action === 'checkin') return this.checkIn();
    if (action === 'pay') return this.showBalance();
    if (action === 'cancel') return this.askWhichToCancel();
    return this.askBranch();
  }

  /** "Cancel" in the middle of something: drops it. */
  private async stop() {
    const unpaid =
      this.session.step === (Step.AwaitingPayment as number) &&
      (await this.visits()).find(
        (v) =>
          v.id === this.draft.visitId && v.currentState === 'PENDING_PAYMENT',
      );
    await this.goTo(Step.Menu, {});
    if (unpaid) await this.cancel(unpaid.id);
    else await this.say(`Okay, nothing was changed.${BACK}`);
  }

  /** The answer to the question asked last. False: treat it as a new request. */
  private async answer(text: string): Promise<boolean> {
    switch (this.session.step as Step) {
      case Step.Branch:
        return this.pick(text, this.draft.branches, (id) =>
          this.askService(id),
        );
      case Step.Service:
        return this.pick(text, this.draft.services, (id) =>
          this.askNowOrLater(id),
        );
      case Step.NowOrLater:
        return this.pick(text, ['now', 'later'], (when) =>
          when === 'now' ? this.askExtras() : this.askDay(),
        );
      case Step.Day:
        return this.pick(text, this.draft.days, (day) => this.askTime(day));
      case Step.Time:
        await this.takeTime(text);
        return true;
      case Step.People:
        await this.takePeople(text);
        return true;
      case Step.Extras:
        await this.takeExtras(text);
        return true;
      case Step.Name:
        await this.takeName(text);
        return true;
      case Step.HowToPay:
        return this.pick(text, ['online', 'desk'], (how) =>
          this.book(how === 'online'),
        );
      case Step.Another:
        return this.pick(text, ['keep', 'another'], (what) =>
          what === 'another' ? this.askHowToPay(true) : this.showVisits(),
        );
      case Step.AwaitingPayment:
        await this.checkPayment();
        return true;
      case Step.WhichToCancel:
        return this.pick(text, this.draft.visits, (id) =>
          this.askConfirmCancel(id),
        );
      case Step.ConfirmCancel:
        await this.takeConfirmCancel(text);
        return true;
      default:
        await this.goTo(Step.Menu, {});
        return false;
    }
  }

  private async pick(
    text: string,
    options: string[] = [],
    then: (id: string) => Promise<unknown>,
  ): Promise<true> {
    const i = choice(text, options.length) ?? this.named(text);
    if (i === null)
      await this.say(
        `Please reply with a number from 1 to ${options.length}, or 0 for the menu.`,
      );
    else await then(options[i]);
    return true;
  }

  /** "friday" or "haircut", when it is clear which option that is. */
  private named(text: string): number | null {
    const wanted = text
      .toLowerCase()
      .replace(/^(on|the|for|at)\s+/, '')
      .replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*day\b/, '$1')
      .trim();
    if (wanted.length < 3) return null;
    const hits = (this.draft.labels ?? []).flatMap((label, i) =>
      label.toLowerCase().includes(wanted) ? [i] : [],
    );
    // Two Fridays on the list: people mean the next one.
    const clear =
      hits.length === 1 || this.session.step === (Step.Day as number);
    return clear ? (hits[0] ?? null) : null;
  }

  private async handOver() {
    const named =
      this.config.agentName && this.config.agentName !== 'Support Team'
        ? this.config.agentName
        : null;
    await this.goTo(Step.Menu, {
      isHumanPaused: true,
      assignedAgentName: named ?? 'Support Team',
      assignedAgentId: this.config.fallbackAgentId ?? null,
      assignedAgentType: this.config.fallbackAgentType ?? 'DEFAULT',
      assignedAgentRole: this.config.fallbackAgentRole ?? null,
      handoverAt: new Date().toISOString(),
    } as Draft);
    await this.say(
      `Thanks. ${named ?? `Someone at ${this.tenant.name}`} will answer you here. Until then the automatic answers are off.\n\nReply 0 to use them again.`,
    );
  }

  // ---- Tickets and bookings the customer already has -------------------------

  private visits() {
    return visitsOf(this.prisma, this.tenant.id, this.phone);
  }

  private bookings() {
    return bookingsOf(this.prisma, this.tenant.id, this.phone);
  }

  private async showVisits() {
    const visits = (await this.visits()).slice(0, 4);
    const bookings = await this.bookings();
    if (visits.length + bookings.length === 0)
      return this.say(
        `You have no ticket or booking on this phone number.${BACK}`,
      );
    const parts = await Promise.all(
      visits.map(async (v) =>
        [
          `*${v.displayId ?? 'Booking'}* ${v.service?.name ?? ''}${v.location?.name ? ` at ${v.location.name}` : ''}${visits.length > 1 && v.customer?.name ? `, for ${v.customer.name}` : ''}`,
          await whereItStands(this.prisma, v),
          ticketUrl(v),
        ].join('\n'),
      ),
    );
    parts.push(
      ...bookings.map(
        (b) =>
          `*Booking* ${b.service.name} at ${b.location.name}${b.customer?.name ? `, for ${b.customer.name}` : ''}\n${b.status === 'PENDING_APPROVAL' ? 'Asked for' : 'Booked for'} *${branchMoment(b.scheduledStart, b.location.timezone)}*.${b.status === 'PENDING_APPROVAL' ? ' We still have to confirm it.' : ''}`,
      ),
    );
    await this.say(parts.join('\n\n') + BACK);
  }

  private async showBalance() {
    const owing = (await this.visits()).filter((v) => toPay(v));
    if (owing.length === 0)
      return this.say(`You have nothing to pay right now.${BACK}`);
    const online = takesOnlinePayments(
      await this.prisma.tenantPaymentAccount.findUnique({
        where: { tenantId: this.tenant.id },
      }),
    );
    const parts = await Promise.all(
      owing.map(async (v) => {
        const link = online
          ? await payLink(this.prisma, this.tenant.id, v.id).catch(() => null)
          : null;
        return `*${toPay(v)}* for ${v.displayId}, ${v.service?.name}\n${
          link
            ? `Pay here, or at the front desk:\n${link.url}`
            : 'Please pay at the front desk.'
        }`;
      }),
    );
    await this.say(parts.join('\n\n') + BACK);
  }

  private async checkIn() {
    const arrived = await checkInToday(
      this.prisma,
      this.visitService!,
      this.tenant.id,
      this.phone,
    );
    if (arrived.length > 0) {
      const lines = await Promise.all(
        arrived.map(
          async (v) =>
            `You're checked in. Ticket *${v.displayId}*, ${v.service?.name}.\n${aheadText(await queuePlace(this.prisma, v))}\n${ticketUrl(v)}`,
        ),
      );
      return this.say(
        `${lines.join('\n\n')}\n\nWe'll message you here when it's your turn.`,
      );
    }
    const visits = await this.visits();
    const here = visits.find(isHere);
    if (here)
      return this.say(
        `You are already checked in with ticket *${here.displayId}*.\n${await whereItStands(this.prisma, here)}${BACK}`,
      );
    const [next] = [
      ...visits.map((v) => ({ at: v.scheduledTime!, in: v.location })),
      ...(await this.bookings()).map((b) => ({
        at: b.scheduledStart,
        in: b.location,
      })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    await this.say(
      next
        ? `Your booking is for *${branchMoment(next.at, next.in?.timezone)}*. You can check in on that day.${BACK}`
        : `We found no booking for today on this phone number. Please ask at the front desk.${BACK}`,
    );
  }

  private cancellable() {
    return cancellableOf(this.prisma, this.tenant.id, this.phone);
  }

  private async askWhichToCancel(): Promise<void> {
    const open = await this.cancellable();
    if (open.length === 0)
      return this.say(
        `You have no ticket or booking to cancel on this phone number.${BACK}`,
      );
    if (open.length === 1) return this.askConfirmCancel(open[0].id);
    await this.goTo(Step.WhichToCancel, { visits: open.map((o) => o.id) });
    await this.say(
      `Which one do you want to cancel?\n\n${numbered(open.map((o) => o.line))}\n\nReply with a number, or 0 to keep them all.`,
    );
  }

  private async askConfirmCancel(id: string): Promise<void> {
    const item = (await this.cancellable()).find((o) => o.id === id);
    if (!item) return this.askWhichToCancel();
    if (item.paid && item.isBooking) {
      await this.goTo(Step.Menu, {});
      return this.say(
        `${item.line} is already paid. To cancel it and ask about your money, reply with the word *person* and our team will help you.${BACK}`,
      );
    }
    await this.goTo(Step.ConfirmCancel, { visitId: id });
    await this.say(
      `Cancel ${item.line}?${item.paid ? '\n\nYou already paid. If you cancel, our team will check it and tell you what happens with your money.' : ''}\n\nReply YES to cancel it, or 0 to keep it.`,
    );
  }

  private async takeConfirmCancel(text: string) {
    if (!/^(yes|y|yep|ja|yebo|haan|1)[!. ]*$/i.test(text)) {
      if (!/^(no|n|nee|cha|nahi|2)[!. ]*$/i.test(text))
        return this.say('Reply YES to cancel it, or 0 to keep it.');
      await this.goTo(Step.Menu, {});
      return this.say(`Okay, we kept it.${BACK}`);
    }
    const visitId = this.draft.visitId!;
    await this.goTo(Step.Menu, {});
    return this.cancel(visitId);
  }

  private async cancel(id: string) {
    const item = (await this.cancellable()).find((o) => o.id === id);
    if (!item) return this.say(`That one is no longer open.${BACK}`);
    await cancelInChat(
      { visits: this.visitService!, appointments: this.appointmentService! },
      this.tenant.id,
      item,
    );
    await this.say(
      `${item.line} is cancelled.${item.paid ? ' Our team will let you know about your money.' : ''}${BACK}`,
    );
  }

  // ---- Joining the line and booking ------------------------------------------

  private async askBranch() {
    const branches = await this.prisma.location.findMany({
      where: {
        tenantId: this.tenant.id,
        services: { some: { isArchived: false } },
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    if (branches.length === 0)
      return this.say(`Booking here is not set up yet.${BACK}`);
    if (branches.length === 1) return this.askService(branches[0].id);
    await this.goTo(Step.Branch, {
      branches: branches.map((b) => b.id),
      labels: branches.map((b) => b.name),
    });
    await this.say(
      `Which branch?\n\n${numbered(branches.map((b) => b.name))}\n\nReply with a number, or 0 for the menu.`,
    );
  }

  /** What the business lets people do on WhatsApp, and this service allows. */
  private ways(s: ChatService) {
    const mode = this.config.booking?.mode ?? 'BOTH';
    return {
      now:
        mode !== 'APPOINTMENT_ONLY' && s.queues.length > 0 && acceptsWalkIns(s),
      later: mode !== 'WALKIN_ONLY' && s.allowAppointments,
    };
  }

  private async askService(branchId: string) {
    const all = await this.prisma.service.findMany({
      where: {
        tenantId: this.tenant.id,
        locationId: branchId,
        isArchived: false,
        frozenByQuota: false,
        name: { not: 'Archived Services' },
      },
      include: SERVICE,
      orderBy: { name: 'asc' },
    });
    const services = all.filter((s) => {
      const { now, later } = this.ways(s);
      return now || later;
    });
    if (services.length === 0) {
      await this.goTo(Step.Menu, {});
      return this.say(`There is nothing to book here right now.${BACK}`);
    }
    if (services.length === 1) return this.askNowOrLater(services[0].id);
    await this.goTo(Step.Service, {
      services: services.map((s) => s.id),
      labels: services.map((s) => s.name),
    });
    await this.say(
      `What do you need?\n\n${numbered(services.map(describe))}\n\nReply with a number, or 0 for the menu.`,
    );
  }

  private async service(): Promise<ChatService> {
    const service = await this.prisma.service.findFirst({
      where: {
        id: this.draft.serviceId,
        tenantId: this.tenant.id,
        isArchived: false,
      },
      include: SERVICE,
    });
    if (!service) throw new Error('The service is no longer there');
    return service;
  }

  private async askNowOrLater(serviceId: string) {
    this.draft = { serviceId };
    const service = await this.service();
    const { now, later } = this.ways(service);
    if (!now) return this.askDay();
    const line = await this.lineNow(service);
    if ('closed' in line) {
      const sorry = `*${describe(service)}*\n\n${line.closed}`;
      if (later) return this.askDay(`${sorry} You can book a time.\n\n`);
      await this.goTo(Step.Menu, {});
      return this.say(`${sorry}${BACK}`);
    }
    if (!later) return this.askExtras();
    await this.goTo(Step.NowOrLater, { serviceId });
    const { waiting, wait } = line;
    const how =
      waiting === 0
        ? 'nobody is waiting'
        : `${waiting} waiting, about ${minutesText(wait)}`;
    await this.say(
      `*${describe(service)}*\n\n1. Join the line now (${how})\n2. Book a time\n\nReply 1 or 2, or 0 for the menu.`,
    );
  }

  /** The line someone would join now, or why nobody can. */
  private async lineNow(service: ChatService) {
    if (!this.serviceService!.isServiceOpen(service))
      return { closed: 'We are closed right now.' };
    const ids = service.queues.map((q) => q.id);
    const why = await whyLinesClosed(this.prisma, ids);
    const open = ids.find((id) => !why.get(id));
    if (!open) return { closed: `${why.get(ids[0])}` };
    const place = joinPlace((await loadLines(this.prisma, [open])).get(open)!);
    const closed = tooLateToJoin(service, place);
    return closed ? { closed } : place;
  }

  private async freeTimes(service: ChatService, day: string) {
    const slots = await this.serviceService!.getAvailableSlots(service.id, day);
    return slots.filter(
      (s: { time: string; available: boolean }) =>
        s.available && new Date(s.time) > new Date(),
    ) as { time: string }[];
  }

  private async askDay(before = '') {
    const service = await this.service();
    const zone = service.location?.timezone;
    const days: { day: string; first: string }[] = [];
    for (let i = 0; i < DAYS_LOOKED_AT && days.length < DAYS_SHOWN; i++) {
      const day = branchDate(new Date(), zone, i);
      const [first] = await this.freeTimes(service, day);
      if (first) days.push({ day, first: first.time });
    }
    if (days.length === 0) {
      await this.goTo(Step.Menu, {});
      return this.say(
        `${before}There are no free times in the next ${DAYS_LOOKED_AT} days. Please ask our team.${BACK}`,
      );
    }
    const today = branchDate(new Date(), zone);
    const tomorrow = branchDate(new Date(), zone, 1);
    const labels = days.map(({ day, first }) => {
      const name = branchDay(first, zone);
      if (day === today) return `Today, ${name}`;
      return day === tomorrow ? `Tomorrow, ${name}` : name;
    });
    await this.goTo(Step.Day, {
      serviceId: service.id,
      later: true,
      days: days.map((d) => d.day),
      labels,
    });
    await this.say(
      `${before}Which day?\n\n${numbered(labels)}\n\nReply with a number, or 0 for the menu.`,
    );
  }

  private async askTime(day: string, before = '') {
    const service = await this.service();
    const zone = service.location?.timezone;
    const free = await this.freeTimes(service, day);
    if (free.length === 0) {
      await this.say('That day has just filled up.');
      return this.askDay();
    }
    await this.goTo(Step.Time, { serviceId: service.id, later: true, day });
    const clocks = free.map((s) => branchClock(s.time, zone));
    const rows: string[] = [];
    for (let i = 0; i < clocks.length; i += 4)
      rows.push(clocks.slice(i, i + 4).join('   '));
    await this.say(
      `${before}Free times on *${branchDay(free[0].time, zone)}*:\n\n${rows.join('\n')}\n\nReply with the time you want, for example ${clocks[Math.floor(clocks.length / 2)]}. Or 0 for the menu.`,
    );
  }

  private async takeTime(text: string) {
    const service = await this.service();
    const free = await this.freeTimes(service, this.draft.day!);
    const slot = pickTime(text, free, service.location?.timezone);
    if (!slot)
      return this.askTime(
        this.draft.day!,
        /\d/.test(text) ? 'That time is not free.\n\n' : '',
      );
    this.draft = { ...this.draft, slot };
    return this.askExtras();
  }

  private async askExtras(): Promise<void> {
    const { serviceId, slot, later, people } = this.draft;
    if (!people && (await this.service()).asksPartySize) {
      await this.goTo(Step.People, { ...this.draft, serviceId, slot, later });
      return this.say('How many people are coming, including you?');
    }
    const items =
      this.config.booking?.offerMenuAddons === false
        ? []
        : await this.prisma.serviceCatalogItem.findMany({
            where: { catalog: { serviceId }, isAvailable: true },
            orderBy: [
              { category: 'asc' },
              { sortOrder: 'asc' },
              { name: 'asc' },
            ],
            take: 40,
          });
    if (items.length === 0) return this.askName();
    const { priceCurrency } = await this.service();
    await this.goTo(Step.Extras, {
      serviceId,
      slot,
      later,
      people,
      extras: [],
      menu: items.map((i) => ({
        id: i.id,
        name: i.name,
        unitPrice: i.unitPrice,
      })),
    });
    let group: string | null = null;
    const lines = items.map((item, i) => {
      const heading =
        item.category && item.category !== group
          ? `\n*${item.category}*\n`
          : '';
      group = item.category;
      return `${heading}${i + 1}. ${item.name}, ${formatMoney(item.unitPrice, priceCurrency)}`;
    });
    await this.say(
      `Would you like to add anything?\n${lines.join('\n')}\n\nReply with numbers, for example *1* or *1, 3*. For two of number 1, reply *1x2*.\nReply *NO* if you need nothing.`,
    );
  }

  private async takePeople(text: string) {
    const people = Number(text.match(/\d+/)?.[0] ?? 0);
    if (people < 1 || people > MAX_PARTY)
      return this.say(
        `Please reply with a number from 1 to ${MAX_PARTY}, for example *2*.`,
      );
    this.draft = { ...this.draft, people };
    return this.askExtras();
  }

  private async takeExtras(text: string) {
    const { menu = [], extras = [] } = this.draft;
    if (
      /^(no|none|skip|nothing|nee|cha|done|d|yes|ok(ay)?|next)[!. ]*$/i.test(
        text,
      )
    )
      return this.askName();
    const chosen = text.split(/[,;&\n]+|\band\b/i).flatMap((part) => {
      const m = part.trim().match(/^(\d{1,2})(?:\s*[x*]\s*(\d{1,2}))?$/i);
      const item = m && menu[Number(m[1]) - 1];
      return item ? [{ ...item, qty: Number(m[2] ?? 1) || 1 }] : [];
    });
    if (chosen.length === 0)
      return this.say(
        `Please reply with numbers from 1 to ${menu.length}, for example *1, 3*. Reply *${extras.length ? 'DONE' : 'NO'}* to go on.`,
      );
    const all = extras.map((e) => ({ ...e }));
    for (const c of chosen) {
      const same = all.find((e) => e.id === c.id);
      if (same) same.qty += c.qty;
      else all.push(c);
    }
    const { priceCurrency } = await this.service();
    await this.goTo(Step.Extras, { ...this.draft, extras: all });
    await this.say(
      `Added:\n${all.map((e) => `${e.qty} x ${e.name}, ${formatMoney(e.unitPrice * e.qty, priceCurrency)}`).join('\n')}\n\nReply *DONE* to go on, or more numbers to add.`,
    );
  }

  private async askName() {
    const people = await this.prisma.customer.findMany({
      where: {
        tenantId: this.tenant.id,
        erasedAt: null,
        phone: phoneMatchCondition(this.phone),
      },
      orderBy: { updatedAt: 'desc' },
      select: { name: true },
      take: 5,
    });
    const knownName = people.find((p) => isRealName(p.name))?.name;
    const next = { ...this.draft, menu: undefined, knownName };
    if (knownName && this.config.booking?.requireName === false) {
      this.draft = { ...next, name: knownName };
      return this.askHowToPay();
    }
    await this.goTo(Step.Name, next);
    await this.say(
      knownName
        ? `Is this for *${knownName}*?\n\nReply YES, or the name of the person who is coming.`
        : 'What is the name and surname of the person who is coming?',
    );
  }

  private async takeName(text: string) {
    const yes = /^(yes|y|yep|ja|yebo|haan|1)[!. ]*$/i.test(text);
    const name = yes ? this.draft.knownName : text.replace(/\s+/g, ' ').trim();
    if (!name || name.length > 80 || !/\p{L}{2}/u.test(name))
      return this.say('Please reply with a name and surname.');
    this.draft = { ...this.draft, name };
    return this.askHowToPay();
  }

  private extrasTotal() {
    return (this.draft.extras ?? []).reduce(
      (sum, e) => sum + e.unitPrice * e.qty,
      0,
    );
  }

  /** Paying online is offered only where the service and the business allow it. */
  private async askHowToPay(another = false) {
    const service = await this.service();
    const same = (await this.visits()).find(
      (v) =>
        v.serviceId === service.id &&
        sameName(v.customer?.name ?? '', this.draft.name ?? '') &&
        (this.draft.slot
          ? v.scheduledTime?.getTime() ===
            new Date(this.draft.slot.time).getTime()
          : isHere(v)),
    );
    if (same && !another) {
      await this.goTo(Step.Another, this.draft);
      return this.say(
        `${this.draft.name} already has ticket *${same.displayId}* for ${service.name}.\n\n1. Keep that one\n2. Get another one as well\n\nReply 1 or 2.`,
      );
    }
    const paymentAccount = await this.prisma.tenantPaymentAccount.findUnique({
      where: { tenantId: this.tenant.id },
    });
    const can = computeOnlinePaymentEligibility({
      paymentAccount,
      service,
      serviceFlow: service.serviceFlow,
      accompanyingGuests: (this.draft.people ?? 1) - 1,
      menuTotalCents: this.extrasTotal(),
    });
    const { enabled, mode = 'BOTH' } = this.config.payments ?? {};
    if (
      !can.isOnlineBooking ||
      ((enabled === false || mode === 'COUNTER_ONLY') &&
        can.allowsCounterFallback)
    )
      return this.book(false);
    if (mode === 'STRIPE_ONLY' || !can.allowsCounterFallback)
      return this.book(true);
    await this.goTo(Step.HowToPay, this.draft);
    await this.say(
      `The total is *${formatMoney(can.totalBookingPrice, service.priceCurrency)}*. How do you want to pay?\n\n1. Online now, by card\n2. At the front desk\n\nReply 1 or 2.`,
    );
  }

  private async book(payOnline: boolean) {
    const service = await this.service();
    const { slot, extras = [], name = 'Guest', people = 1 } = this.draft;
    let visit: Awaited<ReturnType<VisitService['joinMultiple']>>[number];
    try {
      [visit] = await this.visitService!.joinMultiple({
        customerName: name,
        phone: this.phone,
        skipOtp: true,
        payAtCounter: !payOnline,
        inChat: true,
        bookings: [
          {
            serviceId: service.id,
            scheduledFor: slot?.time,
            accompanyingGuests: people - 1,
            selectedItems: extras,
          },
        ],
      });
    } catch (err) {
      const reason =
        err instanceof HttpException && err.getStatus() < 500
          ? err.message
          : 'We could not book that.';
      // Somebody else took the time while this customer was answering.
      if (slot && this.draft.day)
        return this.askTime(this.draft.day, `${reason}\n\n`);
      await this.goTo(Step.Menu, {});
      return this.say(`${reason}${BACK}`);
    }
    if (visit.currentState === 'PENDING_PAYMENT')
      return this.sendPaymentLink(service, visit);

    await this.goTo(Step.Menu, {});
    const mine = (await this.visits()).find((v) => v.id === visit.id);
    const where = service.location?.name ? ` at ${service.location.name}` : '';
    const owed = mine && toPay(mine);
    const lines = slot
      ? [
          `You're booked, ${name}.`,
          `*${branchMoment(slot.time, service.location?.timezone)}*`,
          `${service.name}${where}`,
          `Booking number *${visit.displayId}*`,
        ]
      : [
          `You're in the line, ${name}. Your ticket is *${visit.displayId}*.`,
          `${service.name}${where}`,
          aheadText(await queuePlace(this.prisma, visit)),
        ];
    if (people > 1) lines.push(`For ${people} people`);
    if (extras.length)
      lines.push(extras.map((e) => `${e.qty} x ${e.name}`).join(', '));
    if (owed) lines.push(`${owed} to pay at the front desk.`);
    await this.say(
      `${lines.join('\n')}\n\n${slot ? 'See or change your booking' : 'Follow your ticket'}:\n${portalUrl(this.tenant as never)}/customer/status/${visit.accessToken}\n\n${
        slot
          ? "Reply with *I'm here* when you arrive."
          : "We'll message you here when it's your turn."
      }`,
    );
  }

  private async sendPaymentLink(
    service: ChatService,
    visit: { id: string; displayId: string | null },
  ) {
    const amount = (service.basePrice ?? 0) + this.extrasTotal();
    let paymentId: string;
    try {
      ({ paymentId } = await this.tenantPaymentsService!.createPaymentIntent(
        this.tenant.id,
        amount,
        {
          visitId: visit.id,
          description: `${service.name}, ${visit.displayId}`,
        },
      ));
    } catch (err) {
      this.logger.warn(`No payment page for visit ${visit.id}: ${err}`);
      await cancelInChat(
        { visits: this.visitService!, appointments: this.appointmentService! },
        this.tenant.id,
        { id: visit.id },
      );
      await this.goTo(Step.Menu, {});
      return this.say(
        `We could not open the payment page, so nothing was booked. Please try again later or contact our team.${BACK}`,
      );
    }
    const paymentUrl = `${portalUrl(this.tenant as never)}/pay/${paymentId}`;
    await this.goTo(Step.AwaitingPayment, { visitId: visit.id, paymentUrl });
    await this.say(
      `Pay *${formatMoney(amount, service.priceCurrency)}* here to confirm ${visit.displayId}:\n${paymentUrl}\n\nWe'll message you as soon as it is paid. To give up the booking, reply CANCEL.`,
    );
  }

  private async checkPayment() {
    const visit = await this.prisma.visit.findFirst({
      where: { id: this.draft.visitId, tenantId: this.tenant.id },
      select: { currentState: true, displayId: true },
    });
    if (visit?.currentState === 'PENDING_PAYMENT')
      return this.say(
        `We have not received your payment yet. You can pay here:\n${this.draft.paymentUrl}\n\nTo give up the booking, reply CANCEL.`,
      );
    await this.goTo(Step.Menu, {});
    if (!visit || visit.currentState === 'CANCELLED')
      return this.say(`That booking is no longer open.${BACK}`);
    return this.showVisits();
  }
}

const describe = (s: ChatService) =>
  [
    s.name,
    s.basePrice ? formatMoney(s.basePrice, s.priceCurrency) : null,
    s.expectedDuration ? `about ${s.expectedDuration} min` : null,
  ]
    .filter(Boolean)
    .join(', ');

import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  readSetupPlan,
  resolveCanonicalIndustry,
  setupChanges,
  suggestedWeek,
  type SetupPlan,
  type SetupService as PlannedService,
} from '@yq/shared';
import { countAiUse, quotaIsUsedUp } from '../../copilot/ai-quota';
import {
  askModels,
  backupModels,
  type ChatModel,
  geminiModel,
  NoModelAnswered,
} from '../../copilot/copilot-models';
import type { BranchScopedUser } from '../../membership/branch-scope.util';
import { PrismaService } from '../../prisma/prisma.service';
import { SeatingService } from '../../seating/seating.service';
import { ServiceFlowService } from '../../service-flow/service-flow.service';
import type { ApplySetupDto, ProposeSetupDto } from '../dto/setup.dto';
import { OnboardingService } from '../onboarding.service';
import { stepsOf, turnsOf } from './plan-steps';
import { SETUP_PROMPT, setupQuestion } from './setup-prompt';
import { planFromTemplate, planFromWords } from './template-plan';

export interface SetupProposal {
  plan: SetupPlan | null;
  /** What Copilot says about it. */
  reply: string;
  question: string;
  /** Changes worth asking for. */
  ideas: string[];
  /** What is different from the plan that was sent. */
  changes: string[];
  by: 'copilot' | 'template';
}

const line = (value: unknown, most: number): string =>
  typeof value === 'string'
    ? value
        .replace(/[<>*`#]+/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, most)
    : '';

/** The JSON object in an answer, also when a model wraps it in words. */
export function jsonIn(answer: string): Record<string, unknown> | null {
  const from = answer.indexOf('{');
  const to = answer.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  try {
    const value: unknown = JSON.parse(answer.slice(from, to + 1));
    return value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** "Closed on Sundays" says nothing about the other days: those get the usual hours. */
function withUsualDays(plan: unknown): unknown {
  const raw = plan as { hours?: unknown; businessType?: unknown } | null;
  const days = raw?.hours;
  if (!days || typeof days !== 'object') return plan;
  const said = Object.entries(days);
  const closed = (hours: unknown) =>
    typeof hours === 'string'
      ? !/\d/.test(hours)
      : !Array.isArray(hours) || !hours.length;
  if (!said.length || !said.every(([, hours]) => closed(hours))) return plan;
  const type = typeof raw.businessType === 'string' ? raw.businessType : '';
  return {
    ...raw,
    hours: {
      ...suggestedWeek(resolveCanonicalIndustry(type).id),
      ...Object.fromEntries(said.map(([day]) => [day.toLowerCase(), []])),
    },
  };
}

/** Things that are switched on elsewhere, so asking for them here leads nowhere. */
const NOT_HERE =
  /\b(sms|whatsapp|e-?mails?|text messages?|reminders?|pay(ment)?s? online|online pay\w*|photos?|loyalty|discounts?|memberships?|surveys?|feedback|ratings?|reports?|maps?|wait ?lists?|waiting (room|area)|screens?|notifications?)\b/i;

/** From the owner's words to a set-up they can look at, change and create. */
@Injectable()
export class SetupService {
  private readonly logger = new Logger(SetupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly onboarding: OnboardingService,
    private readonly flows: ServiceFlowService,
    private readonly seating: SeatingService,
  ) {}

  private models(): ChatModel[] {
    const {
      GEMINI_API_KEY,
      GEMINI_MODEL,
      GROQ_API_KEY,
      GROQ_MODEL = 'qwen/qwen3.8-27b',
    } = process.env;
    return [
      ...(GEMINI_API_KEY && GEMINI_API_KEY.length > 20
        ? [geminiModel(GEMINI_API_KEY, GEMINI_MODEL || 'gemini-3.5-flash-lite')]
        : []),
      ...(GROQ_API_KEY ? backupModels(GROQ_API_KEY, GROQ_MODEL) : []),
    ];
  }

  async propose(
    tenantId: string,
    dto: ProposeSetupDto,
  ): Promise<SetupProposal> {
    if (dto.template) {
      const plan = planFromTemplate(dto.template);
      if (!plan)
        throw new BadRequestException('Choose a set-up from the list.');
      return {
        plan,
        reply: '',
        question: '',
        ideas: [],
        changes: [],
        by: 'template',
      };
    }
    const message = dto.message?.trim();
    if (!message)
      throw new BadRequestException('Tell us how your business works.');
    const current = dto.plan ? readSetupPlan(dto.plan) : null;
    const answer = (await quotaIsUsedUp(this.prisma, tenantId))
      ? null
      : await this.ask(tenantId, {
          message,
          business: dto.business?.trim(),
          plan: current,
          earlier: dto.earlier,
        });

    if (!answer) {
      // Never leave somebody who signs up with nothing to go on.
      const plan = current ?? planFromWords(message);
      if (!plan)
        throw new ServiceUnavailableException(
          'Copilot is busy right now. Try again in a minute, or start from a ready-made set-up below.',
        );
      return {
        plan,
        reply: current
          ? 'Copilot is busy right now, so nothing was changed. Try again in a minute, or change it yourself below.'
          : 'Copilot is busy right now. This is the ready-made set-up closest to your words. Change what you like, or ask Copilot again in a minute.',
        question: '',
        ideas: [],
        changes: [],
        by: 'template',
      };
    }

    const plan =
      readSetupPlan(withUsualDays(answer.plan)) ??
      current ??
      planFromWords(message);
    return {
      plan,
      reply: line(answer.reply, 400),
      question: line(answer.question, 200),
      ideas: (Array.isArray(answer.ideas) ? answer.ideas : [])
        .map((i) => line(i, 90))
        .filter((i) => i && !NOT_HERE.test(i))
        .slice(0, 3),
      changes: plan && current ? setupChanges(current, plan) : [],
      by: 'copilot',
    };
  }

  /** The answer as an object, from the first model that gives a usable one. */
  private async ask(
    tenantId: string,
    question: Parameters<typeof setupQuestion>[0],
  ): Promise<Record<string, unknown> | null> {
    const messages = [
      { role: 'system', content: SETUP_PROMPT },
      { role: 'user', content: setupQuestion(question) },
    ];
    let models = this.models();
    let tokens = 0;
    let found: Record<string, unknown> | null = null;
    // A second model gets a turn when the first one's answer cannot be read.
    for (let turn = 0; turn < 2 && !found && models.length; turn++) {
      try {
        const { res, model } = await askModels(models, ({ model: name }) => ({
          messages,
          temperature: 0.2,
          max_completion_tokens: 4000,
          response_format: { type: 'json_object' },
          ...(name.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
          ...(name.startsWith('qwen/') ? { reasoning_effort: 'none' } : {}),
        }));
        const body = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { total_tokens?: number };
        };
        tokens += body.usage?.total_tokens ?? 0;
        const answer = jsonIn(body.choices?.[0]?.message?.content ?? '');
        if (answer && (readSetupPlan(answer.plan) || line(answer.reply, 400)))
          found = answer;
        else {
          this.logger.warn(`${model.model} gave a set-up that cannot be read`);
          models = models.filter((m) => m.model !== model.model);
        }
      } catch (err) {
        if (!(err instanceof NoModelAnswered))
          this.logger.warn(`No set-up: ${(err as Error).message}`);
        else this.logger.warn(err.message);
        break;
      }
    }
    await countAiUse(this.prisma, tenantId, tokens, Boolean(found)).catch(
      (err: Error) => this.logger.warn(`Use not counted: ${err.message}`),
    );
    return found;
  }

  /** Creates everything on the plan. Pressing twice creates it once. */
  async apply(
    user: BranchScopedUser & { tenantId: string },
    dto: ApplySetupDto,
  ) {
    const { tenantId } = user;
    const plan = readSetupPlan(dto.plan);
    if (!plan) throw new BadRequestException('Add at least one service.');
    const currency = dto.currency ?? 'ZAR';

    // One at a time per business: a second press waits for the first and gets
    // what that one made.
    const made = await this.prisma.$transaction(
      async (lock) => {
        await lock.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`setup:${tenantId}`}))`;
        if (await this.prisma.service.count({ where: { tenantId } }))
          return null;
        return this.onboarding.provisionMulti(tenantId, {
          locations: [
            {
              name: dto.placeName.trim(),
              address: dto.address?.trim() || undefined,
              timezone: dto.timezone,
              businessType: plan.businessType || 'general',
              businessHours: dto.hours ?? plan.hours ?? undefined,
              operatingMode: 'QUEUE_ONLY',
              services: plan.services.map((s) => ({
                name: s.name,
                description: s.about,
                expectedDuration: s.minutes,
                basePrice: s.price === null ? null : Math.round(s.price * 100),
                priceCurrency: currency,
                allowAppointments: s.book,
                walkIn: s.walkIn,
                asksPartySize: s.party,
                concurrentSlots: s.spots,
                questions: s.questions,
              })),
            },
          ],
        });
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
    if (!made) return this.existing(tenantId);

    const [{ locationId, serviceIds }] = made.locations;
    /** Said to the owner: the business can open, but this part is missing. */
    const missing: string[] = [];
    for (const [i, service] of plan.services.entries()) {
      try {
        await this.saveVisit(tenantId, serviceIds[i], service, plan, currency);
      } catch (err) {
        this.logger.error(`No steps for service ${serviceIds[i]}`, err);
        missing.push(`the steps of “${service.name}”`);
      }
    }
    if (plan.welcome.title || plan.welcome.message)
      await this.saveWelcome(tenantId, plan.welcome).catch((err: Error) => {
        this.logger.error(`No welcome text: ${err.message}`);
        missing.push('the welcome on your booking page');
      });

    let seating: { id: string; code: string } | null = null;
    if (plan.seating) {
      try {
        seating = await this.seating.create(user, {
          title: plan.seating.title || dto.placeName.trim(),
          eventDate: plan.seating.date,
          tables: plan.seating.tables,
          seats: plan.seating.seats,
          locationId,
          serviceId: serviceIds[0],
        });
      } catch (err) {
        this.logger.error('No table finder', err);
        missing.push('the table finder');
      }
    }
    return { locationId, serviceIds, seating, missing };
  }

  private async saveVisit(
    tenantId: string,
    serviceId: string,
    service: PlannedService,
    plan: SetupPlan,
    currency: string,
  ) {
    const steps = stepsOf(service, currency);
    // Paying at the end is what a service does on its own.
    if (!steps.length && plan.pay === 'end') return;
    await this.flows.saveStepsForService(tenantId, serviceId, {
      steps,
      transitions: turnsOf(service),
    });
    await this.prisma.serviceFlow.updateMany({
      where: { tenantId, serviceId },
      data: {
        paymentTiming: (
          { none: 'NONE', arrival: 'CHECKIN', end: 'CHECKOUT' } as const
        )[plan.pay],
      },
    });
  }

  private async saveWelcome(tenantId: string, welcome: SetupPlan['welcome']) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { customerExperience: true },
    });
    const saved = (tenant?.customerExperience ?? {}) as Record<string, object>;
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        customerExperience: {
          ...saved,
          portal: {
            ...saved.portal,
            ...(welcome.title && { welcomeTitle: welcome.title }),
            ...(welcome.message && { welcomeMessage: welcome.message }),
          },
        },
      },
    });
  }

  /** What an earlier press already made. */
  private async existing(tenantId: string) {
    const services = await this.prisma.service.findMany({
      where: { tenantId, isArchived: false },
      select: { id: true, locationId: true },
      orderBy: { createdAt: 'asc' },
    });
    const seating = await this.prisma.seatingPlan.findFirst({
      where: { tenantId },
      select: { id: true, code: true },
    });
    return {
      locationId: services[0]?.locationId ?? null,
      serviceIds: services.map((s) => s.id),
      seating,
      missing: [] as string[],
    };
  }
}

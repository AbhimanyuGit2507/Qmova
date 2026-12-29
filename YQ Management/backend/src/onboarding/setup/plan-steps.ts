import type { SetupQuestion, SetupService, SetupStage } from '@yq/shared';
import {
  StepTriggerDto,
  StepTypeDto,
} from '../../service-flow/dto/create-step.dto';
import type {
  SaveStepDto,
  SaveTransitionDto,
} from '../../service-flow/dto/save-steps.dto';

const FIELD = {
  text: 'text',
  choice: 'dropdown',
  many: 'multiselect',
  number: 'number',
  date: 'date',
} as const;

/** Questions the way booking pages and form stages keep them. */
export const fieldsOf = (questions: SetupQuestion[]) =>
  questions.map((q, i) => ({
    id: `q${i + 1}`,
    name: `q${i + 1}`,
    type: FIELD[q.kind],
    label: q.ask,
    required: q.must,
    system: false,
    ...(q.options.length ? { options: q.options } : {}),
  }));

const refOf = (index: number) => `stage-${index + 1}`;

const cents = (price: number | null) =>
  price === null ? undefined : Math.round(price * 100);

const KIND: Record<
  SetupStage['kind'],
  (stage: SetupStage, currency: string) => Partial<SaveStepDto>
> = {
  help: () => ({ type: StepTypeDto.SERVICE, requiresStaffAction: true }),
  check: () => ({ type: StepTypeDto.CHECKPOINT, requiresStaffAction: true }),
  collect: (s) => ({
    type: StepTypeDto.COLLECTION,
    requiresStaffAction: true,
    notifyCustomerOnActivation: true,
    entitlementUnit: s.unit || s.name.toLowerCase(),
    entitlementFixed: s.count,
    preventDoubleRedemption: true,
    allowPartialRedemption: s.count > 1,
  }),
  // Runs on its own clock; staff can still end it sooner.
  wait: () => ({
    type: StepTypeDto.WAITING_PERIOD,
    trigger: StepTriggerDto.AUTOMATIC,
    requiresStaffAction: false,
  }),
  form: (s) => ({
    type: StepTypeDto.FORM,
    trigger: StepTriggerDto.MANUAL_CUSTOMER,
    requiresStaffAction: false,
    formConfig: { fields: fieldsOf(s.questions) },
  }),
  order: (s, currency) => ({
    type: StepTypeDto.ORDER,
    requiresStaffAction: true,
    orderMultiSelect: true,
    orderShowPrices: s.items.some((i) => i.price !== null),
    orderItems: s.items.map((item, i) => ({
      id: `item_${i + 1}`,
      name: item.name,
      price: cents(item.price) ?? 0,
      currency,
    })),
  }),
};

/** The stages of a service, ready to be saved. */
export const stepsOf = (
  service: SetupService,
  currency: string,
): SaveStepDto[] =>
  service.stages.map((s, i) => ({
    ref: refOf(i),
    name: s.name,
    trigger: StepTriggerDto.MANUAL_STAFF,
    isOptional: s.optional,
    requiresQrScan: s.scan,
    expectedDuration: s.minutes,
    customerInstruction: s.customer || undefined,
    staffInstruction: s.staff || undefined,
    locationDescription: s.where || undefined,
    allowedStaffRoles: s.who ? [s.who] : undefined,
    outcomeOptions: s.results.length ? s.results.map((r) => r.name) : undefined,
    ...KIND[s.kind](s, currency),
  }));

/** Results that lead somewhere other than the next stage. */
export const turnsOf = (service: SetupService): SaveTransitionDto[] =>
  service.stages.flatMap((s, i) =>
    s.results
      .filter((r) => r.to)
      .map((r) => ({
        from: refOf(i),
        to:
          r.to === 'end'
            ? null
            : refOf(service.stages.findIndex((x) => x.name === r.to)),
        condition: { outcome: r.name },
        label: r.name,
      })),
  );

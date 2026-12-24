/**
 * Stage drafts for the Journeys builder: build a draft from an API step,
 * switch its type, validate it, and turn it into the request body.
 * Pure functions, no React, so they are easy to test.
 */
import type {
  CustomerView,
  EntitlementRuleDraft,
  JourneyStep,
  NotificationRules,
  OrderItemDraft,
  StageDraft,
  StageDto,
  StageErrors,
  StageFormField,
  StageType,
  StageTypeConfig,
  StageTrigger,
  StageValidation,
} from '../types/journey';
import { STAGE_TRIGGERS } from '../types/journey';

export const FORMULA_PARTY = 'accompanyingGuests + 1';
export const FORMULA_UNLIMITED = 'unlimited';
export const FORMULA_CUSTOM = 'custom_quantity';
export const FORMULA_FORM_FIELD_PREFIX = 'formField:';

export const NAME_MAX = 120;
export const NOTIFICATION_TEMPLATE_MAX = 1024;

export const DEFAULT_CURRENCY = 'ZAR';

export const DEFAULT_NOTIFICATION_RULES: NotificationRules = {
  channelsEnabled: { webPush: true, email: true, whatsapp: true },
};

// ── Metadata shown in the inspector ─────────────────────────────────────────

/** The two stages every service has go by plain names, unless the owner renamed them. */
export function stageName(step: { type: string; name: string }): string {
  if (step.type === 'CHECK_OUT' && ['Check-Out', 'Completed', 'Completed Stage'].includes(step.name)) return 'Done';
  if (step.type === 'CHECK_IN' && ['Check-In', 'Booking Verification'].includes(step.name)) return 'Check the ticket';
  return step.name;
}

export const STAGE_TYPE_OPTIONS: { value: StageType; label: string; info: string }[] = [
  {
    value: 'CHECK_IN',
    label: 'Check the ticket on arrival',
    info: 'Someone scans the QR code on the ticket before the customer joins the line. Leave it out if they can go straight in.',
  },
  {
    value: 'CHECKPOINT',
    label: 'Checkpoint',
    info: 'A door or gate where someone checks the ticket, such as a VIP entrance.',
  },
  {
    value: 'SERVICE',
    label: 'Work with the customer',
    info: 'Your team does something: a consultation, a haircut, work on the car.',
  },
  {
    value: 'COLLECTION',
    label: 'Hand something over',
    info: 'The customer gets something: medicine, a meal, their keys. You can set how many.',
  },
  {
    value: 'PAYMENT',
    label: 'Payment',
    info: 'The customer pays here. Set a price, or let your team type the amount.',
  },
  {
    value: 'WAITING_PERIOD',
    label: 'Timed wait',
    info: 'A wait of a set length, such as a colour developing. The next stage starts when the time is up.',
  },
  {
    value: 'NOTIFICATION',
    label: 'Send a message',
    info: 'The customer gets a message and moves on by themselves.',
  },
  {
    value: 'FORM',
    label: 'Form',
    info: 'The customer answers your questions on their phone.',
  },
  {
    value: 'ORDER',
    label: 'Order from a list',
    info: 'The customer or your team picks items. The total is worked out for you.',
  },
];

/** Stages that are about reaching the customer, so a message is on from the start. */
const ASKS_CUSTOMER: StageType[] = ['NOTIFICATION', 'FORM', 'ORDER', 'PAYMENT'];

export const MESSAGE_IDEAS: { label: string; value: string }[] = [
  { label: 'Next stage', value: 'Hi {{customer_name}}, your visit is now at *{{step_name}}*.' },
  { label: 'Ready', value: 'Hi {{customer_name}}, it is ready. You can collect it at {{location}}.' },
  { label: 'Please come', value: 'Hi {{customer_name}}, please come to {{location}} for *{{step_name}}*.' },
];

/** What a stage message can fill in by itself. */
export const STAGE_DETAILS: Record<string, string> = {
  '{{customer_name}}': 'Customer name',
  '{{step_name}}': 'Stage',
  '{{business_name}}': 'Your business',
  '{{ticket_number}}': 'Ticket number',
  '{{eta_minutes}}': 'Minutes to wait',
  '{{location}}': 'Where to go',
};

// ── Drafts ──────────────────────────────────────────────────────────────────

function newItemId(): string {
  return Math.random().toString(36).slice(2, 11);
}

export function newOrderItem(currency: string): OrderItemDraft {
  return {
    id: newItemId(),
    name: '',
    category: 'Mains',
    price: '50',
    currency: currency || DEFAULT_CURRENCY,
    maxQty: '5',
    isAvailable: true,
  };
}

export function newFormField(partial?: Partial<StageFormField>): StageFormField {
  return {
    id: newItemId(),
    label: partial?.label ?? '',
    type: partial?.type ?? 'text',
    required: partial?.required ?? false,
    ...(partial?.placeholder ? { placeholder: partial.placeholder } : {}),
    ...(partial?.options ? { options: partial.options } : {}),
  };
}

export function parseFormFields(
  raw: Record<string, unknown> | null | undefined,
  cv?: CustomerView | null,
): StageFormField[] {
  const candidate =
    raw && Array.isArray((raw as { fields?: unknown }).fields)
      ? (raw as { fields: unknown[] }).fields
      : cv && Array.isArray(cv.fields)
        ? cv.fields
        : [];
  return candidate
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : newItemId(),
      label: typeof item.label === 'string' ? item.label : '',
      type: (typeof item.type === 'string' ? item.type : 'text') as StageFormField['type'],
      required: Boolean(item.required),
      ...(typeof item.placeholder === 'string' && item.placeholder ? { placeholder: item.placeholder } : {}),
      ...(Array.isArray(item.options)
        ? { options: item.options.map((o) => String(o).trim()).filter(Boolean) }
        : {}),
    }));
}

export function buildFormConfig(
  existing: Record<string, unknown> | null | undefined,
  fields: StageFormField[],
): Record<string, unknown> {
  return {
    ...(existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {}),
    fields,
  };
}

export function sampleMenu(currency: string): OrderItemDraft[] {
  const c = currency || DEFAULT_CURRENCY;
  const mk = (id: string, name: string, category: string, price: string): OrderItemDraft => ({
    id,
    name,
    category,
    price,
    currency: c,
    maxQty: '5',
    isAvailable: true,
  });
  return [
    mk('sample_1', 'Starters Plate', 'Starters', '35'),
    mk('sample_2', 'Main Meal Dish', 'Mains', '75'),
    mk('sample_3', 'Cold Beverage', 'Beverages', '25'),
  ];
}

export function defaultRuleFor(mode: EntitlementRuleDraft['mode'], prevUnits = '1'): EntitlementRuleDraft {
  const units = prevUnits || '1';
  switch (mode) {
    case 'fixed':
      return { mode, units };
    case 'party':
      return { mode };
    case 'formField':
      return { mode, field: 'portions', fallback: units };
    case 'custom':
      return { mode, formula: FORMULA_CUSTOM, fallback: units };
    case 'unlimited':
      return { mode };
  }
}

/** Fallback/fixed quantity held by a rule, if it has one. */
export function ruleUnits(rule: EntitlementRuleDraft): string {
  if (rule.mode === 'fixed') return rule.units;
  if (rule.mode === 'formField' || rule.mode === 'custom') return rule.fallback;
  return '';
}

export function ruleFromStep(step: JourneyStep): EntitlementRuleDraft {
  const formula = step.entitlementFormula || '';
  const fixed = step.entitlementFixed != null ? String(step.entitlementFixed) : '1';
  if (!formula) return { mode: 'fixed', units: fixed };
  if (formula === FORMULA_PARTY) return { mode: 'party' };
  if (formula === FORMULA_UNLIMITED) return { mode: 'unlimited' };
  if (formula.startsWith(FORMULA_FORM_FIELD_PREFIX)) {
    return { mode: 'formField', field: formula.slice(FORMULA_FORM_FIELD_PREFIX.length), fallback: fixed };
  }
  return { mode: 'custom', formula, fallback: fixed };
}

export function defaultConfig(type: StageType): StageTypeConfig {
  switch (type) {
    case 'COLLECTION':
      return { type, unit: '', rule: { mode: 'fixed', units: '1' }, allowPartialRedemption: false };
    case 'ORDER':
      return { type, items: [], multiSelect: true, showPrices: true, catalogId: '' };
    case 'FORM':
      return { type, formConfig: { fields: [] } };
    default:
      return { type } as StageTypeConfig;
  }
}

function configFromStep(step: JourneyStep): StageTypeConfig {
  switch (step.type) {
    case 'COLLECTION':
      return {
        type: 'COLLECTION',
        unit: step.entitlementUnit || '',
        rule: ruleFromStep(step),
        allowPartialRedemption: Boolean(step.allowPartialRedemption),
      };
    case 'ORDER':
      return {
        type: 'ORDER',
        items: (step.orderItems || []).map((i) => ({
          id: i.id || newItemId(),
          name: i.name || '',
          category: i.category || '',
          price: i.unitPrice ? String(i.unitPrice / 100) : '0',
          currency: i.currency || step.stepPriceCurrency || DEFAULT_CURRENCY,
          maxQty: String(i.maxQty || 5),
          isAvailable: i.isAvailable !== false,
        })),
        multiSelect: step.orderMultiSelect ?? true,
        showPrices: step.orderShowPrices ?? true,
        catalogId: step.orderCatalogId || '',
      };
    case 'FORM': {
      const fields = parseFormFields(step.formConfig, step.customerView);
      return { type: 'FORM', formConfig: buildFormConfig(step.formConfig, fields) };
    }
    default:
      return { type: step.type } as StageTypeConfig;
  }
}

const str = (n: number | null | undefined): string => (n == null ? '' : String(n));

function triggerOf(value: string | null | undefined): StageTrigger {
  return (STAGE_TRIGGERS as readonly string[]).includes(value || '')
    ? (value as StageTrigger)
    : 'MANUAL_STAFF';
}

function rulesOf(step: JourneyStep): NotificationRules {
  const saved = step.notificationRules;
  return {
    channelsEnabled: {
      ...DEFAULT_NOTIFICATION_RULES.channelsEnabled,
      // Channels saved while messages were off were never a choice.
      ...(step.notifyCustomerOnActivation ? saved?.channelsEnabled : {}),
    },
  };
}

function customerViewOf(step: JourneyStep): CustomerView {
  const cv = step.customerView || {};
  return {
    ...cv,
    title: cv.title || '',
    message: cv.message || '',
    locationHint: cv.locationHint || step.locationDescription || '',
    ctaLabel: cv.ctaLabel || '',
    ctaUrl: cv.ctaUrl || '',
    icon: cv.icon || '',
  };
}

export function emptyDraft(type: StageType = 'SERVICE'): StageDraft {
  return {
    name: '',
    description: '',
    isOptional: false,
    allowedStaffRoles: [],
    trigger: 'MANUAL_STAFF',
    outcomeOptions: [],
    customerInstruction: '',
    staffInstruction: '',
    floorNumber: '',
    roomNumber: '',
    expectedDuration: '',
    expiresAfterDays: '',
    expiresAfterHours: '',
    deferredByDays: '',
    deferredByHours: '',
    stepPrice: '',
    stepPriceCurrency: DEFAULT_CURRENCY,
    isPriceVariable: false,
    requiresQrScan: false,
    notifyCustomerOnActivation: ASKS_CUSTOMER.includes(type),
    notificationTemplate: '',
    notificationRules: DEFAULT_NOTIFICATION_RULES,
    customerView: customerViewOf({ type } as JourneyStep),
    config: defaultConfig(type),
  };
}

export function stageToDraft(step: JourneyStep): StageDraft {
  return {
    name: step.name,
    description: step.description || '',
    isOptional: Boolean(step.isOptional),
    allowedStaffRoles: step.allowedStaffRoles ?? [],
    trigger: triggerOf(step.trigger),
    outcomeOptions: step.outcomeOptions || [],
    customerInstruction: step.customerInstruction || '',
    staffInstruction: step.staffInstruction || '',
    floorNumber: str(step.floorNumber),
    roomNumber: step.roomNumber || '',
    expectedDuration: str(step.expectedDuration),
    expiresAfterDays: str(step.expiresAfterDays),
    expiresAfterHours: str(step.expiresAfterHours),
    deferredByDays: str(step.deferredByDays),
    deferredByHours: str(step.deferredByHours),
    stepPrice: step.stepPrice ? String(step.stepPrice / 100) : '',
    stepPriceCurrency: step.stepPriceCurrency || DEFAULT_CURRENCY,
    isPriceVariable: Boolean(step.isPriceVariable),
    requiresQrScan: Boolean(step.requiresQrScan),
    notifyCustomerOnActivation: Boolean(step.notifyCustomerOnActivation),
    notificationTemplate: step.notificationTemplate || '',
    notificationRules: rulesOf(step),
    customerView: customerViewOf(step),
    config: configFromStep(step),
  };
}

/** Switch the stage type; settings of the old type are dropped, shared ones stay. */
export function changeStageType(draft: StageDraft, type: StageType): StageDraft {
  if (draft.config.type === type) return draft;
  return {
    ...draft,
    config: defaultConfig(type),
    notifyCustomerOnActivation: draft.notifyCustomerOnActivation || ASKS_CUSTOMER.includes(type),
  };
}

// ── Validation ──────────────────────────────────────────────────────────────

type IntResult = { value: number | undefined; error?: string };

function parseInteger(raw: string, min: number, label: string): IntResult {
  const v = raw.trim();
  if (v === '') return { value: undefined };
  if (!/^-?\d+$/.test(v)) return { value: undefined, error: `${label} must be a whole number.` };
  const n = parseInt(v, 10);
  if (n < min) return { value: undefined, error: `${label} must be ${min} or more.` };
  return { value: n };
}

/** Major units ("35.50") to cents. Returns undefined for blank. */
function parseMoney(raw: string, label: string): { cents: number | undefined; error?: string } {
  const v = raw.trim();
  if (v === '') return { cents: undefined };
  if (!/^\d+(\.\d{1,2})?$/.test(v)) {
    return { cents: undefined, error: `${label} must be an amount like 12 or 12.50.` };
  }
  return { cents: Math.round(parseFloat(v) * 100) };
}

const webLink = (url: string) => (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);

function customerViewDto(cv: CustomerView, formFields?: StageFormField[]): CustomerView {
  const out: CustomerView = {};
  if (cv.title) out.title = cv.title;
  if (cv.message) out.message = cv.message;
  if (cv.locationHint) out.locationHint = cv.locationHint;
  if (cv.ctaLabel) out.ctaLabel = cv.ctaLabel;
  if (cv.ctaUrl?.trim()) out.ctaUrl = webLink(cv.ctaUrl);
  if (cv.icon) out.icon = cv.icon;
  if (formFields !== undefined) out.fields = formFields;
  return out;
}

/**
 * Check a draft and, if it is valid, build the request body. Errors are keyed
 * by field path so the inspector can show them next to the field.
 */
export function validateStageDraft(draft: StageDraft, stepOrder?: number): StageValidation {
  const errors: StageErrors = {};
  const dto: StageDto = {};

  const name = draft.name.trim();
  if (!name) errors.name = 'Stage name is required.';
  else if (name.length > NAME_MAX) errors.name = `Keep the name under ${NAME_MAX} characters.`;

  const num = (key: keyof StageDraft, min: number, label: string): number | undefined => {
    const r = parseInteger(String(draft[key]), min, label);
    if (r.error) errors[key] = r.error;
    return r.value;
  };
  const floorNumber = num('floorNumber', -20, 'Floor');
  const expectedDuration = num('expectedDuration', 0, 'Expected duration');
  const expiresAfterDays = num('expiresAfterDays', 0, 'Expiry (days)');
  // The API rejects an expiry of 0 hours.
  const expiresAfterHours = num('expiresAfterHours', 1, 'Expiry (hours)');
  const deferredByDays = num('deferredByDays', 0, 'Delay (days)');
  const deferredByHours = num('deferredByHours', 0, 'Delay (hours)');

  const price = parseMoney(draft.stepPrice, 'Price');
  if (price.error) errors.stepPrice = price.error;

  const outcomes = draft.outcomeOptions.map((o) => o.trim());
  if (outcomes.some((o) => !o)) errors.outcomeOptions = 'Outcomes cannot be empty.';
  else if (new Set(outcomes.map((o) => o.toLowerCase())).size !== outcomes.length) {
    errors.outcomeOptions = 'Outcomes must be unique.';
  }

  const { ctaLabel = '', ctaUrl = '' } = draft.customerView;
  if (ctaUrl.trim() && !URL.canParse(webLink(ctaUrl))) errors['customerView.ctaUrl'] = 'This is not a web address.';
  else if (Boolean(ctaLabel.trim()) !== Boolean(ctaUrl.trim())) {
    errors['customerView.ctaUrl'] = 'A button needs both a name and a web address.';
  }

  if (draft.notifyCustomerOnActivation) {
    const ch = draft.notificationRules.channelsEnabled;
    if (!ch.webPush && !ch.email && !ch.whatsapp) {
      errors['notification.channels'] = 'Choose at least one way to reach the customer.';
    }
    if (draft.notificationTemplate.length > NOTIFICATION_TEMPLATE_MAX) {
      errors['notification.template'] = `Keep the message under ${NOTIFICATION_TEMPLATE_MAX} characters.`;
    }
  }

  const cfg = draft.config;
  const typeDto: StageDto = {};
  switch (cfg.type) {
    case 'COLLECTION': {
      const rule = cfg.rule;
      let units: number | undefined;
      if (rule.mode === 'fixed' || rule.mode === 'formField' || rule.mode === 'custom') {
        const raw = ruleUnits(rule).trim() || '1';
        const r = parseInteger(raw, 1, rule.mode === 'fixed' ? 'Units per visit' : 'Fallback quantity');
        if (r.error) errors['config.units'] = r.error;
        units = r.value;
      }
      if (rule.mode === 'formField' && !rule.field.trim()) {
        errors['config.field'] = 'Enter the booking question this quantity comes from.';
      }
      if (rule.mode === 'custom' && !rule.formula.trim()) {
        errors['config.formula'] = 'The quantity expression is empty.';
      }
      typeDto.entitlementUnit = cfg.unit.trim() || undefined;
      typeDto.allowPartialRedemption = cfg.allowPartialRedemption;
      typeDto.preventDoubleRedemption = rule.mode !== 'unlimited';
      typeDto.entitlementFixed = units;
      typeDto.entitlementFormula =
        rule.mode === 'party'
          ? FORMULA_PARTY
          : rule.mode === 'unlimited'
            ? FORMULA_UNLIMITED
            : rule.mode === 'formField'
              ? `${FORMULA_FORM_FIELD_PREFIX}${rule.field.trim()}`
              : rule.mode === 'custom'
                ? rule.formula
                : undefined;
      break;
    }
    case 'ORDER': {
      typeDto.orderItems = cfg.items.map((item, i) => {
        if (!item.name.trim()) errors[`config.items.${i}.name`] = 'Name the item.';
        const p = parseMoney(item.price, 'Price');
        if (p.error) errors[`config.items.${i}.price`] = p.error;
        const q = parseInteger(item.maxQty.trim() || '1', 1, 'Max quantity');
        if (q.error) errors[`config.items.${i}.maxQty`] = q.error;
        return {
          id: item.id,
          name: item.name.trim(),
          category: item.category.trim() || undefined,
          unitPrice: p.cents ?? 0,
          currency: item.currency || DEFAULT_CURRENCY,
          maxQty: q.value ?? 1,
          isAvailable: item.isAvailable,
        };
      });
      typeDto.orderMultiSelect = cfg.multiSelect;
      typeDto.orderShowPrices = cfg.showPrices;
      typeDto.orderCatalogId = cfg.catalogId || undefined;
      break;
    }
    case 'FORM': {
      const fc = cfg.formConfig;
      if (fc != null && (typeof fc !== 'object' || Array.isArray(fc))) {
        errors['config.formConfig'] = 'The form definition is not valid.';
      } else {
        const fields = parseFormFields(fc).map((f) => ({ ...f, label: f.label.trim() }));
        if (fields.some((f) => !f.label)) {
          errors['config.formFields'] = 'Every form field needs a label, or remove empty fields.';
        }
        typeDto.formConfig = buildFormConfig(fc, fields);
      }
      break;
    }
    default:
      break;
  }

  if (Object.keys(errors).length > 0) return { ok: false, dto: null, errors };

  // null, not left out: an emptied field has to replace what was saved.
  Object.assign(dto, {
    name,
    description: draft.description || null,
    type: cfg.type,
    trigger: draft.trigger || undefined,
    isOptional: draft.isOptional,
    allowedStaffRoles: draft.allowedStaffRoles,
    outcomeOptions: outcomes,
    customerInstruction: draft.customerInstruction || null,
    staffInstruction: draft.staffInstruction || null,
    floorNumber: floorNumber ?? null,
    roomNumber: draft.roomNumber || null,
    stepPrice: price.cents ?? null,
    stepPriceCurrency: draft.stepPriceCurrency || undefined,
    isPriceVariable: draft.isPriceVariable,
    expiresAfterDays: expiresAfterDays ?? null,
    expiresAfterHours: expiresAfterHours ?? null,
    deferredByDays: deferredByDays ?? null,
    deferredByHours: deferredByHours ?? null,
    expectedDuration: expectedDuration ?? null,
    requiresQrScan: draft.requiresQrScan,
    notifyCustomerOnActivation: draft.notifyCustomerOnActivation,
    notificationTemplate: draft.notifyCustomerOnActivation
      ? draft.notificationTemplate || null
      : null,
    notificationRules: draft.notificationRules,
    locationDescription: draft.customerView.locationHint || null,
    customerView: customerViewDto(
      draft.customerView,
      cfg.type === 'FORM' ? parseFormFields(cfg.formConfig).map((f) => ({ ...f, label: f.label.trim() })) : undefined,
    ),
    ...typeDto,
  });
  if (stepOrder !== undefined) dto.stepOrder = stepOrder;
  Object.keys(dto).forEach((k) => dto[k] === undefined && delete dto[k]);
  return { ok: true, dto, errors: {} };
}

/** Validate the connection (arrow) form. */
export function validateEdgeForm(form: { label: string; conditionOutcome: string }): StageErrors {
  const errors: StageErrors = {};
  if (form.label.trim().length > 60) errors.label = 'Keep the label under 60 characters.';
  if (form.conditionOutcome.trim().length > 120) {
    errors.conditionOutcome = 'Keep the condition under 120 characters.';
  }
  return errors;
}

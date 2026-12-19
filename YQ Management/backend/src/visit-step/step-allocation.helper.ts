export interface AllocationTemplate {
  entitlementFixed?: number | null;
  entitlementFormula?: string | null;
}

export interface AllocationContext {
  accompanyingGuests?: number;
  metadata?: unknown;
  formResponses?: unknown;
}

function parsePositiveInt(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  if (typeof raw === 'string') {
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return null;
}

/** Resolves stage entitlement quantity from fixed defaults, guest count, or intake form fields. */
export function resolveStageAllocation(
  template: AllocationTemplate | null | undefined,
  context?: AllocationContext | null,
): number | null {
  if (!template) return null;
  if (template.entitlementFormula === 'unlimited') return null;

  const allocated = template.entitlementFixed ?? null;
  const meta =
    context?.metadata && typeof context.metadata === 'object'
      ? (context.metadata as Record<string, unknown>)
      : {};
  const forms =
    context?.formResponses && typeof context.formResponses === 'object'
      ? (context.formResponses as Record<string, unknown>)
      : {};

  if (template.entitlementFormula === 'accompanyingGuests + 1') {
    return (context?.accompanyingGuests || 0) + 1;
  }

  if (
    template.entitlementFormula?.startsWith('formField:') ||
    template.entitlementFormula?.startsWith('field_')
  ) {
    const fieldKey = template.entitlementFormula
      .replace('formField:', '')
      .trim();
    const stripped = fieldKey.replace('field_', '');
    let rawVal =
      forms[fieldKey] ??
      meta[fieldKey] ??
      forms[`field_${fieldKey}`] ??
      meta[`field_${fieldKey}`] ??
      forms[stripped] ??
      meta[stripped];

    if (rawVal === undefined) {
      const lowerKey = fieldKey.toLowerCase();
      for (const [k, v] of Object.entries({ ...meta, ...forms })) {
        const lower = k.toLowerCase();
        if (lower === lowerKey || lower.includes(lowerKey)) {
          rawVal = v;
          break;
        }
      }
    }

    if (rawVal === undefined) {
      rawVal =
        forms.quantity ??
        forms.mealCount ??
        forms.plates ??
        forms.meals ??
        forms.count ??
        meta.quantity ??
        meta.mealCount ??
        meta.plates;
    }

    return parsePositiveInt(rawVal) ?? template.entitlementFixed ?? 1;
  }

  if (
    template.entitlementFormula === 'custom_quantity' ||
    template.entitlementFormula?.startsWith('metadata.')
  ) {
    const customQty =
      meta.quantity ??
      meta.mealCount ??
      meta.plates ??
      meta.units ??
      forms.quantity ??
      forms.mealCount ??
      forms.plates;
    return parsePositiveInt(customQty) ?? template.entitlementFixed ?? 1;
  }

  return allocated;
}

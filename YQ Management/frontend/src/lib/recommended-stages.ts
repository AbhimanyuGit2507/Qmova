import { resolveCanonicalIndustry, type CanonicalIndustryId } from '@yq/shared';

interface CatalogService {
  name: string;
  /** Stages this service goes through; left out when it is one stop. */
  stages?: string[];
}

export interface StageCatalogIndustry {
  key: string;
  name: string;
  subTypes: {
    key: string;
    name: string;
    flowTemplateKey: string;
    services?: CatalogService[];
    /** The usual stages for a service the owner names themselves. */
    stages?: string[];
  }[];
}

export interface RecommendableTemplate {
  key: string;
  businessTypes?: string[];
  steps: { name: string }[];
}

export interface RecommendedStages {
  templateKey: string;
  /** Stages to tick. Left out: all of them. */
  stages?: string[];
  /** Why it is recommended, in the owner's words. */
  reason: string;
}

/** Words that say nothing about the trade: a nursing home is not a home shop. */
const VAGUE = new Set(['home', 'office', 'enterprise', 'medical', 'health']);

/** For typed names none of the templates' own words cover, e.g. "Smile Dental". */
const TEMPLATE_OF_INDUSTRY: Partial<Record<CanonicalIndustryId, string>> = {
  healthcare: 'healthcare',
  restaurant: 'food_and_beverage',
  salon: 'beauty_and_wellness',
  events: 'events_and_invitations',
  retail: 'retail_and_commerce',
};

const plain = (text?: string | null) =>
  ` ${(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, ' ').trim()} `;

/** The template whose own words are in `text`; the longest match wins, a tie is no match. */
function templateByWords(text: string, templates: RecommendableTemplate[]): string | undefined {
  const words = plain(text);
  let best = 0;
  let found: string[] = [];
  for (const { key, businessTypes = [] } of templates) {
    for (const type of businessTypes) {
      const word = plain(type).trim();
      if (!word || VAGUE.has(word) || word.length < best) continue;
      if (!words.includes(` ${word} `) && !words.includes(` ${word}s `)) continue;
      found = word.length > best ? [key] : [...found, key];
      best = word.length;
    }
  }
  return new Set(found).size === 1 ? found[0] : undefined;
}

/**
 * The ready-made stages that fit a service, from the kind of business first and
 * the service's name second. Null when it is not clear: no recommendation is
 * better than a wrong one.
 */
export function recommendStages({
  businessType,
  serviceName,
  catalog,
  templates,
}: {
  businessType?: string | null;
  serviceName: string;
  catalog: StageCatalogIndustry[];
  templates: RecommendableTemplate[];
}): RecommendedStages | null {
  const subTypes = catalog.flatMap((industry) => industry.subTypes);
  const service = plain(serviceName);
  const named = (types: typeof subTypes) =>
    types.flatMap((t) => (t.services ?? []).filter((s) => plain(s.name) === service).map((s) => ({ ...s, type: t })));

  const recommend = (templateKey: string, reason: string, stages?: string[]): RecommendedStages | null => {
    const template = templates.find((t) => t.key === templateKey);
    if (!template) return null;
    const known = stages?.filter((name) => template.steps.some((s) => s.name === name));
    return { templateKey, reason, ...(known?.length ? { stages: known } : {}) };
  };

  // Chosen from the list at sign-up or in settings.
  const own = subTypes.find((t) => t.key === businessType);
  if (own) {
    return recommend(own.flowTemplateKey, `Fits your business: ${own.name}`, named([own])[0]?.stages ?? own.stages);
  }

  // "Other" within an industry is saved as the industry, or as what they typed.
  const industry = catalog.find((i) => i.key === businessType);
  const typed = businessType && !['general', 'general_service', 'other'].includes(businessType) ? businessType : '';
  const templateKey =
    industry?.subTypes[0]?.flowTemplateKey ??
    (typed &&
      (templateByWords(typed, templates) ?? TEMPLATE_OF_INDUSTRY[resolveCanonicalIndustry(typed).id]));
  if (templateKey) {
    const same = named(subTypes.filter((t) => t.flowTemplateKey === templateKey));
    return recommend(templateKey, `Fits your business: ${industry?.name ?? typed.replace(/_/g, ' ')}`, same[0]?.stages);
  }

  // The business has not said what it does; the service may.
  const matches = named(subTypes);
  const keys = new Set(matches.map((m) => m.type.flowTemplateKey));
  const byName = keys.size === 1 ? [...keys][0] : keys.size === 0 ? templateByWords(serviceName, templates) : undefined;
  return byName ? recommend(byName, `Fits a service called ${serviceName.trim()}`, matches[0]?.stages) : null;
}

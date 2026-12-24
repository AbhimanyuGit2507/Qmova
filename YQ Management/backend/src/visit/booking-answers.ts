import type { PrismaClient } from '@prisma/client';

type Labels = Record<string, string>;
export type BookingAnswer = { question: string; answer: string };

const listOf = (raw: unknown): Record<string, unknown>[] => {
  if (Array.isArray(raw)) return raw.filter((f) => f && typeof f === 'object');
  if (!raw || typeof raw !== 'object') return [];
  const { customFields, fields } = raw as Record<string, unknown>;
  return listOf(customFields ?? fields ?? null);
};

/** The words of each question by its id, from any of the places questions are kept. */
export function questionLabels(...sources: unknown[]): Labels {
  const labels: Labels = {};
  for (const field of sources.flatMap(listOf)) {
    const { id, label } = field;
    if (typeof id === 'string' && typeof label === 'string' && label.trim())
      labels[id] = label.trim();
  }
  return labels;
}

/** The questions a booking for this service can ask: the business's own, the service's and the line's. */
export async function bookingQuestions(
  db: Pick<PrismaClient, 'tenant'>,
  tenantId: string,
  ...configs: unknown[]
): Promise<Labels> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { customerExperience: true },
  });
  const experience = (tenant?.customerExperience ?? {}) as Record<
    string,
    unknown
  >;
  return questionLabels(experience.globalIntakeForm, ...configs);
}

const asKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]/g, '_');
/** Copies of an answer the booking page adds for the stage rules, not questions of their own. */
const COPIES = new Set(['dob', 'dateOfBirth', 'date_of_birth', 'age']);

/** Ids made for a question, which say nothing to a person. */
const NAMELESS = /^((q|field)_\d+.*|(?=.*\d)[a-z0-9]{8,11})$/;

const asText = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(', ');
  if (typeof value === 'string' || typeof value === 'number')
    return String(value).trim();
  return '';
};

const fromKey = (key: string) => {
  if (key.includes(' ')) return key;
  const words = key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What the customer answered, each once, under the question as they read it. */
export function bookingAnswers(
  responses: unknown,
  labels: Labels,
): BookingAnswer[] {
  if (!responses || typeof responses !== 'object') return [];
  const given = responses as Record<string, unknown>;
  const answers: BookingAnswer[] = [];
  const copies = new Set<string>();
  const add = (question: string, value: unknown) => {
    const answer = asText(value);
    if (answer) answers.push({ question, answer });
  };

  for (const [id, question] of Object.entries(labels)) {
    if (!(id in given)) continue;
    add(question, given[id]);
    copies.add(id).add(question).add(asKey(question));
  }
  // Whatever is left was asked before and has since left the settings.
  const nameless: unknown[] = [];
  for (const [key, value] of Object.entries(given)) {
    if (copies.has(key)) continue;
    if (NAMELESS.test(key)) {
      nameless.push(value);
      continue;
    }
    if (
      COPIES.has(key) &&
      answers.some(({ answer }) => answer === asText(value))
    )
      continue;
    if (asKey(key) !== key) copies.add(asKey(key));
    add(fromKey(key), value);
  }
  for (const value of nameless) {
    if (!answers.some(({ answer }) => answer === asText(value)))
      add('A question you have since removed', value);
  }
  return answers;
}

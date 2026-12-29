/**
 * The exact shape of an answer. Models that support it can then leave nothing
 * out, which matters most for the smaller ones.
 */
import { QUESTION_KINDS, STAGE_KINDS } from '@yq/shared';

const text = { type: 'string' };
const whole = { type: 'integer' };
const yes = { type: 'boolean' };
const money = { type: ['number', 'null'] };
const oneOf = (values: readonly string[]) => ({
  type: 'string',
  enum: [...values],
});
const list = (items: object) => ({ type: 'array', items });
const object = (properties: Record<string, object>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const maybe = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });

const questions = list(
  object({
    ask: text,
    kind: oneOf(QUESTION_KINDS),
    options: list(text),
    must: yes,
  }),
);

const stage = object({
  name: text,
  kind: oneOf(STAGE_KINDS),
  customer: text,
  staff: text,
  who: text,
  where: text,
  minutes: whole,
  count: whole,
  unit: text,
  scan: yes,
  optional: yes,
  results: list(object({ name: text, to: text })),
  questions,
  items: list(object({ name: text, price: money })),
});

const service = object({
  name: text,
  about: text,
  minutes: whole,
  price: money,
  book: yes,
  walkIn: yes,
  party: yes,
  spots: whole,
  questions,
  stages: list(stage),
});

const days = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const SETUP_SCHEMA = object({
  plan: maybe(
    object({
      businessType: text,
      summary: text,
      services: list(service),
      pay: oneOf(['none', 'arrival', 'end']),
      seating: maybe(
        object({
          title: text,
          date: { type: ['string', 'null'] },
          kind: oneOf(['wedding', 'conference', 'exam', 'travel']),
          findBy: oneOf(['name', 'number', 'code']),
          tables: whole,
          seatsPerTable: whole,
          replies: { type: 'boolean' },
          meals: list(text),
        }),
      ),
      welcome: object({ title: text, message: text }),
      hours: maybe(
        object(
          Object.fromEntries(
            days.map((d) => [d, { type: ['string', 'null'] }]),
          ),
        ),
      ),
    }),
  ),
  reply: text,
  unchanged: text,
  question: text,
  ideas: list(text),
});

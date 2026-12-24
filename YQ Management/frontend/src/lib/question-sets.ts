import type { CanonicalIndustryId } from '@yq/shared';

export interface SavedQuestion {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
}

/** Ways a customer can answer, in the words an owner would use. */
export const ANSWER_TYPES: { id: string; label: string }[] = [
  { id: 'text', label: 'A few words' },
  { id: 'textarea', label: 'A longer answer' },
  { id: 'dropdown', label: 'Pick one from a list' },
  { id: 'multiselect', label: 'Pick one or more' },
  { id: 'checkbox', label: 'Tick to agree' },
  { id: 'number', label: 'A number' },
  { id: 'date', label: 'A date' },
  { id: 'phone', label: 'A phone number' },
  { id: 'email', label: 'An email address' },
  { id: 'rating', label: '1 to 5 stars' },
];

export const hasChoices = (type?: string) =>
  type === 'dropdown' || type === 'select' || type === 'radio' || type === 'multiselect';

/** Why a question cannot be shown to customers yet, or null when it can. */
export function questionProblem(q: { label?: string; type?: string; options?: string[] }): string | null {
  if (!q.label?.trim()) return 'Write the question.';
  if (hasChoices(q.type) && (q.options ?? []).filter((o) => o.trim()).length < 2) return 'Give at least two choices.';
  return null;
}

type Suggestion = Omit<SavedQuestion, 'id'>;

/** Questions that save a receptionist from asking, per kind of business. */
const BOOKING_QUESTIONS: Record<CanonicalIndustryId, Suggestion[]> = {
  healthcare: [
    { label: 'What would you like help with today?', type: 'textarea', required: true },
    { label: 'Any allergies or medicine we should know about?', type: 'textarea' },
    { label: 'Medical aid name and number (leave empty if you pay yourself)', type: 'text' },
  ],
  salon: [
    { label: 'What would you like done?', type: 'text', required: true },
    { label: 'Any allergies or a sensitive scalp?', type: 'text' },
    { label: 'Is there someone you usually see?', type: 'text' },
  ],
  repair: [
    { label: 'Registration number', type: 'text', required: true },
    { label: 'Make and model', type: 'text', required: true },
    { label: 'Kilometres on the clock', type: 'number' },
    { label: 'What is wrong, or what work do you need?', type: 'textarea' },
  ],
  restaurant: [
    { label: 'How many people?', type: 'number', required: true },
    { label: 'Where would you like to sit?', type: 'dropdown', options: ['Inside', 'Outside', 'Anywhere'] },
    { label: 'Any allergies?', type: 'text' },
  ],
  banking: [
    { label: 'What do you need help with?', type: 'textarea', required: true },
    { label: 'I have my ID or passport with me', type: 'checkbox' },
  ],
  events: [
    { label: 'How many people are with you?', type: 'number' },
    { label: 'Does anyone need step-free access?', type: 'dropdown', options: ['No', 'Yes'] },
  ],
  retail: [
    { label: 'What are you looking for?', type: 'text' },
    { label: 'Order number, if you are collecting', type: 'text' },
  ],
  general: [{ label: 'What is your visit about?', type: 'textarea', required: true }],
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The suggestions this business has not added yet. */
export const suggestedQuestions = (industry: CanonicalIndustryId, have: { label: string }[]): Suggestion[] =>
  BOOKING_QUESTIONS[industry].filter((s) => !have.some((q) => same(q.label, s.label)));

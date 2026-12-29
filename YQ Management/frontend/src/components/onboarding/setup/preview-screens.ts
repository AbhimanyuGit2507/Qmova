import { finderWords, type SetupPlan, type SetupQuestion, type SetupStage } from '@yq/shared';

/** What a customer sees on their phone, one screen after the other. */
export type PreviewScreen =
  | { kind: 'seat' | 'choose' | 'ticket' | 'pay' | 'thanks'; name: string }
  | { kind: 'questions'; name: string; questions: SetupQuestion[] }
  | { kind: 'stage'; name: string; stage: SetupStage; index: number };

export function screensOf(plan: SetupPlan, service: number): PreviewScreen[] {
  const s = plan.services[service] ?? plan.services[0];
  if (!s) return [];
  const questions: SetupQuestion[] = [
    ...(s.party ? [{ ask: 'How many people are coming?', kind: 'number' as const, options: [], must: true }] : []),
    ...s.questions.filter((q) => q.ask.trim()),
  ];
  return [
    ...(plan.seating ? [{ kind: 'seat' as const, name: `Find your ${finderWords(plan.seating.kind).spot.toLowerCase()}` }] : []),
    { kind: 'choose', name: 'Choosing a service' },
    ...(questions.length ? [{ kind: 'questions' as const, name: 'Your questions', questions }] : []),
    ...(plan.pay === 'arrival' ? [{ kind: 'pay' as const, name: 'Paying' }] : []),
    { kind: 'ticket', name: 'In the line' },
    ...s.stages.map((stage, index) => ({ kind: 'stage' as const, name: stage.name || `Step ${index + 1}`, stage, index })),
    ...(plan.pay === 'end' ? [{ kind: 'pay' as const, name: 'Paying' }] : []),
    { kind: 'thanks', name: 'Done' },
  ];
}

export interface BookingAnswer {
  question: string;
  answer: string;
}

/** What the customer answered when they booked, question by question. */
export function BookingAnswers({ answers }: { answers: BookingAnswer[] }) {
  return (
    <dl className="flex flex-col gap-2 rounded-lg bg-surface-container-low px-3 py-2.5 text-sm">
      {answers.map(({ question, answer }) => (
        <div key={question + answer}>
          <dt className="text-xs text-on-surface-variant">{question}</dt>
          <dd className="whitespace-pre-wrap break-words font-medium text-on-surface">{answer}</dd>
        </div>
      ))}
    </dl>
  );
}

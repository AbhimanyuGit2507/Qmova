import { useQuery } from '@tanstack/react-query';
import { BookingAnswers, type BookingAnswer } from '@/components/visit-sheet/BookingAnswers';
import { fetchApi } from '@/lib/api';

/** What the customer told the business when they booked, for the person who helps them. */
export function DeskAnswers({ visitId }: { visitId: string }) {
  const { data } = useQuery({
    queryKey: ['visit-detail', visitId],
    queryFn: () => fetchApi<{ answers?: BookingAnswer[] }>(`/visits/${visitId}`),
    staleTime: 10_000,
  });
  if (!data?.answers?.length) return null;
  return (
    <section aria-label="Their answers">
      <h3 className="mb-1.5 text-body-sm font-semibold">Their answers</h3>
      <BookingAnswers answers={data.answers} />
    </section>
  );
}

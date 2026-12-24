import Link from 'next/link';
import { Field, Input } from '../../ui';
import { QuestionsEditor } from '../QuestionsEditor';
import { SwitchRow } from '../SwitchRow';
import type { TabProps } from './form';

/** What a customer is asked once the visit is done. */
export function AfterVisitTab({
  form,
  setForm,
  setExperience,
  showProblems,
}: Omit<TabProps, 'tenant'> & { showProblems: boolean }) {
  const { questions } = form.experience.feedback;

  return (
    <SwitchRow
      label="Ask customers to rate their visit"
      hint="Everyone gets the same question, 1 to 5 stars, in the thank-you message and on their ticket page. You get a private alert in the inbox when a score is 3 or lower."
      checked={form.askForRating}
      onChange={(askForRating) => setForm({ askForRating })}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label="Google review link (optional)"
          hint={
            <>
              In Google, open your business profile, choose &ldquo;Ask for reviews&rdquo; and copy the link. Branches
              with their own page are set under{' '}
              <Link href="/dashboard/settings/integrations?tab=google" className="font-medium text-info underline">
                Google
              </Link>
              .
            </>
          }
        >
          <Input
            type="url"
            value={form.googleReviewUrl}
            onChange={(e) => setForm({ googleReviewUrl: e.target.value })}
            placeholder="https://g.page/r/..."
          />
        </Field>
        <Field
          label="Alert me when someone waited longer than (minutes)"
          hint="A private note in your inbox after the visit."
        >
          <Input
            type="number"
            min={1}
            max={240}
            value={form.longWaitMins || ''}
            onChange={(e) => setForm({ longWaitMins: Number(e.target.value) })}
            className="sm:max-w-32"
          />
        </Field>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">Extra questions</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Shown on the ticket page after they choose the stars. A box for comments is always there.
          </p>
        </div>
        <QuestionsEditor
          questions={questions}
          onChange={(next) => setExperience({ feedback: { questions: next } })}
          showProblems={showProblems}
          empty="No extra questions. Most customers answer when it is only the stars."
        />
      </div>
    </SwitchRow>
  );
}

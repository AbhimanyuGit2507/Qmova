import * as React from 'react';
import { ArrowUp, Undo2 } from 'lucide-react';
import { SETUP_LIMITS } from '@yq/shared';
import { Button, Notice } from '@/components/ui';

interface Props {
  reply: string;
  question: string;
  ideas: string[];
  changes: string[];
  canUndo: boolean;
  onUndo: () => void;
  busy: boolean;
  error?: string;
  /** Resolves to true when the change was made. */
  onAsk: (message: string) => Promise<boolean>;
}

/** Ask for a change in plain words, see what it did, take it back. */
export function CopilotPanel({ reply, question, ideas, changes, canUndo, onUndo, busy, error, onAsk }: Props) {
  const [words, setWords] = React.useState('');
  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    if (await onAsk(message.trim())) setWords('');
  };
  return (
    <section aria-label="Copilot" className="flex flex-col gap-4 rounded-[24px] bg-[#FFF7DC] p-5">
      <div aria-live="polite" className="flex flex-col gap-3">
        {busy ? (
          <p className="text-[16px] font-medium text-[#0E1733]">Copilot is changing your set-up…</p>
        ) : (
          <>
            {reply && <p className="text-[16px] leading-relaxed text-[#0E1733]">{reply}</p>}
            {question && <p className="text-[16px] font-semibold leading-relaxed text-[#0E1733]">{question}</p>}
          </>
        )}
        {!busy && changes.length > 0 && (
          <div className="rounded-2xl bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#0E1733]">What changed</h2>
            <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-[15px] text-[#0E1733]">
              {changes.slice(0, 8).map((c) => (
                <li key={c}>{c}</li>
              ))}
              {changes.length > 8 && <li>and {changes.length - 8} more</li>}
            </ul>
          </div>
        )}
        {!busy && canUndo && (
          <Button type="button" variant="outline" size="lg" className="w-fit" onClick={onUndo}>
            <Undo2 className="size-4" aria-hidden /> Undo this change
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(words);
        }}
        className="flex items-end gap-2 rounded-[18px] border border-[#0E1733] bg-white p-1.5 focus-within:ring-3 focus-within:ring-[#FFC629]"
      >
        <label htmlFor="onb-change" className="sr-only">
          What should Copilot change?
        </label>
        <textarea
          id="onb-change"
          rows={2}
          value={words}
          maxLength={SETUP_LIMITS.message}
          onChange={(e) => setWords(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(words);
            }
          }}
          placeholder={question ? 'Answer, or ask for a change' : 'Tell Copilot what to change'}
          className="min-w-0 flex-1 resize-none border-0 bg-transparent px-3 py-2 text-[16px] leading-snug text-[#0E1733] placeholder:text-[#5F6B8C] focus:outline-none"
        />
        <Button
          type="submit"
          size="icon-lg"
          loading={busy}
          disabled={!words.trim()}
          aria-label="Ask Copilot"
          className="rounded-[13px] border-0 bg-[#0E1733] text-white hover:bg-[#14245C]"
        >
          <ArrowUp className="size-5" aria-hidden />
        </Button>
      </form>
      {ideas.length > 0 && !busy && (
        <div className="flex flex-wrap gap-2">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => void send(idea)}
              className="min-h-11 cursor-pointer rounded-full border border-[#E2C66A] bg-white px-4 py-1.5 text-left text-[15px] font-medium text-[#0E1733] transition-colors hover:border-[#0E1733] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]"
            >
              {idea}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

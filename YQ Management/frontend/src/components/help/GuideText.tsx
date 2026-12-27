import { guideParts } from '@/content/help/guides';

/** Guide text with the words from the screen set in bold. */
export function GuideText({ children, strong }: { children: string; strong: string }) {
  return (
    <>
      {guideParts(children).map((part, i) =>
        part.label ? (
          <strong key={i} className={strong}>
            {part.text}
          </strong>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

import React from 'react';

const LINK = /(https?:\/\/[^\s]+)/g;
const BOLD = /\*([^*\n]+)\*/g;

/** A WhatsApp message with its links and *bold* words. */
export function ChatText({ children }: { children: string }) {
  return (
    <>
      {children.split(LINK).map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-medium underline underline-offset-2 hover:opacity-80"
          >
            {part}
          </a>
        ) : (
          <React.Fragment key={i}>
            {part.split(BOLD).map((word, j) => (j % 2 === 1 ? <strong key={j}>{word}</strong> : word))}
          </React.Fragment>
        ),
      )}
    </>
  );
}

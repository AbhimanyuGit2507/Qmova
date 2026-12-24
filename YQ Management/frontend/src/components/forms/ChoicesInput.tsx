import * as React from 'react';
import { Input } from '../ui';

const parse = (text: string) =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

type Props = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  choices?: string[];
  onChoices: (next: string[]) => void;
};

/** A comma-separated list. Keeps what is typed, so the comma survives until the next word. */
export function ChoicesInput({ choices = [], onChoices, ...rest }: Props) {
  const [text, setText] = React.useState(() => choices.join(', '));
  if (parse(text).join('\n') !== choices.join('\n')) setText(choices.join(', '));

  return (
    <Input
      {...rest}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChoices(parse(e.target.value));
      }}
    />
  );
}

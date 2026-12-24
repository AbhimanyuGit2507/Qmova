import * as React from 'react';
import { Input } from '@/components/ui';

/** A time box that passes the time on once you leave it, not at every key. */
export function TimeField({
  value,
  onCommit,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [typed, setTyped] = React.useState<string | null>(null);
  return (
    <Input
      {...props}
      type="time"
      value={typed ?? value}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={() => {
        if (typed && typed !== value) onCommit(typed);
        setTyped(null);
      }}
    />
  );
}

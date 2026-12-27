import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/** The logo and name of the business. A wide logo has the name in it already. */
export function BusinessMark({ name, logoUrl }: { name: string; logoUrl: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const [wide, setWide] = useState(false);
  const shown = broken !== logoUrl;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {shown && (
        <Image
          src={logoUrl}
          alt={wide ? name : ''}
          width={160}
          height={32}
          unoptimized
          onLoad={(e) => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 2.2)}
          onError={() => setBroken(logoUrl)}
          // Most logos are made for a light background.
          className={cn('h-8 w-auto shrink-0 rounded object-contain dark:bg-white dark:p-0.5', wide ? 'max-w-40' : 'max-w-16')}
        />
      )}
      {(!shown || !wide) && <span className="truncate text-sm font-semibold text-on-surface">{name}</span>}
    </span>
  );
}

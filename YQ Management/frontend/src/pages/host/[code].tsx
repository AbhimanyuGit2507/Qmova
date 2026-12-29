import { useSyncExternalStore } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { SeatingEditor } from '@/components/seating/SeatingEditor';
import { Notice, Spinner } from '@/components/ui';

const listen = (change: () => void) => {
  window.addEventListener('hashchange', change);
  return () => window.removeEventListener('hashchange', change);
};

/**
 * The couple or the organiser look after their own guest list. The key is
 * behind the # of the address, so it is never sent along with the page.
 */
export default function HostPage() {
  const router = useRouter();
  const code = typeof router.query.code === 'string' ? router.query.code : null;
  const key = useSyncExternalStore(
    listen,
    () => window.location.hash.slice(1),
    () => null,
  );
  return (
    <div className="min-h-dvh bg-canvas text-on-surface">
      <Head>
        <title>Your guest list</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {code && key ? (
          <SeatingEditor key={key} id={code} hostKey={key} />
        ) : key === '' ? (
          <Notice tone="info" title="This link is not complete">
            Open the whole link you were sent, or ask for it again.
          </Notice>
        ) : (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        )}
      </main>
    </div>
  );
}

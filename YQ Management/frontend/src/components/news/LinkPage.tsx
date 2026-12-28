import Head from 'next/head';

/** The small page behind a link in an email: one question, one button. Never in a search engine. */
export function LinkPage({
  title,
  business,
  logoUrl,
  color,
  children,
}: {
  title: string;
  business?: string;
  logoUrl?: string | null;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-5 py-10 text-on-surface">
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="h-1.5 bg-primary" style={color ? { backgroundColor: color } : undefined} />
        <div className="space-y-4 p-6 sm:p-8">
          {business && (
            <div className="flex items-center gap-3">
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- the business's own address
                <img
                  src={logoUrl}
                  alt=""
                  className="size-10 rounded-lg object-contain"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              )}
              <p className="text-sm font-medium text-on-surface-variant">{business}</p>
            </div>
          )}
          {children}
        </div>
      </div>
    </main>
  );
}

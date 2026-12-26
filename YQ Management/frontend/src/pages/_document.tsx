import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head>
        <link key="portal-manifest" rel="manifest" href="/api/manifest" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#F6F8FC" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#090E20" media="(prefers-color-scheme: dark)" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme:dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}catch(e){}})();`,
          }}
        />
        {/* TVs and tablets with a browser from before 2022: see scripts/old-screens. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(!('CSSLayerBlockRule' in window)||!window.structuredClone||!Object.hasOwn){document.write('<script src="/old-screens.js"><\\/script>')}`,
          }}
        />
      </Head>
      <body className="antialiased bg-canvas text-on-surface font-body-md selection:bg-primary/15 selection:text-primary">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

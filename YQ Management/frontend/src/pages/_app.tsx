import "@/styles/globals.css";
import type { AppProps } from "next/app";
import Head from "next/head";
import { Plus_Jakarta_Sans, Geist, Geist_Mono, Instrument_Serif, Newsreader, Inter } from "next/font/google";
import { AppProviders } from "../components/AppProviders";
import type { NextPage } from "next";
import type { ReactElement, ReactNode } from "react";

// Fonts are fetched at build time and served from our own domain, so pages
// no longer wait on fonts.googleapis.com. The family names are exposed as CSS
// variables on :root (a plain wrapper class would miss modals and portals).
// Only the two faces every page opens with are fetched up front.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });
const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["italic", "normal"], display: "swap", preload: false });
const newsreader = Newsreader({ subsets: ["latin"], style: ["italic"], display: "swap", preload: false });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });

export type NextPageWithLayout<P = object, IP = P> = NextPage<P, IP> & {
  getLayout?: (page: ReactElement) => ReactNode;
};

type AppPropsWithLayout = AppProps & {
  Component: NextPageWithLayout;
};

export default function App({ Component, pageProps }: AppPropsWithLayout) {
  const getLayout = Component.getLayout ?? ((page) => page);

  return (
    <>
      <Head>
        {/* Pages of a business replace it with its own logo. */}
        <link key="touch-icon" rel="apple-touch-icon" href="/icons/icon-192.png" />
      </Head>
      <style jsx global>{`
        :root {
          --font-jakarta: ${jakarta.style.fontFamily};
          --font-geist: ${geist.style.fontFamily};
          --font-instrument-serif: ${instrumentSerif.style.fontFamily};
          --font-newsreader: ${newsreader.style.fontFamily};
          --font-inter: ${inter.style.fontFamily};
          --font-geist-mono: ${geistMono.style.fontFamily};
        }
      `}</style>
      <AppProviders>
        {getLayout(<Component {...pageProps} />)}
      </AppProviders>
    </>
  );
}

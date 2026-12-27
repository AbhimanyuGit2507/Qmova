import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import SiteShell from "@/components/landing/SiteShell";
import { FinalCta } from "@/components/landing/site/Blocks";
import { MOODS, type Mood } from "@/components/landing/site/moods";
import { INDUSTRY_PACKS } from "@/content/industries";
import { findKinds, type Trade } from "@/content/industries/find";

const MOOD_KEY: Record<string, keyof typeof MOODS> = { "repair-shops": "repairShops" };
const moodOf = (slug: string): Mood => MOODS[MOOD_KEY[slug] ?? (slug as keyof typeof MOODS)];

export default function IndustriesPage({ trades }: { trades: Trade[] }) {
  const [text, setText] = useState("");
  const found = findKinds(trades, text);
  const count = found.reduce((n, t) => n + t.kinds.length, 0);

  return (
    <SiteShell
      title="Queue and booking software by type of business | Qmova"
      description="Find your kind of business and see the steps of one visit, from clinics and salons to banks, workshops and events. Easy to change."
      breadcrumbs={[
        { name: "Home", url: "/" },
        { name: "Industries", url: "/for" },
      ]}
      clearNav
    >
      <section className="qi-ground-night qi-grain relative pt-36 pb-14">
        <div className="qm-container relative z-10">
          <h1 className="qh-display qh-h2 max-w-[18ch] text-white">Find your kind of business.</h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-white/80 max-w-[56ch]">
            See the steps of a typical visit. You start from a ready-made setup for your trade, then rename, drop or add steps.
          </p>
          <div className="relative mt-8 max-w-[460px]">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#45506E]" aria-hidden="true" />
            <input
              type="search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Pharmacy, barber, X-ray"
              aria-label="Search for your kind of business"
              className="w-full h-14 rounded-2xl bg-white pl-12 pr-4 text-[17px] text-[#0B1437] placeholder:text-[#5B6684]"
            />
          </div>
          <p className="mt-3 min-h-6 text-[15px] text-white/80" role="status">
            {text.trim() ? `${count} ${count === 1 ? "match" : "matches"}` : ""}
          </p>
        </div>
      </section>

      {found.map((t) => {
        const mood = moodOf(t.slug);
        const ink = mood.heroInk ?? mood.ink;
        return (
          <section key={t.slug} aria-labelledby={`trade-${t.slug}`} style={{ background: mood.ground, color: ink }}>
            <div className="qm-container py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-x-16 gap-y-8">
              <div>
                <h2 id={`trade-${t.slug}`} className="qh-display text-[clamp(28px,3.4vw,42px)] leading-[1.08]">
                  {t.name}
                </h2>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={t.photo}
                  alt=""
                  width={1400}
                  height={875}
                  loading="lazy"
                  decoding="async"
                  className="mt-6 w-full rounded-[20px] object-cover aspect-[16/10]"
                />
                <Link
                  href={`/for/${t.slug}`}
                  className="mt-4 inline-flex items-center min-h-11 text-[17px] font-semibold underline underline-offset-4 decoration-1 hover:decoration-2"
                >
                  How it works for {t.name.toLowerCase()}
                </Link>
              </div>
              <ul className="border-t border-current/25">
                {t.kinds.map((k) => (
                  <li key={k.name} className="py-5 border-b border-current/25">
                    <h3 className="text-[19px] font-bold tracking-[-0.01em]">{k.name}</h3>
                    <p className="mt-1 text-[16px] leading-[1.5]">{k.note}</p>
                    <p className="mt-2 text-[15px] leading-[1.6] font-semibold">
                      <span className="sr-only">Steps: </span>
                      {k.steps.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );
      })}

      {found.length === 0 && (
        <section className="bg-white py-20">
          <div className="qm-container">
            <h2 className="qh-display text-[28px]">Nothing listed under that name yet.</h2>
            <p className="mt-3 text-[17px] leading-[1.6] max-w-[56ch] text-[#45506E]">
              Qmova still fits if people arrive, wait and get helped. Start with an empty setup and name the steps yourself, or
              ask us how it would look.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => setText("")} className="qm-btn qm-btn-primary qh-btn-lg">
                Show every business
              </button>
              <Link href="/contact" className="qm-btn qh-btn-lg underline underline-offset-4">
                Ask us
              </Link>
            </div>
          </div>
        </section>
      )}

      <FinalCta
        title="Try it with your own steps."
        body="Pick your trade when you sign up and change the setup to fit. 14 days free, no card needed."
      />
    </SiteShell>
  );
}

export function getStaticProps() {
  const trades: Trade[] = INDUSTRY_PACKS.map((p) => ({
    slug: p.slug,
    name: p.navName,
    photo: p.card,
    kinds: p.kinds.items,
  }));
  return { props: { trades } };
}

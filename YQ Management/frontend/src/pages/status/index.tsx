import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import ContactEmail from "@/components/docs/ContactEmail";
import SiteShell from "@/components/landing/SiteShell";
import { getBackendUrl } from "@/lib/api";

type Result = { state: "checking" } | { state: "up" | "down"; at: Date; ms?: number };

async function probe(): Promise<Result> {
  const start = performance.now();
  try {
    const res = await fetch(`${getBackendUrl()}/health`, { cache: "no-store" });
    return { state: res.ok ? "up" : "down", at: new Date(), ms: Math.round(performance.now() - start) };
  } catch {
    return { state: "down", at: new Date() };
  }
}

/**
 * Shows only what this browser can check right now: whether the Qmova service
 * answers its health check. No uptime history is invented here.
 */
export default function StatusPage() {
  const [result, setResult] = useState<Result>({ state: "checking" });

  const check = () => {
    setResult({ state: "checking" });
    void probe().then(setResult);
  };

  useEffect(() => {
    let live = true;
    void probe().then((r) => live && setResult(r));
    return () => {
      live = false;
    };
  }, []);

  return (
    <SiteShell
      title="Is Qmova working right now? System status | Qmova"
      description="A live check of the Qmova service from your own browser. See whether booking pages, tickets and the dashboard can be reached right now."
      breadcrumbs={[
        { name: "Home", url: "/" },
        { name: "Status", url: "/status" },
      ]}
    >
      <section className="qh-section qi-ground-paper pt-[140px]">
        <div className="qm-container max-w-[720px]">
          <h1 className="qh-display qh-h2">System status</h1>
          <p className="qh-lede mt-4">This page asks the Qmova service whether it is answering, from your browser, right now.</p>

          <div className="qi-card mt-10 p-7" aria-live="polite">
            {result.state === "checking" ? (
              <p className="flex items-center gap-3 text-[17px] font-semibold text-[var(--ink)]">
                <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" /> Checking…
              </p>
            ) : result.state === "up" ? (
              <p className="flex items-center gap-3 text-[17px] font-semibold text-[#2F7D66]">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> Qmova is answering normally.
              </p>
            ) : (
              <p className="flex items-center gap-3 text-[17px] font-semibold text-[#BE123C]">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" /> Qmova did not answer. Check your connection, then try again.
              </p>
            )}
            {result.state !== "checking" && (
              <p className="mt-2 text-[14px] text-[var(--ink-mute)]">
                Checked at {result.at.toLocaleTimeString()}
                {result.ms !== undefined ? `, answered in ${result.ms} ms` : ""}.
              </p>
            )}
            <button type="button" onClick={check} disabled={result.state === "checking"} className="qm-btn qm-btn-dark mt-6 min-h-11">
              Check again
            </button>
          </div>

          <p className="mt-8 text-[15px] text-[var(--ink-soft)]">
            Something not working in your workspace? Write to us through{" "}
            <ContactEmail role="support" className="qh-link" />
            .
          </p>
        </div>
      </section>
    </SiteShell>
  );
}

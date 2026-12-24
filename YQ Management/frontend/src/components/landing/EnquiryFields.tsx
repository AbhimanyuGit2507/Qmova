import React, { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchApi } from "@/lib/api";

type Control = Pick<
  React.ComponentProps<"input">,
  "type" | "required" | "autoComplete" | "maxLength" | "placeholder" | "value"
> & {
  rows?: number;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
};

/** A labelled input, select or textarea in the website's form style. */
export function Field({
  label,
  as: As = "input",
  children,
  ...control
}: Control & {
  label: string;
  as?: "input" | "select" | "textarea";
  children?: React.ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-semibold text-[var(--ink)] mb-1.5">
        {label} {!control.required && As !== "select" && <span className="font-normal text-[var(--ink-mute)]">(optional)</span>}
      </label>
      {React.createElement(
        As,
        { ...control, id, className: `qa-input px-4 ${As === "textarea" ? "!h-auto py-3 resize-y" : ""}` },
        children,
      )}
    </div>
  );
}

/** Left empty by people; filled in by form-spamming scripts. The server drops anything that has it. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
      <label>
        Leave this empty
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

interface Enquiry {
  name: string;
  email: string;
  companyName: string;
  phone: string;
  message: string;
  website: string;
}

/** Sends a website enquiry and holds the state both enquiry forms need. */
export function useEnquiry() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const send = async (e: Enquiry) => {
    setStatus("sending");
    setError(null);
    try {
      await fetchApi("/billing/enterprise-inquiries", {
        method: "POST",
        body: JSON.stringify({
          name: e.name.trim(),
          email: e.email.trim(),
          companyName: e.companyName.trim(),
          phone: e.phone.trim() || undefined,
          message: e.message,
          website: e.website || undefined,
        }),
      });
      setStatus("sent");
    } catch (err: unknown) {
      setStatus("idle");
      setError((err instanceof Error && err.message) || "Your message did not send. Check your connection and try again.");
    }
  };
  const reset = () => {
    setStatus("idle");
    setError(null);
  };
  return { status, error, send, reset };
}

export function SubmitRow({ sending, error, label }: { sending: boolean; error: string | null; label: string }) {
  return (
    <div>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[14.5px] text-rose-800">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="qa-btn-primary">
        {sending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
        {sending ? "Sending" : label}
      </button>
    </div>
  );
}

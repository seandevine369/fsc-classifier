"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Header } from "./components/Header";
import { StarButton } from "./components/StarButton";
import { ClassifyingState } from "./components/ClassifyingState";
import { useMyCodes } from "../lib/my-codes";

type Confidence = "high" | "medium" | "low";
type Code = {
  code: string;
  title: string;
  confidence: Confidence;
  reasoning: string;
  description?: string;
  includes?: string;
  groupCode?: string;
  groupTitle?: string;
};
type Profile = {
  summary: string;
  products: string[];
  services: string[];
  industries: string[];
  materials: string[];
  keywords: string[];
};
type ConsideredCandidate = {
  code: string;
  title: string;
  groupCode?: string;
  groupTitle?: string;
  score: number;
};
type ClassifyResult = {
  profile: Profile;
  codes: Code[];
  consideredButNotPicked: ConsideredCandidate[];
  sources: {
    scrape: { url: string; source: string; length: number; text: string; error?: string } | null;
    pdf: { length: number; text: string; error: string | null } | null;
  };
  candidateCount: number;
};

const CONFIDENCE_ORDER: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

export default function Home() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  const [notes, setNotes] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClassifyResult | null>(null);
  const [debug, setDebug] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("name", name);
      if (url) fd.append("url", url);
      if (emailDomain) fd.append("emailDomain", emailDomain);
      if (notes) fd.append("notes", notes);
      if (pdf) fd.append("pdf", pdf);
      const res = await fetch("/api/classify", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Classification failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-full bg-[#f6f6f6] text-[#12171a]">
      <Header
        right={
          <label className="flex select-none items-center gap-2 hover:text-white/90">
            <input
              type="checkbox"
              checked={debug}
              onChange={(e) => setDebug(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1957ea]"
            />
            Debug
          </label>
        }
      />

      <main className={`${pageX} py-10`}>
        <div className="mb-8">
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Classify a company into Federal Supply Classification codes.
          </h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-600">
            Enter what you know — name, website, email domain, notes, or a capabilities PDF.
            The classifier returns the 4-digit FSC codes that describe what the company sells.
          </p>
        </div>

        <div className="rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
          <form className="space-y-5" onSubmit={submit}>
            <Field label="Company name" required>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="Acme Corp"
                disabled={loading}
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Website URL">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className={inputClass}
                  placeholder="https://example.com"
                  disabled={loading}
                />
              </Field>

              <Field label="Email domain">
                <input
                  type="text"
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  className={inputClass}
                  placeholder="example.com"
                  disabled={loading}
                />
              </Field>
            </div>

            <Field label="Notes" hint="Optional description of what the company does.">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                className={inputClass}
                placeholder="Paste a short description, capabilities statement, etc."
                disabled={loading}
              />
            </Field>

            <Field label="Capabilities PDF">
              <PdfUpload value={pdf} onChange={setPdf} disabled={loading} />
            </Field>

            <div className="flex items-center justify-between border-t border-black/5 pt-5">
              <p className="text-xs text-zinc-500">
                {loading ? "Running — see progress below." : "Classification runs as one request."}
              </p>
              <button
                type="submit"
                disabled={loading || !name.trim()}
                className="rounded-md bg-[#1957ea] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1447c4] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Classifying…" : "Classify"}
              </button>
            </div>
          </form>
        </div>

        {error && (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading && <ClassifyingState />}
        {!loading && result && <Results result={result} debug={debug} />}

      </main>
    </div>
  );
}

function Results({ result, debug }: { result: ClassifyResult; debug: boolean }) {
  const { addMany, has, hydrated } = useMyCodes();
  const allCodes = useMemo(() => result.codes.map((c) => c.code), [result.codes]);
  const unsavedCount = useMemo(
    () => (hydrated ? allCodes.filter((c) => !has(c)).length : allCodes.length),
    [allCodes, has, hydrated],
  );

  const grouped = useMemo(() => {
    const by = new Map<string, { groupCode: string; groupTitle: string; codes: Code[] }>();
    for (const c of result.codes) {
      const g = c.groupCode ?? "??";
      const gt = c.groupTitle ?? "Other";
      if (!by.has(g)) by.set(g, { groupCode: g, groupTitle: gt, codes: [] });
      by.get(g)!.codes.push(c);
    }
    // Sort codes within each group: high > medium > low, then by code asc.
    for (const g of by.values()) {
      g.codes.sort(
        (a, b) =>
          CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence] ||
          a.code.localeCompare(b.code),
      );
    }
    return [...by.values()].sort((a, b) => a.groupCode.localeCompare(b.groupCode));
  }, [result.codes]);

  return (
    <section className="mt-8 space-y-6">
      <div className="rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Results</h2>
            <span className="mt-0.5 block text-xs text-zinc-500">
              {result.codes.length} {result.codes.length === 1 ? "code" : "codes"} · {grouped.length}{" "}
              {grouped.length === 1 ? "group" : "groups"}
              {debug && <> · shortlisted from {result.candidateCount} candidates</>}
            </span>
          </div>
          {result.codes.length > 0 && unsavedCount > 0 && (
            <button
              type="button"
              onClick={() => addMany(allCodes)}
              className="shrink-0 rounded-md border border-[#1957ea]/30 bg-[#1957ea]/5 px-3 py-1.5 text-xs font-medium text-[#1447c4] transition-colors hover:bg-[#1957ea]/10"
            >
              + Save all {unsavedCount} to My codes
            </button>
          )}
        </div>

        {result.codes.length === 0 ? (
          <p className="text-sm text-zinc-600">
            No FSC codes matched. The input may be too thin — try adding notes or a capabilities PDF.
          </p>
        ) : (
          <div className="space-y-6">
            {grouped.map((g) => (
              <div key={g.groupCode}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500">
                  Group {g.groupCode} · {g.groupTitle} <span className="text-zinc-400">({g.codes.length})</span>
                </h3>
                <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5">
                  {g.codes.map((c) => (
                    <li key={c.code} className="bg-zinc-50/50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <StarButton code={c.code} />
                          <div>
                            <span className="inline-block rounded bg-[#12171a] px-1.5 py-0.5 font-mono text-xs font-semibold text-white">
                              {c.code}
                            </span>
                            <span className="ml-2 text-sm font-medium">{c.title}</span>
                          </div>
                        </div>
                        {debug && <ConfidenceBadge c={c.confidence} />}
                      </div>
                      <p className="mt-1.5 text-sm text-zinc-600">{c.reasoning}</p>
                      {debug && c.description && c.description.toLowerCase() !== c.title.toLowerCase() && (
                        <p className="mt-1 text-xs text-zinc-400">{c.description}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {debug && (
        <>
          <Disclosure
            title={`Considered but not picked (${result.consideredButNotPicked.length} candidates — classifier rejected as not applicable)`}
          >
            <p className="mb-3 text-xs text-zinc-500">
              These codes matched the profile keywords enough to reach the shortlist, but the classifier judged
              that they do not apply. Ordered by lexical score.
            </p>
            <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5">
              {result.consideredButNotPicked.map((c) => (
                <li key={c.code} className="flex items-center justify-between gap-3 bg-zinc-50/50 p-2.5">
                  <div className="min-w-0">
                    <span className="inline-block rounded bg-zinc-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-800">
                      {c.code}
                    </span>
                    <span className="ml-2 text-xs text-zinc-700">{c.title}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[10px] text-zinc-500">
                    {c.groupCode && <span>Grp {c.groupCode}</span>}
                    <span className="font-mono">{c.score}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Disclosure>
          <Disclosure title="Extracted profile (what the LLM understood about the company)">
            <pre className="max-h-80 overflow-auto rounded-md bg-zinc-50 p-3 text-xs">
              {JSON.stringify(result.profile, null, 2)}
            </pre>
          </Disclosure>
          {result.sources.scrape && (
            <Disclosure
              title={`Scraped text (${result.sources.scrape.source}, ${result.sources.scrape.length.toLocaleString()} chars)`}
            >
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-xs">
                {result.sources.scrape.text || result.sources.scrape.error || "(empty)"}
              </pre>
            </Disclosure>
          )}
          {result.sources.pdf && (
            <Disclosure title={`PDF text (${result.sources.pdf.length.toLocaleString()} chars)`}>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-xs">
                {result.sources.pdf.text || result.sources.pdf.error || "(empty)"}
              </pre>
            </Disclosure>
          )}
        </>
      )}
    </section>
  );
}

function ConfidenceBadge({ c }: { c: Confidence }) {
  const styles: Record<Confidence, string> = {
    high: "bg-emerald-100 text-emerald-800",
    medium: "bg-amber-100 text-amber-800",
    low: "bg-zinc-100 text-zinc-600",
  };
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${styles[c]}`}>
      {c}
    </span>
  );
}

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-black/5 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-zinc-50"
      >
        <span>{title}</span>
        <span className="text-zinc-400">{open ? "▾" : "▸"}</span>
      </button>
      {open && <div className="border-t border-black/5 px-4 py-3">{children}</div>}
    </div>
  );
}

const pageX = "px-[9%]";

const inputClass =
  "block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-[#12171a] shadow-sm outline-none transition-colors placeholder:text-zinc-400 focus:border-[#1957ea] focus:ring-2 focus:ring-[#1957ea]/20 disabled:bg-zinc-50 disabled:opacity-60";

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-[#12171a]">
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

function PdfUpload({
  value,
  onChange,
  disabled,
}: {
  value: File | null;
  onChange: (f: File | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2.5 text-sm">
        <div className="flex min-w-0 items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-zinc-500">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <span className="truncate">{value.name}</span>
          <span className="shrink-0 text-xs text-zinc-500">({Math.round(value.size / 1024)} KB)</span>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onChange(null);
            if (inputRef.current) inputRef.current.value = "";
          }}
          aria-label="Remove file"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          ×
        </button>
      </div>
    );
  }
  return (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf"
      onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      className="block w-full text-sm text-zinc-700 file:mr-3 file:rounded file:border-0 file:bg-[#f6f6f6] file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-zinc-200"
      disabled={disabled}
    />
  );
}

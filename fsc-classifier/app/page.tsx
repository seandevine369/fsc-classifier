"use client";

import { useMemo, useRef, useState } from "react";
import { Header } from "./components/Header";
import { StarButton } from "./components/StarButton";
import { ClassifyingState } from "./components/ClassifyingState";
import { useMyCodes } from "../lib/my-codes";

// ---------- types ----------
type Confidence = "high" | "medium" | "low";
type Profile = {
  summary: string;
  products: string[];
  services: string[];
  industries: string[];
  materials: string[];
  keywords: string[];
  sicCodes: string[];
  naicsCodes: string[];
};
type GroupHit = { code: string; title: string; confidence: Confidence; evidence: string };
type Code = {
  code: string;
  title: string;
  confidence: Confidence;
  reasoning: string;
  description?: string;
  includes?: string;
  excludes?: string;
  groupCode?: string;
  groupTitle?: string;
  shortlistScore?: number;
};
type CloseMatch = {
  code: string;
  title: string;
  description?: string;
  includes?: string;
  groupCode?: string;
  groupTitle?: string;
  score: number;
};
type Sources = {
  scrape: { url: string; source: string; length: number; text: string; pagesFetched?: number; error?: string } | null;
  pdf: { length: number; text: string; error: string | null } | null;
};
type Stage1Result = { profile: Profile; groups: GroupHit[]; sources: Sources };
type Stage2Result = { codes: Code[]; closeMatches: CloseMatch[]; candidateCount: number };

const CONF_ORDER: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

// ---------- page ----------
type Stage = "form" | "loading-groups" | "groups" | "loading-codes" | "codes";

export default function Home() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  const [notes, setNotes] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);

  const [stage, setStage] = useState<Stage>("form");
  const [error, setError] = useState<string | null>(null);
  const [stage1, setStage1] = useState<Stage1Result | null>(null);
  const [stage2, setStage2] = useState<Stage2Result | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());
  const [debug, setDebug] = useState(false);

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setStage("loading-groups");
    setError(null);
    setStage1(null);
    setStage2(null);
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
      const r = json as Stage1Result;
      setStage1(r);
      // Auto-select high + medium confidence groups; user can toggle.
      setSelectedGroups(
        new Set(r.groups.filter((g) => g.confidence !== "low").map((g) => g.code)),
      );
      setStage("groups");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStage("form");
    }
  }

  async function submitGroups() {
    if (!stage1) return;
    if (selectedGroups.size === 0) {
      setError("Select at least one group to continue.");
      return;
    }
    setError(null);
    setStage("loading-codes");
    try {
      const res = await fetch("/api/classify/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: stage1.profile,
          groupCodes: [...selectedGroups],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Code classification failed");
      setStage2(json);
      setStage("codes");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStage("groups");
    }
  }

  function reset() {
    setStage("form");
    setStage1(null);
    setStage2(null);
    setSelectedGroups(new Set());
    setError(null);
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

      <main className="px-[9%] py-10">
        <div className="mb-8">
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Classify a company into Federal Supply Classification codes.
          </h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-600">
            Enter what you know. We'll first identify the broad FSC industry groups, let you confirm
            which apply, then drill into the specific 4-digit codes.
          </p>
        </div>

        <Stepper stage={stage} />

        {/* Stage 1: form (always visible but disabled after stage 1) */}
        <div className="rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
          <form className="space-y-5" onSubmit={submitForm}>
            <Field label="Company name" required>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="Acme Corp"
                disabled={stage !== "form"}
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
                  disabled={stage !== "form"}
                />
              </Field>
              <Field label="Email domain">
                <input
                  type="text"
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  className={inputClass}
                  placeholder="example.com"
                  disabled={stage !== "form"}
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
                disabled={stage !== "form"}
              />
            </Field>

            <Field label="Capabilities PDF">
              <PdfUpload value={pdf} onChange={setPdf} disabled={stage !== "form"} />
            </Field>

            <div className="flex items-center justify-between border-t border-black/5 pt-5">
              <p className="text-xs text-zinc-500">
                {stage === "form"
                  ? "Step 1 of 2 — we'll identify FSC industry groups first."
                  : "Input locked. Start over below to classify a different company."}
              </p>
              {stage === "form" ? (
                <button
                  type="submit"
                  disabled={!name.trim()}
                  className="rounded-md bg-[#1957ea] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1447c4] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Identify industry groups
                </button>
              ) : (
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-md border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Start over
                </button>
              )}
            </div>
          </form>
        </div>

        {error && (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {stage === "loading-groups" && <ClassifyingState />}

        {(stage === "groups" || stage === "loading-codes" || stage === "codes") && stage1 && (
          <GroupPicker
            groups={stage1.groups}
            selected={selectedGroups}
            onToggle={(c) =>
              setSelectedGroups((cur) => {
                const next = new Set(cur);
                if (next.has(c)) next.delete(c);
                else next.add(c);
                return next;
              })
            }
            onSubmit={submitGroups}
            locked={stage === "codes" || stage === "loading-codes"}
            debug={debug}
            busy={stage === "loading-codes"}
          />
        )}

        {stage === "loading-codes" && (
          <div className="mt-6 rounded-xl border border-black/5 bg-white p-6 shadow-sm">
            <p className="text-sm text-zinc-600">
              Finding specific FSC codes within your selected groups…
            </p>
          </div>
        )}

        {stage === "codes" && stage1 && stage2 && (
          <CodesResults
            result={stage2}
            selectedGroups={[...selectedGroups]}
            groupMeta={stage1.groups}
            debug={debug}
          />
        )}

        {debug && stage1 && (
          <DebugPanels profile={stage1.profile} sources={stage1.sources} candidateCount={stage2?.candidateCount ?? 0} />
        )}
      </main>
    </div>
  );
}

// ---------- stepper ----------
function Stepper({ stage }: { stage: Stage }) {
  const step = stage === "form" || stage === "loading-groups" ? 1 : 2;
  return (
    <div className="mb-6 flex items-center gap-3 text-xs">
      <StepLabel num={1} label="Identify industry groups" active={step === 1} done={step > 1} />
      <span className="h-px w-8 bg-zinc-300" />
      <StepLabel num={2} label="Pick specific FSC codes" active={step === 2} done={false} />
    </div>
  );
}
function StepLabel({ num, label, active, done }: { num: number; label: string; active: boolean; done: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
          done ? "bg-emerald-500 text-white" : active ? "bg-[#1957ea] text-white" : "bg-zinc-200 text-zinc-500"
        }`}
      >
        {done ? "✓" : num}
      </span>
      <span className={active || done ? "font-medium text-[#12171a]" : "text-zinc-500"}>{label}</span>
    </span>
  );
}

// ---------- stage 2: group picker ----------
function GroupPicker({
  groups,
  selected,
  onToggle,
  onSubmit,
  locked,
  debug,
  busy,
}: {
  groups: GroupHit[];
  selected: Set<string>;
  onToggle: (c: string) => void;
  onSubmit: () => void;
  locked: boolean;
  debug: boolean;
  busy: boolean;
}) {
  const { primary, additional } = useMemo(() => {
    const sorted = [...groups].sort(
      (a, b) => CONF_ORDER[a.confidence] - CONF_ORDER[b.confidence] || a.code.localeCompare(b.code),
    );
    // Show high + medium by default; any low-confidence groups go behind a
    // "+ Show N more" expansion. If ALL groups are low, still show them.
    const primary = sorted.filter((g) => g.confidence !== "low");
    const additional = sorted.filter((g) => g.confidence === "low");
    if (primary.length === 0) return { primary: additional, additional: [] };
    return { primary, additional };
  }, [groups]);

  const [showAdditional, setShowAdditional] = useState(false);
  const shown = showAdditional ? [...primary, ...additional] : primary;

  return (
    <section className="mt-6 rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Industry groups</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {locked
              ? "Groups used for code matching below."
              : "Confirm the FSC groups that describe this company. Uncheck any that don't apply, then continue."}
          </p>
        </div>
        <span className="shrink-0 text-xs text-zinc-500">
          {groups.length} suggested · {selected.size} selected
        </span>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-zinc-600">
          No groups clearly matched. Add more detail in notes or upload a capabilities PDF.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5">
            {shown.map((g) => {
              const checked = selected.has(g.code);
              return (
                <li key={g.code}>
                  <label
                    className={`flex cursor-pointer items-start gap-3 p-4 transition-colors ${
                      checked ? "bg-[#1957ea]/5" : "bg-zinc-50/50 hover:bg-zinc-50"
                    } ${locked ? "cursor-default" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggle(g.code)}
                      disabled={locked}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#1957ea]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-block rounded bg-[#12171a] px-1.5 py-0.5 font-mono text-xs font-semibold text-white">
                          {g.code}
                        </span>
                        <span className="text-sm font-medium">{g.title}</span>
                        {debug && <ConfidenceBadge c={g.confidence} />}
                      </div>
                      <p className="mt-1 text-sm text-zinc-600">{g.evidence}</p>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
          {additional.length > 0 && !locked && (
            <div className="mt-3">
              {!showAdditional ? (
                <button
                  type="button"
                  onClick={() => setShowAdditional(true)}
                  className="text-xs font-medium text-[#1957ea] hover:text-[#1447c4]"
                >
                  + Show {additional.length} more possibly-related group
                  {additional.length === 1 ? "" : "s"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAdditional(false)}
                  className="text-xs text-zinc-500 hover:text-zinc-700"
                >
                  Show fewer
                </button>
              )}
            </div>
          )}
        </>
      )}

      {!locked && (
        <div className="mt-5 flex items-center justify-end border-t border-black/5 pt-4">
          <button
            type="button"
            onClick={onSubmit}
            disabled={busy || selected.size === 0}
            className="rounded-md bg-[#1957ea] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1447c4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Finding codes…" : `Find FSC codes in ${selected.size} selected group${selected.size === 1 ? "" : "s"}`}
          </button>
        </div>
      )}
    </section>
  );
}

// ---------- stage 3: codes ----------
function CodesResults({
  result,
  selectedGroups,
  groupMeta,
  debug,
}: {
  result: Stage2Result;
  selectedGroups: string[];
  groupMeta: GroupHit[];
  debug: boolean;
}) {
  const { addMany, has, hydrated } = useMyCodes();
  const grouped = useMemo(() => {
    // Only show groups the user actually selected (but always in that order).
    const byCode = new Map<string, { groupCode: string; groupTitle: string; picked: Code[]; close: CloseMatch[] }>();
    for (const g of selectedGroups) {
      const meta = groupMeta.find((m) => m.code === g);
      byCode.set(g, {
        groupCode: g,
        groupTitle: meta?.title ?? "Other",
        picked: [],
        close: [],
      });
    }
    for (const c of result.codes) {
      const g = c.groupCode ?? "??";
      byCode.get(g)?.picked.push(c);
    }
    for (const c of result.closeMatches) {
      const g = c.groupCode ?? "??";
      byCode.get(g)?.close.push(c);
    }
    // Sort picked by confidence, close by score.
    for (const v of byCode.values()) {
      v.picked.sort(
        (a, b) => CONF_ORDER[a.confidence] - CONF_ORDER[b.confidence] || a.code.localeCompare(b.code),
      );
      v.close.sort((a, b) => b.score - a.score);
    }
    return [...byCode.values()];
  }, [result, selectedGroups, groupMeta]);

  const allPickedCodes = useMemo(() => result.codes.map((c) => c.code), [result.codes]);
  const unsavedCount = useMemo(
    () => (hydrated ? allPickedCodes.filter((c) => !has(c)).length : allPickedCodes.length),
    [allPickedCodes, has, hydrated],
  );

  return (
    <section className="mt-6 rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Recommended FSC codes</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {result.codes.length} code{result.codes.length === 1 ? "" : "s"} across {grouped.length}{" "}
            group{grouped.length === 1 ? "" : "s"} · {result.candidateCount} candidates considered
          </p>
        </div>
        {result.codes.length > 0 && unsavedCount > 0 && (
          <button
            type="button"
            onClick={() => addMany(allPickedCodes)}
            className="shrink-0 rounded-md border border-[#1957ea]/30 bg-[#1957ea]/5 px-3 py-1.5 text-xs font-medium text-[#1447c4] transition-colors hover:bg-[#1957ea]/10"
          >
            + Save all {unsavedCount} to My codes
          </button>
        )}
      </div>

      <div className="space-y-6">
        {grouped.map((g) => (
          <GroupBlock key={g.groupCode} g={g} debug={debug} />
        ))}
      </div>
    </section>
  );
}

function GroupBlock({
  g,
  debug,
}: {
  g: { groupCode: string; groupTitle: string; picked: Code[]; close: CloseMatch[] };
  debug: boolean;
}) {

  return (
    <div>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500">
        Group {g.groupCode} · {g.groupTitle}{" "}
        <span className="text-zinc-400">
          ({g.picked.length} picked{g.close.length > 0 ? ` · ${g.close.length} close` : ""})
        </span>
      </h3>

      {g.picked.length === 0 ? (
        <p className="rounded-md border border-dashed border-black/5 bg-zinc-50/60 p-4 text-sm text-zinc-500">
          No specific codes in this group met the bar. {g.close.length > 0 && "Click below to see close matches."}
        </p>
      ) : (
        <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5">
          {g.picked.map((c) => (
            <li key={c.code} className="bg-zinc-50/50 p-4">
              <div className="flex items-start gap-2">
                <StarButton code={c.code} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-block rounded bg-[#12171a] px-1.5 py-0.5 font-mono text-xs font-semibold text-white">
                      {c.code}
                    </span>
                    <span className="text-sm font-medium">{c.title}</span>
                    {debug && (
                      <>
                        <ConfidenceBadge c={c.confidence} />
                        {typeof c.shortlistScore === "number" && (
                          <span className="font-mono text-[10px] text-zinc-400">score {c.shortlistScore}</span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-zinc-600">{c.reasoning}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {g.close.length > 0 && <RelatedCodes close={g.close} debug={debug} />}
    </div>
  );
}

// ---------- related codes (close matches) ----------
// Always show a handful of close matches inline (they're still same-group
// codes the user may want to consider) unless the scores suggest they're
// very unlikely — in that case hide everything behind "show more".
const CLOSE_INLINE_LIMIT = 4;
const LOW_SCORE_THRESHOLD = 5;

function RelatedCodes({ close, debug }: { close: CloseMatch[]; debug: boolean }) {
  const [expanded, setExpanded] = useState(false);

  // If even the top close match is weak, default to hidden.
  const topScore = close[0]?.score ?? 0;
  const weakOverall = topScore < LOW_SCORE_THRESHOLD;

  const initial = weakOverall ? [] : close.slice(0, CLOSE_INLINE_LIMIT);
  const rest = close.slice(initial.length);
  const visible = expanded ? close : initial;

  return (
    <div className="mt-3">
      {visible.length > 0 && (
        <>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-400">
            Related codes in this group
          </div>
          <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5 bg-white">
            {visible.map((c) => (
              <li key={c.code} className="flex items-start gap-2 p-3">
                <StarButton code={c.code} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-block rounded bg-zinc-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                      {c.code}
                    </span>
                    <span className="text-xs font-medium text-zinc-700">{c.title}</span>
                    {debug && (
                      <span className="font-mono text-[10px] text-zinc-400">score {c.score}</span>
                    )}
                  </div>
                  {c.description && c.description.toLowerCase() !== c.title.toLowerCase() && (
                    <p className="mt-0.5 text-xs text-zinc-500">{c.description}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {rest.length > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-2 text-xs font-medium text-[#1957ea] hover:text-[#1447c4]"
        >
          {visible.length === 0
            ? `+ Show ${close.length} related code${close.length === 1 ? "" : "s"} in this group`
            : `+ Show ${rest.length} more related code${rest.length === 1 ? "" : "s"}`}
        </button>
      )}
      {expanded && rest.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="mt-2 text-xs text-zinc-500 hover:text-zinc-700"
        >
          Show fewer
        </button>
      )}
    </div>
  );
}

// ---------- debug panels ----------
function DebugPanels({
  profile,
  sources,
  candidateCount,
}: {
  profile: Profile;
  sources: Sources;
  candidateCount: number;
}) {
  return (
    <section className="mt-6 space-y-4">
      <Disclosure title={`Extracted profile · ${profile.naicsCodes.length} NAICS / ${profile.sicCodes.length} SIC codes captured`}>
        <pre className="max-h-80 overflow-auto rounded-md bg-zinc-50 p-3 text-xs">
          {JSON.stringify(profile, null, 2)}
        </pre>
      </Disclosure>
      {sources.scrape && (
        <Disclosure
          title={`Scraped text (${sources.scrape.source}, ${sources.scrape.length.toLocaleString()} chars, ${sources.scrape.pagesFetched ?? "?"} pages)`}
        >
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-xs">
            {sources.scrape.text || sources.scrape.error || "(empty)"}
          </pre>
        </Disclosure>
      )}
      {sources.pdf && (
        <Disclosure title={`PDF text (${sources.pdf.length.toLocaleString()} chars)`}>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-xs">
            {sources.pdf.text || sources.pdf.error || "(empty)"}
          </pre>
        </Disclosure>
      )}
      {candidateCount > 0 && (
        <p className="text-xs text-zinc-500">
          Stage 2 considered {candidateCount} candidate codes in the selected groups.
        </p>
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

// ---------- form helpers ----------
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
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-zinc-500"
          >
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

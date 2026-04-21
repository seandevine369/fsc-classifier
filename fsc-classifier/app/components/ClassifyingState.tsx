"use client";

import { useEffect, useState } from "react";

const STAGES: Array<{ label: string; sub: string; at: number }> = [
  { label: "Fetching company content", sub: "Jina Reader is grabbing the homepage and subpages…", at: 0 },
  { label: "Extracting a structured profile", sub: "Claude is reading the content and pulling out products, services, and NAICS codes…", at: 5000 },
  { label: "Matching FSC codes", sub: "Shortlisting candidates and asking Claude to pick the codes that apply…", at: 14000 },
  { label: "Almost there", sub: "Validating picks against the 639-code catalog…", at: 24000 },
];

export function ClassifyingState() {
  const [stageIdx, setStageIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const tick = setInterval(() => {
      const e = Date.now() - start;
      setElapsed(e);
      let idx = 0;
      for (let i = STAGES.length - 1; i >= 0; i--) {
        if (e >= STAGES[i].at) { idx = i; break; }
      }
      setStageIdx(idx);
    }, 250);
    return () => clearInterval(tick);
  }, []);

  // Progress maps elapsed time onto a 0-95% bar so it never hits 100 until the
  // real result arrives (the parent component swaps this out then).
  const progress = Math.min(95, (elapsed / 28000) * 100);

  return (
    <section className="mt-8 rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-4">
        <Spinner />
        <div className="flex-1">
          <p className="text-sm font-semibold text-[#12171a]">{STAGES[stageIdx].label}</p>
          <p className="mt-0.5 text-xs text-zinc-500">{STAGES[stageIdx].sub}</p>
        </div>
        <div className="text-xs font-mono text-zinc-400">
          {(elapsed / 1000).toFixed(1)}s
        </div>
      </div>

      <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className="h-full rounded-full bg-[#1957ea] transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <ul className="mt-6 space-y-2 text-xs">
        {STAGES.slice(0, 3).map((s, i) => (
          <li key={i} className="flex items-center gap-2">
            <StageMark state={i < stageIdx ? "done" : i === stageIdx ? "active" : "pending"} />
            <span className={i <= stageIdx ? "text-zinc-700" : "text-zinc-400"}>{s.label}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8 space-y-3">
        {[...Array(3)].map((_, i) => (
          <SkeletonRow key={i} delay={i * 120} />
        ))}
      </div>
    </section>
  );
}

function Spinner() {
  return (
    <div className="relative flex h-9 w-9 items-center justify-center">
      <div className="absolute inset-0 rounded-full border-2 border-zinc-200" />
      <div className="absolute inset-0 rounded-full border-2 border-[#1957ea] border-t-transparent animate-spin" />
    </div>
  );
}

function StageMark({ state }: { state: "done" | "active" | "pending" }) {
  if (state === "done") {
    return (
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    );
  }
  if (state === "active") {
    return (
      <span className="inline-flex h-4 w-4 items-center justify-center">
        <span className="h-2 w-2 animate-ping rounded-full bg-[#1957ea]/70" />
        <span className="absolute h-2 w-2 rounded-full bg-[#1957ea]" />
      </span>
    );
  }
  return <span className="inline-block h-2 w-2 rounded-full bg-zinc-300 mx-1" />;
}

function SkeletonRow({ delay }: { delay: number }) {
  return (
    <div
      className="overflow-hidden rounded-md border border-black/5 bg-zinc-50/60 p-4"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-3">
        <div className="h-5 w-12 shrink-0 animate-pulse rounded bg-zinc-200" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-200" />
      </div>
      <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-zinc-100" />
    </div>
  );
}

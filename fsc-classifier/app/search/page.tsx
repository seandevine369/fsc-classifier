"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Header } from "../components/Header";
import { StarButton } from "../components/StarButton";

type FscHit = {
  code: string;
  title: string;
  description?: string;
  includes?: string;
  excludes?: string;
  groupCode?: string;
  groupTitle?: string;
  score: number;
};
type Group = { code: string; title: string; codeCount: number };

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [results, setResults] = useState<FscHit[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    // Fetch the group list once on mount.
    fetch("/api/search?q=")
      .then((r) => r.json())
      .then((json) => setGroups(json.groups ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length === 0 && !group) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      abortRef.current?.abort();
      const ctl = new AbortController();
      abortRef.current = ctl;
      setLoading(true);
      const params = new URLSearchParams({ limit: "200" });
      if (q) params.set("q", q);
      if (group) params.set("group", group);
      fetch(`/api/search?${params}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((json) => setResults(json.results ?? []))
        .catch((e) => {
          if (e?.name !== "AbortError") console.error(e);
        })
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(t);
  }, [query, group]);

  const grouped = useMemo(() => {
    const by = new Map<string, { groupCode: string; groupTitle: string; codes: FscHit[] }>();
    for (const r of results) {
      const g = r.groupCode ?? "??";
      const gt = r.groupTitle ?? "Other";
      if (!by.has(g)) by.set(g, { groupCode: g, groupTitle: gt, codes: [] });
      by.get(g)!.codes.push(r);
    }
    return [...by.values()].sort((a, b) => a.groupCode.localeCompare(b.groupCode));
  }, [results]);

  const noResults = !loading && results.length === 0 && (query.trim().length > 0 || group);

  return (
    <div className="min-h-full bg-[#f6f6f6] text-[#12171a]">
      <Header />

      <main className="px-[9%] py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Search FSC codes</h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-600">
            Look up a code by number or keyword, or browse by industry group. Searches against the
            title, description, and included items.
          </p>
        </div>

        <div className="rounded-xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='Try "wire rope", "fasteners", "1560", or "aircraft hydraulic"…'
                className="block w-full rounded-md border border-zinc-300 bg-white px-4 py-3 text-sm text-[#12171a] shadow-sm outline-none transition-colors placeholder:text-zinc-400 focus:border-[#1957ea] focus:ring-2 focus:ring-[#1957ea]/20"
              />
              {loading && (
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-zinc-400">searching…</span>
              )}
            </div>
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-3 py-3 text-sm text-[#12171a] shadow-sm outline-none transition-colors focus:border-[#1957ea] focus:ring-2 focus:ring-[#1957ea]/20 sm:w-64"
            >
              <option value="">All industry groups</option>
              {groups.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.code} — {g.title} ({g.codeCount})
                </option>
              ))}
            </select>
          </div>

          {(query.trim().length > 0 || group) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span>Filters:</span>
              {query.trim() && (
                <FilterPill onClear={() => setQuery("")}>keyword: "{query.trim()}"</FilterPill>
              )}
              {group && (
                <FilterPill onClear={() => setGroup("")}>
                  group: {group} — {groups.find((g) => g.code === group)?.title ?? ""}
                </FilterPill>
              )}
            </div>
          )}

          <div className="mt-6">
            {query.trim().length === 0 && !group ? (
              <div className="text-sm text-zinc-500">
                Start typing to search 639 FSC codes, or pick an industry group to browse.
              </div>
            ) : noResults ? (
              <p className="text-sm text-zinc-500">No codes match that filter.</p>
            ) : (
              <>
                <p className="mb-4 text-xs text-zinc-500">
                  {results.length} {results.length === 1 ? "code" : "codes"} matched ·{" "}
                  {grouped.length} {grouped.length === 1 ? "group" : "groups"}
                </p>
                <div className="space-y-6">
                  {grouped.map((g) => (
                    <div key={g.groupCode}>
                      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500">
                        Group {g.groupCode} · {g.groupTitle}{" "}
                        <span className="text-zinc-400">({g.codes.length})</span>
                      </h2>
                      <ul className="divide-y divide-black/5 overflow-hidden rounded-md border border-black/5">
                        {g.codes.map((c) => (
                          <li key={c.code} className="bg-zinc-50/50 p-4">
                            <div className="flex items-start gap-2">
                              <StarButton code={c.code} />
                              <span className="mt-0.5 inline-block shrink-0 rounded bg-[#12171a] px-1.5 py-0.5 font-mono text-xs font-semibold text-white">
                                {c.code}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-medium">{c.title}</div>
                                {c.description && c.description.toLowerCase() !== c.title.toLowerCase() && (
                                  <div className="mt-0.5 text-xs text-zinc-600">{c.description}</div>
                                )}
                                {c.includes && (
                                  <div className="mt-1.5 text-xs text-zinc-500">
                                    <span className="font-medium text-zinc-600">Includes: </span>
                                    {c.includes}
                                  </div>
                                )}
                                {c.excludes && (
                                  <div className="mt-0.5 text-xs text-zinc-500">
                                    <span className="font-medium text-zinc-600">Excludes: </span>
                                    {c.excludes}
                                  </div>
                                )}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function FilterPill({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#1957ea]/30 bg-[#1957ea]/5 py-0.5 pl-2.5 pr-0.5 text-[11px] font-medium text-[#1447c4]">
      {children}
      <button
        type="button"
        onClick={onClear}
        aria-label="Clear filter"
        className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[#1447c4]/60 hover:bg-[#1957ea]/15 hover:text-[#1447c4]"
      >
        ×
      </button>
    </span>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Header } from "../components/Header";
import { useMyCodes } from "../../lib/my-codes";

type FscDetail = { code: string; title: string; groupCode?: string; groupTitle?: string };
type Contract = {
  id: string;
  solicitationNumber: string;
  title: string;
  description: string;
  agency: string;
  fscCodes: string[];
  fscCodeDetails: FscDetail[];
  value: number;
  postedDate: string;
  responseDate: string;
  setAside: string;
  location: string;
};

type SortKey = "deadline" | "value" | "posted";

export default function ContractsPage() {
  const { codes, remove, clear, hydrated } = useMyCodes();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(false);
  const [sort, setSort] = useState<SortKey>("deadline");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (codes.length === 0) {
      setContracts([]);
      return;
    }
    setLoading(true);
    fetch(`/api/contracts?codes=${encodeURIComponent(codes.join(","))}`)
      .then((r) => r.json())
      .then((json) => setContracts(json.contracts ?? []))
      .catch(() => setContracts([]))
      .finally(() => setLoading(false));
  }, [codes, hydrated]);

  const sorted = useMemo(() => {
    const arr = [...contracts];
    if (sort === "deadline") arr.sort((a, b) => a.responseDate.localeCompare(b.responseDate));
    else if (sort === "value") arr.sort((a, b) => b.value - a.value);
    else if (sort === "posted") arr.sort((a, b) => b.postedDate.localeCompare(a.postedDate));
    return arr;
  }, [contracts, sort]);

  return (
    <div className="min-h-full bg-[#f6f6f6] text-[#12171a]">
      <Header />

      <main className="px-[9%] py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Matching contracts</h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-600">
            Federal solicitations matching the FSC codes in your profile. Add codes by classifying
            companies or by searching directly.
          </p>
        </div>

        {/* My Codes management */}
        <div className="mb-6 rounded-xl border border-black/5 bg-white p-6 shadow-sm">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-zinc-500">
              My FSC codes
            </h2>
            {codes.length > 0 && (
              <button
                type="button"
                onClick={clear}
                className="text-xs text-zinc-500 hover:text-red-600"
              >
                Clear all
              </button>
            )}
          </div>
          {!hydrated ? (
            <p className="text-sm text-zinc-400">Loading…</p>
          ) : codes.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No codes saved yet.{" "}
              <Link href="/" className="font-medium text-[#1957ea] hover:underline">
                Classify a company →
              </Link>
              {" or "}
              <Link href="/search" className="font-medium text-[#1957ea] hover:underline">
                search FSC codes →
              </Link>
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {codes.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#1957ea]/30 bg-[#1957ea]/5 py-1 pl-3 pr-1 text-xs font-medium text-[#1447c4]"
                >
                  <span className="font-mono">{c}</span>
                  <button
                    type="button"
                    onClick={() => remove(c)}
                    aria-label={`Remove ${c}`}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#1447c4]/60 hover:bg-[#1957ea]/15 hover:text-[#1447c4]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {codes.length > 0 && (
          <>
            {/* Filter bar (codes pills above; stub filters here) */}
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-black/5 bg-white p-4 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-[0.15em] text-zinc-500">
                Sort by
              </span>
              <div className="inline-flex overflow-hidden rounded-md border border-zinc-200 text-xs">
                {(["deadline", "value", "posted"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSort(k)}
                    className={`px-3 py-1.5 transition-colors ${
                      sort === k ? "bg-[#12171a] text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {k === "deadline" ? "Deadline" : k === "value" ? "Value" : "Posted"}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span>Filter by:</span>
                <FilterStub label="Agency" />
                <FilterStub label="Set-aside" />
                <FilterStub label="Value range" />
              </div>
            </div>

            {/* Results */}
            <div className="rounded-xl border border-black/5 bg-white shadow-sm">
              <div className="border-b border-black/5 px-6 py-4 text-xs text-zinc-500">
                {loading
                  ? "Loading…"
                  : `${sorted.length} ${sorted.length === 1 ? "contract" : "contracts"} matching your ${codes.length} saved ${codes.length === 1 ? "code" : "codes"}`}
              </div>
              {sorted.length === 0 && !loading ? (
                <p className="p-6 text-sm text-zinc-500">No contracts match your saved codes.</p>
              ) : (
                <ul className="divide-y divide-black/5">
                  {sorted.map((c) => (
                    <ContractRow
                      key={c.id}
                      contract={c}
                      open={expanded === c.id}
                      onToggle={() => setExpanded(expanded === c.id ? null : c.id)}
                      savedCodes={codes}
                    />
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function ContractRow({
  contract,
  open,
  onToggle,
  savedCodes,
}: {
  contract: Contract;
  open: boolean;
  onToggle: () => void;
  savedCodes: string[];
}) {
  const savedSet = new Set(savedCodes);
  const daysOut = Math.round(
    (new Date(contract.responseDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
  const urgency =
    daysOut <= 7 ? "text-red-700 bg-red-50" : daysOut <= 21 ? "text-amber-700 bg-amber-50" : "text-zinc-600 bg-zinc-50";

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-4 p-5 text-left hover:bg-zinc-50/50"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-mono">{contract.solicitationNumber}</span>
            <span>·</span>
            <span>{contract.agency}</span>
            <span>·</span>
            <span>{contract.setAside}</span>
          </div>
          <h3 className="mt-1 text-sm font-medium text-[#12171a]">{contract.title}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {contract.fscCodeDetails.map((f) => (
              <span
                key={f.code}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] ${
                  savedSet.has(f.code)
                    ? "bg-[#1957ea]/10 text-[#1447c4]"
                    : "bg-zinc-100 text-zinc-600"
                }`}
                title={f.title}
              >
                {f.code}
              </span>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="text-sm font-semibold">
            ${contract.value.toLocaleString()}
          </div>
          <div className={`rounded px-2 py-0.5 text-[11px] font-medium ${urgency}`}>
            {daysOut > 0 ? `${daysOut} days left` : daysOut === 0 ? "due today" : "closed"}
          </div>
          <div className="text-[10px] text-zinc-400">{contract.responseDate}</div>
        </div>
      </button>
      {open && (
        <div className="border-t border-black/5 bg-zinc-50/50 px-5 py-4">
          <p className="text-sm text-zinc-700">{contract.description}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-zinc-600 sm:grid-cols-4">
            <div>
              <div className="font-medium text-zinc-500">Location</div>
              <div>{contract.location}</div>
            </div>
            <div>
              <div className="font-medium text-zinc-500">Posted</div>
              <div>{contract.postedDate}</div>
            </div>
            <div>
              <div className="font-medium text-zinc-500">FSC codes</div>
              <div>
                {contract.fscCodeDetails.map((f) => f.title).join(", ")}
              </div>
            </div>
            <div>
              <div className="font-medium text-zinc-500">Value</div>
              <div>${contract.value.toLocaleString()}</div>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function FilterStub({ label }: { label: string }) {
  return (
    <span
      className="cursor-not-allowed rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-400"
      title="Coming soon"
    >
      {label}
    </span>
  );
}

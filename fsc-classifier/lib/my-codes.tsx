"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "fsc-classifier:my-codes";

type MyCodesCtx = {
  codes: string[];
  hydrated: boolean;        // true once localStorage has been read (for SSR/hydration)
  has: (code: string) => boolean;
  add: (code: string) => void;
  addMany: (codes: string[]) => void;
  remove: (code: string) => void;
  toggle: (code: string) => void;
  clear: () => void;
};

const Ctx = createContext<MyCodesCtx | null>(null);

export function MyCodesProvider({ children }: { children: React.ReactNode }) {
  const [codes, setCodes] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage once on mount.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCodes(parsed.filter((c) => typeof c === "string"));
      }
    } catch {}
    setHydrated(true);
  }, []);

  // Persist on change.
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(codes));
    } catch {}
  }, [codes, hydrated]);

  // Sync across tabs.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) : [];
        if (Array.isArray(parsed)) setCodes(parsed.filter((c) => typeof c === "string"));
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const codeSet = useMemo(() => new Set(codes), [codes]);

  const has = useCallback((c: string) => codeSet.has(c), [codeSet]);
  const add = useCallback((c: string) => setCodes((cur) => (cur.includes(c) ? cur : [...cur, c])), []);
  const addMany = useCallback((cs: string[]) => {
    setCodes((cur) => {
      const existing = new Set(cur);
      const merged = [...cur];
      for (const c of cs) if (!existing.has(c)) { merged.push(c); existing.add(c); }
      return merged;
    });
  }, []);
  const remove = useCallback((c: string) => setCodes((cur) => cur.filter((x) => x !== c)), []);
  const toggle = useCallback(
    (c: string) => setCodes((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c])),
    [],
  );
  const clear = useCallback(() => setCodes([]), []);

  const value = useMemo<MyCodesCtx>(
    () => ({ codes, hydrated, has, add, addMany, remove, toggle, clear }),
    [codes, hydrated, has, add, addMany, remove, toggle, clear],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMyCodes() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useMyCodes must be used inside MyCodesProvider");
  return ctx;
}

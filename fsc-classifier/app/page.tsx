"use client";

import Image from "next/image";
import { useState } from "react";

export default function Home() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  const [notes, setNotes] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);

  return (
    <div className="min-h-full bg-[#f6f6f6] text-[#12171a]">
      <header className="bg-[#12171a] text-white shadow-sm">
        <div className={`${pageX} flex items-center gap-3 py-4`}>
          <Image src="/sp-logo-white.png" alt="SalesPatriot" width={30} height={30} priority />
          <div className="flex items-baseline gap-2.5">
            <span className="text-base font-semibold tracking-tight">SalesPatriot</span>
            <span className="hidden sm:inline text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">FSC Classifier</span>
          </div>
        </div>
      </header>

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
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              console.log({ name, url, emailDomain, notes, pdf: pdf?.name });
            }}
          >
            <Field label="Company name" required>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="Acme Corp"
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
                />
              </Field>

              <Field label="Email domain">
                <input
                  type="text"
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  className={inputClass}
                  placeholder="example.com"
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
              />
            </Field>

            <Field label="Capabilities PDF">
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdf(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-zinc-700 file:mr-3 file:rounded file:border-0 file:bg-[#f6f6f6] file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-zinc-200"
              />
            </Field>

            <div className="flex items-center justify-between border-t border-black/5 pt-5">
              <p className="text-xs text-zinc-500">Wiring coming in the next step.</p>
              <button
                type="submit"
                disabled
                className="rounded-md bg-[#1957ea] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1447c4] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Classify
              </button>
            </div>
          </form>
        </div>

        <footer className="mt-10 flex items-center justify-between text-xs text-zinc-500">
          <span>Prototype · FSC Classifier · {new Date().getFullYear()}</span>
          <a href="/search" className="hover:text-[#1957ea]">Search FSC codes →</a>
        </footer>
      </main>
    </div>
  );
}

const pageX = "px-[9%]"; // shared horizontal edge for header + main (~3/5 of original centered-form margin)

const inputClass =
  "block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-[#12171a] shadow-sm outline-none transition-colors placeholder:text-zinc-400 focus:border-[#1957ea] focus:ring-2 focus:ring-[#1957ea]/20";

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

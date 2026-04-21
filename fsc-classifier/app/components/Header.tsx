"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMyCodes } from "../../lib/my-codes";

export function Header({ right }: { right?: React.ReactNode }) {
  const { codes, hydrated } = useMyCodes();
  const pathname = usePathname();

  const navLink = (href: string, label: string, extraActive = false) => {
    const active = pathname === href || extraActive;
    return (
      <Link
        href={href}
        className={`hover:text-white/90 ${active ? "text-white" : "text-white/60"}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="bg-[#12171a] text-white shadow-sm">
      <div className="flex items-center justify-between px-[9%] py-4">
        <Link href="/" className="flex items-center gap-3 hover:opacity-90">
          <Image src="/sp-logo-white.png" alt="SalesPatriot" width={30} height={30} priority />
          <div className="flex items-baseline gap-2.5">
            <span className="text-base font-semibold tracking-tight">SalesPatriot</span>
            <span className="hidden sm:inline text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">
              FSC Classifier
            </span>
          </div>
        </Link>
        <nav className="flex items-center gap-5 text-xs">
          {navLink("/", "Classify", pathname === "/")}
          {navLink("/search", "Search")}
          <Link
            href="/contracts"
            className={`inline-flex items-center gap-1.5 hover:text-white/90 ${
              pathname === "/contracts" ? "text-white" : "text-white/60"
            }`}
          >
            Contracts
            {hydrated && codes.length > 0 && (
              <span className="inline-flex items-center justify-center rounded-full bg-[#1957ea] px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                {codes.length}
              </span>
            )}
          </Link>
          {right && <span className="ml-2 flex items-center gap-4 text-white/60">{right}</span>}
        </nav>
      </div>
    </header>
  );
}

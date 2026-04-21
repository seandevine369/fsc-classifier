"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMyCodes } from "../../lib/my-codes";

export function Header({ right }: { right?: React.ReactNode }) {
  const { codes, hydrated } = useMyCodes();
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(href + "/");
  };

  const NavLink = ({ href, label, badge }: { href: string; label: string; badge?: React.ReactNode }) => {
    const active = isActive(href);
    return (
      <Link
        href={href}
        className={`relative inline-flex items-center gap-1.5 py-4 text-sm font-medium transition-colors ${
          active ? "text-white" : "text-white/60 hover:text-white/90"
        }`}
      >
        {label}
        {badge}
        {active && (
          <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-t bg-[#1957ea]" />
        )}
      </Link>
    );
  };

  return (
    <header className="bg-[#12171a] text-white">
      <div className="flex items-center justify-between gap-6 px-[9%]">
        <Link href="/" className="flex items-center gap-3 py-4 hover:opacity-90">
          <Image src="/sp-logo-white.png" alt="SalesPatriot" width={30} height={30} priority />
          <div className="flex items-baseline gap-2.5">
            <span className="text-base font-semibold tracking-tight">SalesPatriot</span>
            <span className="hidden sm:inline text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">
              FSC Classifier
            </span>
          </div>
        </Link>
        <nav className="flex items-center gap-7">
          <NavLink href="/" label="Classify" />
          <NavLink href="/search" label="Search" />
          <NavLink
            href="/contracts"
            label="Contracts"
            badge={
              hydrated && codes.length > 0 ? (
                <span className="inline-flex items-center justify-center rounded-full bg-[#1957ea] px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                  {codes.length}
                </span>
              ) : null
            }
          />
          {right && <span className="ml-1 flex items-center gap-4 text-xs text-white/60">{right}</span>}
        </nav>
      </div>
    </header>
  );
}

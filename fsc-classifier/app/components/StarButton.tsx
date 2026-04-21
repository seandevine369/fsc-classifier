"use client";

import { useMyCodes } from "../../lib/my-codes";

export function StarButton({ code, size = 18 }: { code: string; size?: number }) {
  const { has, toggle, hydrated } = useMyCodes();
  const saved = hydrated && has(code);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(code);
      }}
      aria-label={saved ? `Remove ${code} from My codes` : `Add ${code} to My codes`}
      title={saved ? "Saved — click to remove" : "Add to My codes"}
      className={`shrink-0 rounded p-1 transition-colors ${
        saved ? "text-[#1957ea] hover:text-[#1447c4]" : "text-zinc-300 hover:text-zinc-500"
      }`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      </svg>
    </button>
  );
}

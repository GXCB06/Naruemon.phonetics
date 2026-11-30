"use client";

import { SECONDARY, STRESS } from "@/lib/ipa/practice";

/** One IPA symbol button. Shared by the original IPA practice and the two word-stress modes. */
export function IpaTile({
  sym,
  state,
  ghost,
  onClick,
  disabled,
  small,
}: {
  sym: string;
  state?: "good" | "bad";
  ghost?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  small?: boolean;
}) {
  const tone = state === "bad" ? "border-bad bg-bad-soft" : state === "good" ? "border-good bg-good-soft" : "border-line bg-card";
  const label = sym === STRESS ? "primary stress mark" : sym === SECONDARY ? "secondary stress mark" : sym;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`ipa inline-grid touch-manipulation place-items-center rounded-2xl border-2 border-b-4 text-ink transition-transform active:translate-y-0.5 active:border-b-2 disabled:opacity-100 ${tone} ${
        small ? "h-12 min-w-0 text-2xl" : "h-14 min-w-12 px-2.5 text-3xl max-sm:h-12 max-sm:min-w-11 max-sm:text-[1.6rem]"
      } ${ghost ? "invisible" : ""}`}
    >
      {sym}
    </button>
  );
}

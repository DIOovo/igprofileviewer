import { isAdEnabled } from "@/lib/ads";

export type AdSlotVariant = "leaderboard" | "rectangle";

interface AdSlotProps {
  variant: AdSlotVariant;
  className?: string;
  label?: string;
}

/**
 * Placeholder ad slot. Reserves fixed height up front so third-party
 * ads do not cause layout shift when loaded later. No ad network is
 * wired up yet.
 *
 *   leaderboard: 728×90 (desktop) / 468×60 (tablet) / 320×100 (mobile)
 *   rectangle:   336×280 (desktop) / 300×250 (mobile)
 */
export default function AdSlot({
  variant,
  className = "",
  label = "Advertisement",
}: AdSlotProps) {
  if (!isAdEnabled()) return null;

  const isLeaderboard = variant === "leaderboard";

  return (
    <div
      className={`flex w-full items-center justify-center ${className}`}
      aria-label={label}
    >
      <div
        className={`flex w-full max-w-xs items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white text-slate-300 sm:max-w-md ${
          isLeaderboard
            ? "h-[100px] sm:h-[60px] lg:h-[90px] lg:max-w-[728px]"
            : "h-[250px] lg:h-[280px] lg:max-w-[336px]"
        }`}
      >
        <span className="select-none text-xs font-medium uppercase tracking-widest">
          {label}
        </span>
      </div>
    </div>
  );
}
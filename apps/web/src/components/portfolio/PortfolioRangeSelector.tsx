
"use client";

import {
  PORTFOLIO_RANGES,
  type PortfolioRange,
} from "@/lib/portfolio-range";

type Props = {
  value: PortfolioRange;
  onChange: (range: PortfolioRange) => void;
  disabled?: boolean;
};

export default function PortfolioRangeSelector({
  value,
  onChange,
  disabled = false,
}: Props) {
  return (
    <div
      role="group"
      aria-label="Portfolio date range"
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#151B18] p-1"
    >
      {PORTFOLIO_RANGES.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={value === item.value}
          disabled={disabled}
          onClick={() => onChange(item.value)}
          className={`min-w-11 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:px-4 ${
            value === item.value
              ? "bg-[#B8F45A] text-[#0B0F0E]"
              : "text-[#96A39A] hover:bg-white/5 hover:text-white"
          } disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

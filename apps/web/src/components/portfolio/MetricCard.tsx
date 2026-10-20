
"use client";

import type { LucideIcon } from "lucide-react";

type MetricCardProps = {
  label: string;
  value: string | number;
  icon: LucideIcon;
  description?: string;
  onClick?: () => void;
  expanded?: boolean;
  controls?: string;
};

export default function MetricCard({
  label,
  value,
  icon: Icon,
  description,
  onClick,
  expanded,
  controls,
}: MetricCardProps) {
  const content = (
    <>
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="pr-metric-label uppercase">
          {label}
        </p>

        <Icon
          size={19}
          strokeWidth={1.8}
          className={
            onClick
              ? "shrink-0 text-[#B8F45A]"
              : "shrink-0 text-[#96A39A]"
          }
          aria-hidden="true"
        />
      </div>

      <p className="pr-metric-value break-words">
        {value}
      </p>

      {description && (
        <p
          className={`mt-2 text-xs ${
            onClick
              ? "text-[#B8F45A]"
              : "text-[#68776D]"
          }`}
        >
          {description}
        </p>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={expanded}
        aria-controls={controls}
        className={`pr-card-interactive w-full cursor-pointer p-5 text-left sm:p-6 ${
          expanded
            ? "border-[#B8F45A]/50"
            : ""
        }`}
      >
        {content}
      </button>
    );
  }

  return (
    <article className="pr-card min-w-0 p-5 sm:p-6">
      {content}
    </article>
  );
}

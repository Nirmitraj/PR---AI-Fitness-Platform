
"use client";

import type { WeightUnit } from "@/lib/weight";

type Props = {
  value: WeightUnit;
  onChange: (unit: WeightUnit) => void;
  disabled?: boolean;
};

export default function WeightUnitSelector({
  value,
  onChange,
  disabled = false,
}: Props) {
  return (
    <div
      role="group"
      aria-label="Preferred weight unit"
      className="inline-flex rounded-xl border border-white/10 bg-[#151B18] p-1"
    >
      {(["kg", "lbs"] as const).map((unit) => (
        <button
          key={unit}
          type="button"
          aria-pressed={value === unit}
          disabled={disabled}
          onClick={() => onChange(unit)}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
            value === unit
              ? "bg-lime-400 text-black"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {unit}
        </button>
      ))}
    </div>
  );
}

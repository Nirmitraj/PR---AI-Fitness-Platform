
export const PORTFOLIO_RANGES = [
  { value: "7", label: "1W" },
  { value: "30", label: "1M" },
  { value: "90", label: "3M" },
  { value: "180", label: "6M" },
  { value: "365", label: "1Y" },
  { value: "all", label: "ALL" },
] as const;

export type PortfolioRange =
  (typeof PORTFOLIO_RANGES)[number]["value"];

export function rangeLabel(
  range: PortfolioRange
): string {
  return (
    PORTFOLIO_RANGES.find(
      (item) => item.value === range
    )?.label ?? "1M"
  );
}

export function rangeDescription(
  range: PortfolioRange
): string {
  if (range === "all") {
    return "All recorded workouts";
  }

  return `Last ${Number(range)} days`;
}

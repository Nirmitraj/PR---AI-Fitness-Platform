
export type WeightUnit = "kg" | "lbs";

const POUNDS_PER_KG = 2.2046226218487757;

export function fromKg(
  kilograms: number,
  unit: WeightUnit
): number {
  return unit === "lbs"
    ? kilograms * POUNDS_PER_KG
    : kilograms;
}

export function toKg(
  value: number,
  unit: WeightUnit
): number {
  return unit === "lbs"
    ? value / POUNDS_PER_KG
    : value;
}

export function roundForInput(value: number) {
  return Math.round(value * 10000) / 10000;
}

export function formatWeight(
  kilograms: number,
  unit: WeightUnit,
  decimals = 1
): string {
  return `${fromKg(kilograms, unit).toLocaleString(
    "en-US",
    {
      maximumFractionDigits: decimals,
    }
  )} ${unit}`;
}

export function formatVolume(
  kilogramVolume: number,
  unit: WeightUnit
): string {
  return formatWeight(kilogramVolume, unit, 1);
}

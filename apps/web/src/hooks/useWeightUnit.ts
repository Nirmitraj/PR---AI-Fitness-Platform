
"use client";

import { useCallback, useEffect, useState } from "react";
import type { WeightUnit } from "@/lib/weight";

export function useWeightUnit() {
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch("/api/preferences", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load weight preference");
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          if (
            data.weight_unit !== "kg" &&
            data.weight_unit !== "lbs"
          ) {
            throw new Error("Unexpected weight preference");
          }

          setUnit(data.weight_unit);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Could not load weight preference");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => controller.abort();
  }, []);

  const updateUnit = useCallback(
    async (nextUnit: WeightUnit) => {
      if (saving || loading || error) return false;
      if (nextUnit === unit) return true;

      setSaving(true);
      setError("");

      try {
        const response = await fetch("/api/preferences", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            weight_unit: nextUnit,
          }),
        });

        if (!response.ok) {
          throw new Error("Could not save preference");
        }

        setUnit(nextUnit);
        return true;
      } catch {
        setError("Could not save preference");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [unit, saving, loading, error]
  );

  return {
    unit,
    loading,
    saving,
    error,
    updateUnit,
  };
}

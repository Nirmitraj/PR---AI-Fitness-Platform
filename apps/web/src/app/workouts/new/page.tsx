
"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import WorkoutSuggestions from "@/components/training-studio/WorkoutSuggestions";
import {
  ArrowLeft,
  Plus,
  Search,
  Trash2,
  Loader2,
  Check,
} from "lucide-react";
import { useWeightUnit } from "@/hooks/useWeightUnit";
import HeyPerryLogger from "@/components/voice/HeyPerryLogger";
import {
  fromKg,
  toKg,
  roundForInput,
} from "@/lib/weight";

type CatalogExercise = {
  id: string;
  name: string;
  equipment: string | null;
  primaryMuscles: string[];
};

type WorkoutSet = {
  id: number;
  weight: string;
  reps: string;
};

type SelectedExercise = {
  id: string;
  name: string;
  sets: WorkoutSet[];
};

const API_URL =
  "http://127.0.0.1:8000/api/v1";

let nextSetId = 0;

function newSet(): WorkoutSet {
  return {
    id: ++nextSetId,
    weight: "",
    reps: "",
  };
}

function WorkoutPageContent() {
  const router = useRouter();

  const [name, setName] = useState("New Workout");
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CatalogExercise[]>([]);
  const [selected, setSelected] = useState<SelectedExercise[]>([]);

  const [showSearch, setShowSearch] = useState(false);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingWorkoutId, setEditingWorkoutId] = useState<
  string | null
>(null);

const [loadingExisting, setLoadingExisting] = useState(
  () =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("edit")
);
const [editLoadFailed, setEditLoadFailed] = useState(false);
const {
  unit,
  loading: unitLoading,
  error: unitError,
} = useWeightUnit();

  useEffect(() => {
    if (!showSearch) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setSearching(true);

      try {
        const params = new URLSearchParams({
          search,
          limit: "20",
        });

        const response = await fetch(
          `${API_URL}/exercises?${params}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Search failed");
        }

        const data = await response.json();

        setResults(data.exercises);
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, showSearch]);


useEffect(() => {
  if (unitLoading || unitError) return;
  const id = new URLSearchParams(
    window.location.search
  ).get("edit");

  if (!id) {
    return;
  }

  const controller = new AbortController();

  async function loadExistingWorkout() {
    // The async boundary prevents synchronous effect state updates.
    await Promise.resolve();
    if (controller.signal.aborted) return;

    setLoadingExisting(true);
    setError("");
    setEditLoadFailed(false);

    try {
      const response = await fetch(
        `/api/workout-insights/history/${id}`,
        {
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error("Unable to load saved workout");
      }

      const data = await response.json();

      const missingMapping = data.exercises.some(
        (exercise: { catalog_id: string | null }) =>
          !exercise.catalog_id
      );

      if (missingMapping) {
        throw new Error(
          "This workout contains an older exercise " +
          "without a catalog mapping. Editing is unavailable."
        );
      }

      const exercises: SelectedExercise[] =
        data.exercises.map(
          (exercise: {
            catalog_id: string;
            name: string;
            sets: {
              weight_kg: number;
              reps: number;
            }[];
          }) => ({
            id: exercise.catalog_id,
            name: exercise.name,
            sets: exercise.sets.map((set) => ({
              id: ++nextSetId,
              weight: String(roundForInput(fromKg(set.weight_kg, unit))),
              reps: String(set.reps),
            })),
          })
        );

      if (controller.signal.aborted) return;

      setName(data.name);
      setSelected(exercises);
      setEditingWorkoutId(id);
    } catch (err) {
      if (!controller.signal.aborted) {
        setEditLoadFailed(true);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load workout"
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingExisting(false);
      }
    }
  }

  loadExistingWorkout();

  return () => controller.abort();
}, [unitLoading, unitError, unit]);


  // PR_ROUTINE_PRELOAD_V2: react to route query changes, including same-page Start links.
  const searchParams = useSearchParams();
  const routineQuery = searchParams.toString();
  const [targetReps, setTargetReps] = useState<Record<number, string>>({});
  const [routineLoading, setRoutineLoading] = useState(false);
  useEffect(() => {
    if (unitLoading || unitError || editingWorkoutId) return;
    const q = new URLSearchParams(routineQuery);
    if (q.has("edit")) return;
    const template = q.get("template");
    const plan = q.get("plan");
    const day = q.get("day");
    if (!template && !(plan && day)) return;
    const controller = new AbortController();
    // Async boundary prevents synchronous setState-in-effect lint errors.
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setRoutineLoading(true);
      setError("");
      try {
        const url = template
          ? `/api/workout-templates/${encodeURIComponent(template)}`
          : `/api/training-plans/${encodeURIComponent(plan!)}`;
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw Error(typeof data.detail === "string" ? data.detail : (data.error ?? "Unable to load routine"));
        const session = template ? data : (data.workouts ?? []).find((w: { id: string }) => w.id === day);
        if (!session) throw Error("The selected plan day was not found.");
        if (!Array.isArray(session.exercises) || session.exercises.length === 0) {
          throw Error("This routine has no exercises.");
        }
        const catalogResponse = await fetch("/api/training-plans/catalog", { signal: controller.signal, cache: "no-store" });
        if (!catalogResponse.ok) throw Error("Couldn't load exercise catalog for this routine.");
        const catalogData = await catalogResponse.json();
        const names = new Map<string, string>(
          (catalogData.exercises ?? []).map((e: { id: string; name: string }) => [e.id, e.name])
        );
        const placeholders: Record<number, string> = {};
        const chosen: SelectedExercise[] = session.exercises.map((e: {
          catalog_id: string; name?: string; sets: number; reps_min: number; reps_max: number;
        }) => {
          if (!e.catalog_id || !Number.isInteger(e.sets) || e.sets < 1 || e.sets > 30) {
            throw Error("The selected routine contains invalid exercise details.");
          }
          const rows = Array.from({ length: e.sets }, () => {
            const row = newSet();
            placeholders[row.id] = e.reps_min === e.reps_max
              ? String(e.reps_min) : `${e.reps_min}–${e.reps_max}`;
            return row;
          });
          return {
            id: e.catalog_id,
            name: e.name || names.get(e.catalog_id) || e.catalog_id,
            sets: rows,
          };
        });
        if (controller.signal.aborted) return;
        setSelected(chosen);
        setTargetReps(placeholders);
        setName(template ? (session.name ?? "Saved Workout") : (session.title ?? "Planned Workout"));
        setShowSearch(false);
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Unable to preload routine");
      } finally {
        if (!controller.signal.aborted) setRoutineLoading(false);
      }
    });
    return () => controller.abort();
  }, [routineQuery, unitLoading, unitError, editingWorkoutId]);

  function addExercise(exercise: CatalogExercise) {
    if (selected.some((item) => item.id === exercise.id)) {
      setShowSearch(false);
      return;
    }

    setSelected((current) => [
      ...current,
      {
        id: exercise.id,
        name: exercise.name,
        sets: [newSet()],
      },
    ]);

    setSearch("");
    setShowSearch(false);
    setError("");
  }

  function addVoiceSet({ exercise, weight, reps }: {
    exercise: { id: string; name: string };
    weight: number;
    reps: number;
  }) {
    setSelected((current) => {
      const existing = current.find((item) => item.id === exercise.id);
      const set = { id: ++nextSetId, weight: String(weight), reps: String(reps) };
      return existing
        ? current.map((item) => item.id === exercise.id
            ? { ...item, sets: [...item.sets, set] }
            : item)
        : [...current, { id: exercise.id, name: exercise.name, sets: [set] }];
    });
    setError("");
  }

  function updateSet(
    exerciseId: string,
    setId: number,
    field: "weight" | "reps",
    value: string
  ) {
    setSelected((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.map((set) =>
                set.id === setId
                  ? { ...set, [field]: value }
                  : set
              ),
            }
          : exercise
      )
    );
  }

  function addSet(exerciseId: string) {
    setSelected((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? {
              ...exercise,
              sets: [...exercise.sets, newSet()],
            }
          : exercise
      )
    );
  }

  function removeSet(exerciseId: string, setId: number) {
    setSelected((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.filter(
                (set) => set.id !== setId
              ),
            }
          : exercise
      )
    );
  }

  function removeExercise(exerciseId: string) {
    setSelected((current) =>
      current.filter((exercise) => exercise.id !== exerciseId)
    );
  }


async function finishWorkout() {
  if (loadingExisting || saving) return;

  setError("");

  const requestedEditId = new URLSearchParams(
    window.location.search
  ).get("edit");

  if (requestedEditId && !editingWorkoutId) {
    setError(
      "Cannot save: existing workout did not load."
    );
    return;
  }

  if (!name.trim()) {
    setError("Enter a workout name.");
    return;
  }

  if (selected.length === 0) {
    setError("Add at least one exercise.");
    return;
  }

    const valid = selected.every(
      (exercise) =>
        exercise.sets.length > 0 &&
        exercise.sets.every((set) => {
          const weight = Number(set.weight);
          const reps = Number(set.reps);

          return (
            set.weight.trim() !== "" &&
            set.reps.trim() !== "" &&
            Number.isFinite(weight) &&
            weight >= 0 &&
            weight <= 10000 &&
            Number.isInteger(reps) &&
            reps >= 1 &&
            reps <= 1000
          );
        })
    );

    if (!valid) {
      setError(
        `Every set needs a valid weight (${unit}) and reps.`
      );
      return;
    }

    const payload = {
      name: name.trim(),
      exercises: selected.map((exercise) => ({
        catalog_id: exercise.id,
        sets: exercise.sets.map((set) => ({
          weight_kg: roundForInput(toKg(Number(set.weight), unit)),
          reps: Number(set.reps),
        })),
      })),
    };

    setSaving(true);

    try {

const endpoint = editingWorkoutId
  ? `/api/workouts/${editingWorkoutId}`
  : "/api/workouts";

const method = editingWorkoutId
  ? "PUT"
  : "POST";

const response = await fetch(endpoint, {
  method,
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

const data = await response.json();

if (!response.ok) {
  throw new Error(
    typeof data.detail === "string"
      ? data.detail
      : data.error || "Failed to save workout"
  );
}

router.push("/history");
router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save workout"
      );
    } finally {
      setSaving(false);
    }
  }

  const volume = selected.reduce(
    (total, exercise) =>
      total +
      exercise.sets.reduce(
        (sum, set) =>
          sum +
          (Number(set.weight) || 0) *
            (Number(set.reps) || 0),
        0
      ),
    0
  );

  return (
    <main className="min-h-screen bg-[#0B0F0E] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <button
          type="button"
          onClick={() => router.push("/portfolio")}
          className="mb-7 flex items-center gap-2 text-gray-400 hover:text-white"
        >
          <ArrowLeft size={18} />
          Back to Portfolio
        </button>

<h1 className="mb-6 text-3xl font-bold">
  {loadingExisting
    ? "Loading Workout..."
    : editingWorkoutId
      ? "Edit Workout"
      : editLoadFailed
        ? "Unable to Edit Workout"
        : "New Workout"}
</h1>

{/* PR_SIDE_BY_SIDE_START: suggestions left, Perry right */}
        <div className="mb-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0"><WorkoutSuggestions/></div>
          <div className="min-w-0"><HeyPerryLogger
  unit={unit}
  disabled={
    loadingExisting ||
    unitLoading ||
    !!unitError ||
    saving ||
    editLoadFailed
  }
  onConfirm={addVoiceSet}
  onFinishWorkout={() => {
    void finishWorkout();
  }}
/></div>
        </div>

        {routineLoading && (
          <p role="status" className="mb-4 rounded-xl border border-lime-400/30 p-3 text-sm text-lime-300">
            Loading exercises and planned sets…
          </p>
        )}
        <label className="mb-2 block text-sm text-gray-400">
          Workout Name
        </label>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          className="mb-7 w-full rounded-xl border border-white/10 bg-[#151B18] p-4 outline-none focus:border-lime-400"
        />

        <div className="space-y-5">
          {selected.map((exercise) => (
            <section
              key={exercise.id}
              className="rounded-2xl border border-white/10 bg-[#151B18] p-5"
            >
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-semibold">
                  {exercise.name}
                </h2>

                <button
                  type="button"
                  aria-label={`Remove ${exercise.name}`}
                  onClick={() => removeExercise(exercise.id)}
                  className="text-gray-400 hover:text-red-400"
                >
                  <Trash2 size={18} />
                </button>
              </div>

              <div className="mb-3 grid grid-cols-[40px_1fr_1fr_35px] gap-3 text-xs text-gray-400">
                <span>Set</span>
                <span>Weight ({unit})</span>
                <span>Reps</span>
                <span />
              </div>

              {exercise.sets.map((set, index) => (
                <div
                  key={set.id}
                  className="mb-3 grid grid-cols-[40px_1fr_1fr_35px] items-center gap-3"
                >
                  <span className="text-sm">
                    {index + 1}
                  </span>

                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    placeholder="0"
                    aria-label={`${exercise.name} set ${index + 1} weight in ${unit}`}
                    value={set.weight}
                    onChange={(e) =>
                      updateSet(
                        exercise.id,
                        set.id,
                        "weight",
                        e.target.value
                      )
                    }
                    className="min-w-0 rounded-lg border border-white/10 bg-[#0B0F0E] p-3 outline-none focus:border-lime-400"
                  />

                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    placeholder={targetReps[set.id] ?? "Reps performed"}
                    aria-label={`${exercise.name} set ${index + 1} reps`}
                    value={set.reps}
                    onChange={(e) =>
                      updateSet(
                        exercise.id,
                        set.id,
                        "reps",
                        e.target.value
                      )
                    }
                    className="min-w-0 rounded-lg border border-white/10 bg-[#0B0F0E] p-3 outline-none focus:border-lime-400"
                  />

                  <button
                    type="button"
                    aria-label={`Remove set ${index + 1}`}
                    onClick={() =>
                      removeSet(exercise.id, set.id)
                    }
                    className="text-gray-500 hover:text-red-400"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() => addSet(exercise.id)}
                className="mt-2 flex items-center gap-2 text-sm text-lime-400"
              >
                <Plus size={16} />
                Add Set
              </button>
            </section>
          ))}
        </div>

        {showSearch ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#151B18] p-5">
            <div className="mb-4 flex items-center gap-3">
              <Search size={18} className="text-gray-400" />

              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises..."
                className="w-full bg-transparent outline-none"
              />
            </div>

            {searching && (
              <Loader2
                className="mb-3 animate-spin text-lime-400"
                size={18}
              />
            )}

            <div className="max-h-72 space-y-2 overflow-y-auto">
              {results.map((exercise) => (
                <button
                  key={exercise.id}
                  type="button"
                  onClick={() => addExercise(exercise)}
                  className="flex w-full items-center justify-between rounded-lg bg-[#0B0F0E] p-3 text-left hover:bg-[#263129]"
                >
                  <div>
                    <p className="font-medium">
                      {exercise.name}
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      {exercise.primaryMuscles?.join(", ")}
                      {" · "}
                      {exercise.equipment || "No equipment"}
                    </p>
                  </div>

                  <Plus size={18} className="text-lime-400" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowSearch(true)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-lime-400/50 p-4 text-lime-400 hover:bg-lime-400/10"
          >
            <Plus size={19} />
            Add Exercise
          </button>
        )}

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg bg-red-500/10 p-4 text-sm text-red-400"
          >
            {error}
          </p>
        )}

        <div className="mt-8 rounded-2xl bg-[#151B18] p-5">
          <div className="mb-5 flex items-center justify-between">
            <span className="text-gray-400">
              Total Training Volume
            </span>

            <span className="text-xl font-bold">
              {volume.toLocaleString()} {unit}
            </span>
          </div>


          <button
            type="button"
            onClick={finishWorkout}
            disabled={
                      saving ||
                      loadingExisting ||
                      unitLoading ||
                      !!unitError ||
                      editLoadFailed
                    }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 p-4 font-semibold text-black hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving || loadingExisting ? (
              <Loader2
                size={18}
                className="animate-spin"
              />
            ) : (
              <Check size={18} />
            )}

            {loadingExisting
              ? "Loading Workout..."
              : saving
                ? "Saving..."
                : editingWorkoutId
                  ? "Save Changes"
                  : "Finish Workout"}
          </button>

        </div>
      </div>
    </main>
  );
}

export default function NewWorkoutPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#0B0F0E] p-8 text-white">Loading workout…</main>}>
      <WorkoutPageContent />
    </Suspense>
  );
}

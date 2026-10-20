
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Loader2,
  Plus,
  Trophy,
  Pencil,
  Trash2,
  TrendingUp
} from "lucide-react";
import { useWeightUnit } from "@/hooks/useWeightUnit";
import {
  formatWeight as formatUserWeight,
} from "@/lib/weight";

type HistoryItem = {
  id: string;
  name: string;
  performed_at: string;
  exercise_count: number;
  set_count: number;
  volume_kg: number;
};

type HistoryResponse = {
  total: number;
  workouts: HistoryItem[];
};

type WorkoutDetail = {
  id: string;
  name: string;
  performed_at: string;
  exercises: {
    exercise_id: string;
    catalog_id: string | null;
    name: string;
    position: number;
    sets: {
      set_number: number;
      weight_kg: number;
      reps: number;
      volume_kg: number;
    }[];
  }[];
};

type RecordSet = {
  weight_kg: number;
  reps: number;
  volume_kg: number;
  performed_at: string;
  workout_id: string;
};

type ExerciseRecord = {
  exercise_id: string;
  exercise_name: string;
  heaviest_set: RecordSet | null;
  highest_volume_set: RecordSet | null;
};

type RecordsResponse = {
  exercise_count: number;
  records: ExerciseRecord[];
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function HistoryPage() {
  const [tab, setTab] = useState<"history" | "records">(
    "history"
  );

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [records, setRecords] = useState<ExerciseRecord[]>([]);

  const [openedId, setOpenedId] = useState<string | null>(null);
  const [details, setDetails] = useState<
    Record<string, WorkoutDetail>
  >({});

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(
  null
);
const {
  unit,
  loading: unitLoading,
  error: unitError,
} = useWeightUnit();

  const limit = 10;

  const loadData = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const endpoint =
          tab === "history"
            ? `/api/workout-insights/history?limit=${limit}&offset=${page * limit}`
            : "/api/workout-insights/records";

        const response = await fetch(endpoint, {
          cache: "no-store",
          signal,
        });

        if (!response.ok) {
          throw new Error(
            `Unable to load ${tab} (${response.status})`
          );
        }

        if (tab === "history") {
          const data: HistoryResponse = await response.json();
          if (signal.aborted) return;
          setHistory(data.workouts);
          setTotal(data.total);
        } else {
          const data: RecordsResponse = await response.json();
          if (signal.aborted) return;
          setRecords(data.records);
        }
      } catch (err) {
        if (!signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load data"
          );
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [tab, page]
  );

  useEffect(() => {
    const controller = new AbortController();

    // Start data loading after the synchronous effect setup.
    // This keeps state updates out of the effect's synchronous phase.
    async function startLoading() {
      await Promise.resolve();
      if (!controller.signal.aborted) {
        await loadData(controller.signal);
      }
    }

    void startLoading();
    return () => controller.abort();
  }, [loadData]);


async function deleteWorkout(id: string) {
  const confirmed = window.confirm(
    "Delete this workout permanently? " +
    "Its sets will be removed from your portfolio."
  );

  if (!confirmed) return;

  setDeletingId(id);
  setError("");

  try {
    const response = await fetch(
      `/api/workouts/${id}`,
      {
        method: "DELETE",
      }
    );

    if (!response.ok) {
      throw new Error(
        `Unable to delete workout (${response.status})`
      );
    }

    setHistory((current) =>
      current.filter((item) => item.id !== id)
    );

    setDetails((current) => {
      const updated = { ...current };
      delete updated[id];
      return updated;
    });

    setTotal((current) => Math.max(0, current - 1));
    setOpenedId(null);

    // Reload first page for a consistent history list.
    if (page !== 0) {
      setPage(0);
    } else {
      const controller = new AbortController();
      await loadData(controller.signal);
    }
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Unable to delete workout"
    );
  } finally {
    setDeletingId(null);
  }
}

  async function toggleWorkout(id: string) {
    if (openedId === id) {
      setOpenedId(null);
      return;
    }

    setOpenedId(id);

    if (details[id]) return;

    setDetailsLoading(true);

    try {
      const response = await fetch(
        `/api/workout-insights/history/${id}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Could not load workout details");
      }

      const data: WorkoutDetail = await response.json();

      setDetails((current) => ({
        ...current,
        [id]: data,
      }));
    } catch {
      setError("Unable to load workout details.");
    } finally {
      setDetailsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0B0F0E] px-5 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/portfolio"
          className="mb-7 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to Portfolio
        </Link>

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-lime-400">
              PR / Training
            </p>

            <h1 className="text-3xl font-bold">
              Your Training History
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Every workout, set, and personal record.
            </p>
          </div>

          <Link
            href="/workouts/new"
            className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-black hover:bg-lime-300"
          >
            <Plus size={18} />
            Start Workout
          </Link>
        </div>

        <div className="mb-7 flex gap-2 border-b border-white/10 pb-4">
          {([
            ["history", "Workout History", Dumbbell],
            ["records", "Personal Records", Trophy],
          ] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setTab(value);
                setError("");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
                tab === value
                  ? "bg-lime-400 text-black"
                  : "bg-[#1B241E] text-gray-300 hover:bg-[#29352C]"
              }`}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>

        {(loading || unitLoading) && (
          <div
            role="status"
            className="flex items-center gap-3 py-12 text-gray-400"
          >
            <Loader2 size={20} className="animate-spin" />
            Loading...
          </div>
        )}

        {unitError && (
          <p role="alert" className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300">
            {unitError}. Weight values are hidden until your preference loads.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300"
          >
            {error}
          </p>
        )}

        {!loading && !unitLoading && !unitError && tab === "history" && (
          <div className="space-y-4">
            {history.length === 0 && (
              <div className="rounded-2xl bg-[#151B18] p-10 text-center text-gray-400">
                No workouts recorded yet.
              </div>
            )}

            {history.map((workout) => (
              <section
                key={workout.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#151B18]"
              >
                <button
                  type="button"
                  onClick={() => toggleWorkout(workout.id)}
                  aria-expanded={openedId === workout.id}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-white/5"
                >
                  <div>
                    <h2 className="font-semibold">
                      {workout.name}
                    </h2>

                    <p className="mt-1 text-xs text-gray-400">
                      {formatDate(workout.performed_at)}
                    </p>

                    <p className="mt-3 text-sm text-gray-300">
                      {workout.exercise_count} exercises
                      {" · "}
                      {workout.set_count} sets
                      {" · "}
                      {formatUserWeight(workout.volume_kg, unit)} volume
                    </p>
                  </div>

                  {openedId === workout.id ? (
                    <ChevronUp className="shrink-0 text-lime-400" />
                  ) : (
                    <ChevronDown className="shrink-0 text-gray-400" />
                  )}
                </button>


                    {openedId === workout.id && (
                    <div className="border-t border-white/10 p-5">

                        {/* Loading indicator */}
                        {!details[workout.id] && detailsLoading && (
                        <p className="text-sm text-gray-400">
                            Loading exercises...
                        </p>
                        )}

                        {/* Exercise details */}
                        {details[workout.id]?.exercises.map(
                        (exercise, index) => (
                            <div
                            key={index}
                            className="mb-5 last:mb-0"
                            >


<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
  <h3 className="font-medium text-lime-400">
    {exercise.name}
  </h3>

  <Link
    href={
      exercise.exercise_id
        ? `/exercises/${exercise.exercise_id}/analytics`
        : "#"
    }
    onClick={(event) => {
      if (!exercise.exercise_id) {
        event.preventDefault();
      }
    }}
    aria-disabled={!exercise.exercise_id}
    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
      exercise.exercise_id
        ? "border-lime-400/40 bg-lime-400/10 text-lime-400 hover:bg-lime-400/20"
        : "cursor-not-allowed border-white/10 text-gray-500"
    }`}
  >
    <TrendingUp size={16} />
    {exercise.exercise_id
      ? "View Progress"
      : "Exercise ID Missing"}
  </Link>
</div>



                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                <thead className="text-left text-gray-400">
                                    <tr>
                                    <th className="pb-3">Set</th>
                                    <th className="pb-3">Weight</th>
                                    <th className="pb-3">Reps</th>
                                    <th className="pb-3">Volume</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {exercise.sets.map((set) => (
                                    <tr
                                        key={set.set_number}
                                        className="border-t border-white/10"
                                    >
                                        <td className="py-3">
                                        {set.set_number}
                                        </td>

                                        <td>
                                        {formatUserWeight(set.weight_kg, unit)}
                                        </td>

                                        <td>{set.reps}</td>

                                        <td>
                                        {formatUserWeight(set.volume_kg, unit)}
                                        </td>
                                    </tr>
                                    ))}
                                </tbody>
                                </table>
                            </div>
                            </div>
                        )
                        )}

                        {/* Workout actions — displayed only once */}
                        {details[workout.id] && (
                        <div className="mt-6 flex flex-wrap gap-3 border-t border-white/10 pt-5">
                            <Link
                            href={`/workouts/new?edit=${workout.id}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/10"
                            >
                            <Pencil size={16} />
                            Edit Workout
                            </Link>

                            <button
                            type="button"
                            onClick={() => deleteWorkout(workout.id)}
                            disabled={deletingId === workout.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                            >
                            <Trash2 size={16} />

                            {deletingId === workout.id
                                ? "Deleting..."
                                : "Delete Workout"}
                            </button>
                        </div>
                        )}
                    </div>
                    )}

              </section>
            ))}

            {total > limit && (
              <div className="flex items-center justify-center gap-4 pt-5">
                <button
                  disabled={page === 0}
                  onClick={() => {
                    setPage((p) => p - 1);
                    setOpenedId(null);
                  }}
                  className="rounded-lg bg-[#1B241E] px-4 py-2 disabled:opacity-40"
                >
                  Previous
                </button>

                <span className="text-sm text-gray-400">
                  {page + 1} / {Math.ceil(total / limit)}
                </span>

                <button
                  disabled={(page + 1) * limit >= total}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setOpenedId(null);
                  }}
                  className="rounded-lg bg-[#1B241E] px-4 py-2 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}

        {!loading && !unitLoading && !unitError && tab === "records" && (
          <div className="grid gap-4 md:grid-cols-2">
            {records.length === 0 && (
              <div className="rounded-2xl bg-[#151B18] p-10 text-gray-400">
                Log your first workout to establish records.
              </div>
            )}

            {records.map((record) => (
              <section
                key={record.exercise_id}
                className="rounded-2xl border border-white/10 bg-[#151B18] p-5"
              >
                <div className="mb-5 flex items-center gap-2">
                  <Trophy size={19} className="text-lime-400" />
                  <h2 className="font-semibold">
                    {record.exercise_name}
                  </h2>
                </div>

                {record.heaviest_set && (
                  <div className="mb-5">
                    <p className="mb-2 text-xs text-gray-400">
                      Heaviest Set
                    </p>

                    <p className="text-2xl font-bold">
                      {formatUserWeight(
                        record.heaviest_set.weight_kg, unit
                      )}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      {record.heaviest_set.reps} reps
                      {" · "}
                      {formatDate(
                        record.heaviest_set.performed_at
                      )}
                    </p>
                  </div>
                )}

                {record.highest_volume_set && (
                  <div>
                    <p className="mb-2 text-xs text-gray-400">
                      Highest-Volume Set
                    </p>

                    <p className="text-xl font-semibold text-lime-400">
                      {formatUserWeight(
                        record.highest_volume_set.volume_kg, unit
                      )}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      {record.highest_volume_set.reps} reps
                      {" · "}
                      {formatDate(
                        record.highest_volume_set.performed_at
                      )}
                    </p>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}


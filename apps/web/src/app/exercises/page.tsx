
"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Dumbbell,
  ChevronRight,
  Loader2,
  X,
} from "lucide-react";

import ExerciseImageLoop from "@/components/ExerciseImageLoop";

type Exercise = {
  id: string;
  name: string;
  level: string | null;
  category: string;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  images: string[];
};

type ExerciseResponse = {
  total: number;
  limit: number;
  offset: number;
  exercises: Exercise[];
};

const API_URL = "http://127.0.0.1:8000/api/v1";

export default function ExercisesPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState("all");
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [equipment, setEquipment] = useState("all");
const [level, setLevel] = useState("all");
const [category, setCategory] = useState("all");

const [filterOptions, setFilterOptions] = useState({
  muscles: [] as string[],
  equipment: [] as string[],
  levels: [] as string[],
  categories: [] as string[],
});

const [hoveredExercise, setHoveredExercise] = useState<string | null>(
  null
);
useEffect(() => {
  const controller = new AbortController();

  async function loadFilters() {
    try {
      const response = await fetch(
        `${API_URL}/exercises/filters`,
        { signal: controller.signal }
      );

      if (!response.ok) {
        throw new Error("Failed to load filters");
      }

      setFilterOptions(await response.json());
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error("Filter loading error:", error);
      }
    }
  }

  loadFilters();

  return () => controller.abort();
}, []);

  const limit = 24;

  useEffect(() => {
    const controller = new AbortController();

    async function loadExercises() {
      setLoading(true);
      setError("");

      try {
const params = new URLSearchParams({
  search,
  limit: String(limit),
  offset: String(page * limit),
});

if (muscle !== "all") {
  params.set("muscle", muscle);
}

if (equipment !== "all") {
  params.set("equipment", equipment);
}

if (level !== "all") {
  params.set("level", level);
}

if (category !== "all") {
  params.set("category", category);
}


        const response = await fetch(
          `${API_URL}/exercises?${params}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error(
            `Failed to load exercises: ${response.status}`
          );
        }

        const data: ExerciseResponse = await response.json();

        setExercises(data.exercises);
        setTotal(data.total);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load exercises"
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    const timer = window.setTimeout(loadExercises, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, muscle,equipment, level, category, page]);

  function updateSearch(value: string) {
    setSearch(value);
    setPage(0);
  }

  return (
    <main className="min-h-screen bg-[#0B0F0E] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <header className="mb-8">
          <div className="mb-3 flex items-center gap-3">
            <div className="rounded-xl bg-lime-400 p-3 text-black">
              <Dumbbell size={28} />
            </div>

            <div>
              <h1 className="text-3xl font-bold">
                PR Exercise Library
              </h1>
              <p className="text-sm text-gray-400">
                Explore exercises and learn proper technique
              </p>
            </div>
          </div>

          <p className="text-sm text-lime-400">
            {total} matching exercises
          </p>
        </header>

        <div className="relative mb-6">
          <Search
            size={20}
            className="absolute left-4 top-3.5 text-gray-500"
          />

          <input
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
            placeholder="Search exercises..."
            className="w-full rounded-xl border border-white/10 bg-[#151B18] py-3 pl-12 pr-4 outline-none focus:border-lime-400"
          />
        </div>


<div className="mb-8 rounded-2xl border border-white/10 bg-[#151B18] p-5">
  <div className="mb-5 flex items-center justify-between">
    <h2 className="text-lg font-semibold">
      Advanced Filters
    </h2>

    <button
      type="button"
      onClick={() => {
        setMuscle("all");
        setEquipment("all");
        setLevel("all");
        setCategory("all");
        setSearch("");
        setPage(0);
      }}
      className="text-sm text-lime-400 hover:text-lime-300"
    >
      Clear All
    </button>
  </div>

  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {[
      {
        label: "Primary Muscle",
        value: muscle,
        options: filterOptions.muscles,
        onChange: setMuscle,
      },
      {
        label: "Equipment",
        value: equipment,
        options: filterOptions.equipment,
        onChange: setEquipment,
      },
      {
        label: "Difficulty",
        value: level,
        options: filterOptions.levels,
        onChange: setLevel,
      },
      {
        label: "Category",
        value: category,
        options: filterOptions.categories,
        onChange: setCategory,
      },
    ].map((filter) => (
      <label
        key={filter.label}
        className="flex flex-col gap-2"
      >
        <span className="text-sm text-gray-400">
          {filter.label}
        </span>

        <select
          value={filter.value}
          onChange={(event) => {
            filter.onChange(event.target.value);
            setPage(0);
          }}
          className="w-full rounded-xl border border-white/10 bg-[#0B0F0E] px-4 py-3 text-sm capitalize text-white outline-none focus:border-lime-400"
        >
          <option value="all">
            All {filter.label}
          </option>

          {filter.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    ))}
  </div>
</div>


        {loading && (
          <div className="flex items-center gap-2 text-gray-400">
            <Loader2 className="animate-spin" size={18} />
            Loading exercises...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-400">
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {exercises.map((exercise) => (
                <button
                  key={exercise.id}
                  type="button"
                  onMouseEnter={() => setHoveredExercise(exercise.id)}
                  onMouseLeave={() => setHoveredExercise(null)}
                  onClick={() => setSelected(exercise)}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#151B18] text-left transition hover:border-lime-400/60"
                >
<ExerciseImageLoop
  images={exercise.images || []}
  name={exercise.name}
  active={hoveredExercise === exercise.id}
  className="h-56 w-full"
/>

                  <div className="p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <h3 className="text-lg font-semibold capitalize">
                        {exercise.name}
                      </h3>
                      <ChevronRight
                        size={18}
                        className="shrink-0 text-gray-500"
                      />
                    </div>

                    <div className="space-y-2 text-sm">
                      <p className="text-gray-300">
                        <span className="text-gray-500">
                          Primary:{" "}
                        </span>
                        {exercise.primaryMuscles?.join(", ") || "N/A"}
                      </p>

                      <p className="text-gray-300">
                        <span className="text-gray-500">
                          Equipment:{" "}
                        </span>
                        {exercise.equipment || "Not specified"}
                      </p>

                      <p className="text-gray-300">
                        <span className="text-gray-500">
                          Secondary:{" "}
                        </span>
                        {exercise.secondaryMuscles?.join(", ") || "None"}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {exercise.level && (
                        <span className="rounded-full bg-[#29352C] px-3 py-1 text-xs capitalize text-lime-300">
                          {exercise.level}
                        </span>
                      )}

                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs capitalize text-gray-300">
                        {exercise.category}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {exercises.length === 0 && (
              <p className="py-12 text-center text-gray-400">
                No exercises found.
              </p>
            )}

            {total > limit && (
              <div className="mt-10 flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg bg-[#1A211D] px-5 py-2 disabled:opacity-40"
                >
                  Previous
                </button>

                <span className="text-sm text-gray-400">
                  Page {page + 1} of {Math.ceil(total / limit)}
                </span>

                <button
                  type="button"
                  disabled={(page + 1) * limit >= total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg bg-[#1A211D] px-5 py-2 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selected.name}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#151B18] p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-2xl font-bold capitalize">
                {selected.name}
              </h2>

              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="text-gray-400 hover:text-white"
              >
                <X />
              </button>
            </div>

            <ExerciseImageLoop
              images={selected.images || []}
              name={selected.name}
              active={true}
              className="mb-6 h-80 w-full"
            />

            <div className="mb-6 grid gap-3 text-sm sm:grid-cols-2">
              <p>
                <span className="text-gray-500">Primary muscles: </span>
                {selected.primaryMuscles?.join(", ") || "N/A"}
              </p>

              <p>
                <span className="text-gray-500">Equipment: </span>
                {selected.equipment || "Not specified"}
              </p>

              <p>
                <span className="text-gray-500">Secondary muscles: </span>
                {selected.secondaryMuscles?.join(", ") || "None"}
              </p>

              <p>
                <span className="text-gray-500">Difficulty: </span>
                {selected.level || "Not specified"}
              </p>
            </div>

            <h3 className="mb-4 text-lg font-semibold">
              How to perform
            </h3>

            <ol className="list-decimal space-y-3 pl-5 text-sm leading-7 text-gray-300">
              {(selected.instructions || []).map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>

            <button
              type="button"
              onClick={() => setSelected(null)}
              className="mt-8 w-full rounded-xl bg-lime-400 py-3 font-semibold text-black"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { formatWeight, type WeightUnit } from "@/lib/weight";

type Entry = {
  exercise_id: string;
  name: string;
  net_weight_change_kg: number | null;
  first_weight_kg: number | null;
  latest_weight_kg: number | null;
  first_reps: number | null;
  latest_reps: number | null;
  net_reps_change: number | null;
};
type List = { id: string; name: string; items: Entry[] };
type Option = { id: string; name: string };

type Props = {
  unit: WeightUnit;
  selectedId: string | null;
  onSelect: (exerciseId: string) => void;
};

async function api(path: string, method = "GET", payload?: object) {
  const response = await fetch(`/api/portfolio-lists${path}`, {
    method,
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.detail || result.error || "Request failed");
  }
  return response.status === 204 ? null : response.json();
}

export default function ExerciseWatchlists({ unit, selectedId, onSelect }: Props) {
  const [lists, setLists] = useState<List[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [options, setOptions] = useState<Option[]>([]);
  const [search, setSearch] = useState("");
  const [targetList, setTargetList] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [addingList, setAddingList] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const result = await api("");
    setLists(result.lists as List[]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api("").then((result) => {
      if (!cancelled) setLists(result.lists);
    }).catch((err) => {
      if (!cancelled) setError(String(err.message));
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!targetList) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/portfolio-lists/exercises?search=${encodeURIComponent(search)}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to search logged exercises");
        const result = await response.json();
        if (!controller.signal.aborted) setOptions(result.exercises);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Search failed");
      }
    }, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [search, targetList]);

  async function mutate(callback: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try { await callback(); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Action failed"); }
    finally { setBusy(false); }
  }

  async function createList() {
    if (!newName.trim()) return;
    await mutate(async () => {
      const result = await api("", "POST", { name: newName.trim() });
      setExpanded((old) => ({ ...old, [result.id]: true }));
      setNewName(""); setAddingList(false);
    });
  }

  function signedChange(entry: Entry) {
    if (entry.net_weight_change_kg == null) return "No sets";
    const change = entry.net_weight_change_kg;
    return `${change > 0 ? "+" : change < 0 ? "−" : ""}${formatWeight(Math.abs(change), unit)}`;
  }

  return (
    <aside className="pr-card min-w-0 overflow-hidden p-4 lg:sticky lg:top-5 lg:self-start" aria-label="Exercise watchlists">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#96A39A]">My Watchlists</p>
          <p className="mt-1 text-xs text-[#68776D]">Select a lift to analyze</p>
        </div>
        <button type="button" onClick={() => setAddingList((v) => !v)} aria-label="Create watchlist"
          className="rounded-lg border border-white/10 bg-[#202923] p-2 text-[#B8F45A] hover:bg-[#2B382D]">
          <Plus size={17} />
        </button>
      </div>
      {addingList && (
        <form onSubmit={(e) => { e.preventDefault(); void createList(); }} className="mb-4 flex gap-2">
          <input autoFocus aria-label="New watchlist name" maxLength={80} value={newName}
            onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Push Day"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0F0E] px-3 py-2 text-sm text-white" />
          <button disabled={busy || !newName.trim()} className="rounded-lg bg-[#B8F45A] px-3 text-sm font-semibold text-black disabled:opacity-50">Add</button>
        </form>
      )}
      {error && <p role="alert" className="mb-3 text-xs text-red-400">{error}</p>}
      {loading && <p className="py-5 text-sm text-gray-400">Loading lists...</p>}
      {!loading && lists.length === 0 && (
        <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-gray-400">
          Create a watchlist, then add exercises from your logged workouts.
        </p>
      )}
      <div className="space-y-3">
        {lists.map((list) => {
          const open = expanded[list.id] !== false;
          return (
            <section key={list.id} className="rounded-xl border border-white/10 bg-[#101712]">
              <div className="flex items-center gap-1 px-2 py-2">
                <button type="button" onClick={() => setExpanded((old) => ({ ...old, [list.id]: !open }))}
                  aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-white">
                  {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  <span className="truncate">{list.name}</span>
                  <span className="text-xs text-[#68776D]">{list.items.length}</span>
                </button>
                <button type="button" aria-label={`Add exercise to ${list.name}`} onClick={() => { setSearch(""); setTargetList(list.id); }}
                  className="p-1.5 text-[#B8F45A] hover:text-white"><Plus size={15} /></button>
                <button type="button" aria-label={`Delete ${list.name}`} disabled={busy}
                  onClick={() => { if (window.confirm(`Delete list '${list.name}'? Exercises and workouts will not be deleted.`)) void mutate(() => api(`/${list.id}`, "DELETE")); }}
                  className="p-1.5 text-[#68776D] hover:text-red-400"><Trash2 size={14} /></button>
              </div>
              {open && (
                <div className="space-y-1 px-2 pb-2">
                  {list.items.length === 0 && <p className="px-2 py-3 text-xs text-[#68776D]">No exercises added</p>}
                  {list.items.map((entry) => {
                    const active = selectedId === entry.exercise_id;
                    return (
                      <div key={entry.exercise_id} className={`group flex items-start rounded-lg border ${active ? "border-[#B8F45A]/60 bg-[#243626]" : "border-transparent hover:bg-[#1C2620]"}`}>
                        <button type="button" onClick={() => onSelect(entry.exercise_id)} aria-pressed={active}
                          className="min-w-0 flex-1 px-2 py-2.5 text-left">
                          <p className="truncate text-sm font-medium text-white">{entry.name}</p>
                          <p className={`mt-1 text-xs ${entry.net_weight_change_kg != null && entry.net_weight_change_kg < 0 ? "text-orange-400" : "text-[#B8F45A]"}`}>
                            {signedChange(entry)} <span className="text-[#96A39A]">net weight</span>
                          </p>
                          {entry.first_reps != null && (
                            <p className="mt-0.5 text-[11px] text-[#96A39A]">
                              Reps {entry.first_reps} → {entry.latest_reps}
                              {entry.net_reps_change != null && ` (${entry.net_reps_change > 0 ? "+" : ""}${entry.net_reps_change})`}
                            </p>
                          )}
                        </button>
                        <button type="button" aria-label={`Remove ${entry.name} from ${list.name}`} disabled={busy}
                          onClick={() => void mutate(() => api(`/${list.id}/items/${entry.exercise_id}`, "DELETE"))}
                          className="p-2 text-[#68776D] hover:text-red-400"><X size={13}/></button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {targetList && (
        <div className="mt-4 rounded-xl border border-[#B8F45A]/30 bg-[#151F17] p-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold">Add logged exercise</p>
            <button type="button" aria-label="Close exercise search" onClick={() => setTargetList(null)}><X size={16}/></button>
          </div>
          <input aria-label="Search logged exercises" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search exercises..."
            className="mb-2 w-full rounded-lg border border-white/10 bg-[#0B0F0E] px-3 py-2 text-sm" />
          <div className="max-h-48 space-y-1 overflow-y-auto">
            {options.map((option) => (
              <button type="button" key={option.id} disabled={busy}
                onClick={() => void mutate(async () => { await api(`/${targetList}/items`, "POST", { exercise_id: option.id }); setTargetList(null); })}
                className="block w-full rounded-lg px-2 py-2 text-left text-xs text-gray-200 hover:bg-[#2B382D]">
                {option.name}
              </button>
            ))}
            {options.length === 0 && <p className="py-3 text-xs text-[#96A39A]">No logged exercises found</p>}
          </div>
        </div>
      )}
    </aside>
  );
}

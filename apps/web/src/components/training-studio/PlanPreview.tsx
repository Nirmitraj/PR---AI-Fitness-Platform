"use client";
import {useState} from "react";
import {Check,ChevronDown,ChevronRight,Loader2,X} from "lucide-react";
import {type PlanDraft,getError} from "./types";
export default function PlanPreview({draft,rationale,onSaved,onClose}:{draft:PlanDraft;rationale:string;onSaved:(id:string)=>void;onClose:()=>void}){
 const [week,setWeek]=useState(1),[expanded,setExpanded]=useState<number|null>(1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [name,setName]=useState(draft.name);
 async function save(){if(busy)return;setBusy(true);setError("");try{
  const response=await fetch("/api/training-plans",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...draft,name})});
  const data=await response.json();if(!response.ok)throw Error(getError(data,`Save failed (${response.status})`));if(!data.id)throw Error("Saved plan has no ID");onSaved(data.id);
 }catch(e){setError(e instanceof Error?e.message:"Could not save plan");}finally{setBusy(false);}}
 const sessions=draft.workouts.filter(x=>x.week_number===week);
 return <div className="space-y-3 rounded-2xl border border-[#B8F45A]/30 bg-[#151E18] p-4 text-sm text-white">
  <div className="flex items-center justify-between gap-2"><p className="font-semibold text-[#B8F45A]">Training plan preview</p><button aria-label="Close preview" onClick={onClose}><X size={16}/></button></div>
  <label className="block text-xs text-[#A5B1A8]">Plan name<input maxLength={120} aria-label="Plan name" value={name} onChange={e=>setName(e.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-[#101712] p-2 text-white"/></label>
  <p className="text-xs text-[#A5B1A8]">{draft.duration_weeks} weeks · {draft.days_per_week} days/week · {draft.workouts.length} sessions</p>
  {rationale&&<p className="text-xs leading-5 text-[#C9D3CA]">{rationale}</p>}
  <div className="flex flex-wrap gap-1">{Array.from({length:draft.duration_weeks},(_,i)=>i+1).map(w=><button key={w} type="button" onClick={()=>{setWeek(w);setExpanded(null);}} className={`rounded-md px-2 py-1 text-xs ${week===w?"bg-[#B8F45A] text-black":"bg-[#222F26] text-gray-300"}`}>W{w}</button>)}</div>
  {sessions.map((session,i)=><div key={`${session.week_number}-${session.day_number}`} className="rounded-xl border border-white/10 bg-[#101712]"><button type="button" className="flex w-full items-center justify-between gap-2 p-3 text-left" onClick={()=>setExpanded(expanded===i?null:i)}><span>Day {session.day_number} · {session.title}</span>{expanded===i?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button>{expanded===i&&<div className="space-y-1 border-t border-white/10 p-3">{session.exercises.map((x,j)=><div key={j} className="text-xs text-[#BBC6BE]"><span className="font-mono text-[#B8F45A]">{x.catalog_id}</span> · {x.sets} × {x.reps_min}{x.reps_min===x.reps_max?"":`–${x.reps_max}`} reps · {x.rest_seconds}s rest{x.notes?` · ${x.notes}`:""}</div>)}</div>}</div>)}
  <p className="text-[11px] leading-4 text-amber-200/80">This is a draft. Load progression and adaptive updates are not automated yet. Review exercise IDs, volume, and recovery before saving.</p>
  {error&&<p role="alert" className="text-xs text-red-300">{error}</p>}
  <button type="button" disabled={busy||name.trim().length<1} onClick={()=>{void save();}} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F45A] px-4 py-3 font-semibold text-black disabled:opacity-60">{busy?<Loader2 size={16} className="animate-spin"/>:<Check size={16}/>} Approve & save as draft</button>
 </div>;
}

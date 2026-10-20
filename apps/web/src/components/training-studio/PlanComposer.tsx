"use client";
import {useEffect,useState} from "react";
import {Loader2,Sparkles,X,Trash2} from "lucide-react";
import ExerciseSearchDropdown from "./ExerciseSearchDropdown";
import {DEFAULT_SETTINGS, type PlannerSettings, type PlanDraft, getError} from "./types";
type Entry={catalog_id:string;name:string};
const field="w-full rounded-xl border border-white/10 bg-[#101712] px-3 py-2 text-sm text-white outline-none focus:border-lime-400/50";
export default function PlanComposer({initialGoal,mode,onClose,onPreview}:{initialGoal?:string;mode:"ai"|"manual";onClose:()=>void;onPreview:(draft:PlanDraft,rationale:string)=>void}){
 const [form,setForm]=useState<PlannerSettings>({...DEFAULT_SETTINGS,goal:initialGoal??""});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [catalog,setCatalog]=useState<Entry[]>([]);
 const [chosen,setChosen]=useState<(Entry & {sets:number;reps:number})[]>([]);
 useEffect(()=>{if(mode!=="manual")return;const ctrl=new AbortController();fetch("/api/training-plans/catalog",{signal:ctrl.signal}).then(r=>r.json()).then(data=>{if(!ctrl.signal.aborted)setCatalog((data.exercises??[]).map((e:Entry)=>({catalog_id:(e as Entry & {id:string}).id,name:e.name})));}).catch(()=>{});return()=>ctrl.abort();},[mode]);
 function change<K extends keyof PlannerSettings>(key:K,value:PlannerSettings[K]){setForm(p=>({...p,[key]:value}));}
 async function submit(e:React.FormEvent){e.preventDefault();setError("");if(form.goal.trim().length<5){setError("Describe your goal in at least five characters.");return;}
  if(mode==="manual"){
   if(!chosen.length){setError("Add at least one exercise from the real exercise catalog.");return;}
   const workouts=Array.from({length:form.duration_weeks},(_,w)=>Array.from({length:form.days_per_week},(_,d)=>({week_number:w+1,day_number:d+1,title:`Day ${d+1} — Custom Workout`,scheduled_date:null,exercises:chosen.map(x=>({catalog_id:x.catalog_id,sets:x.sets,reps_min:x.reps,reps_max:x.reps,rest_seconds:120,notes:null}))}))).flat();
   onPreview({name:`Custom ${form.goal.trim().slice(0,65)} Plan`,goal:form.goal.trim(),duration_weeks:form.duration_weeks,days_per_week:form.days_per_week,experience:form.experience,session_minutes:form.session_minutes,equipment:form.equipment.split(",").map(x=>x.trim()).filter(Boolean),workouts},"Manual plan. Each week's sessions currently repeat the exercises you selected. Review the schedule before saving.");return;
  }
  setBusy(true);
  try{
   const response=await fetch("/api/training-plans/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({goal:form.goal.trim(),duration_weeks:form.duration_weeks,days_per_week:form.days_per_week,experience:form.experience,session_minutes:form.session_minutes,equipment:form.equipment.split(",").map(x=>x.trim()).filter(Boolean),focus_muscles:[]})});
   const result=await response.json();if(!response.ok)throw Error(getError(result,`Generation failed (${response.status})`));
   if(!result.draft || !Array.isArray(result.draft.workouts) || !result.draft.workouts.length)throw Error("Planner returned no workouts");
   onPreview(result.draft as PlanDraft,result.rationale??"");
  }catch(e){setError(e instanceof Error?e.message:"Unable to create the plan");}finally{setBusy(false);}
 }
 return <div className="rounded-2xl border border-[#B8F45A]/30 bg-[#151E18] p-4 text-white">
  <div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-[#B8F45A]"/>{mode==="ai"?"Generate with Perry":"Create your plan"}</div><button aria-label="Close plan form" onClick={onClose}><X size={16}/></button></div>
  <form onSubmit={e=>{void submit(e);}} className="space-y-3">
   <label className="block text-xs text-[#A5B1A8]">Training goal<textarea required minLength={5} maxLength={1000} rows={2} value={form.goal} onChange={e=>change("goal",e.target.value)} placeholder="Build strength and improve squat performance" className={field+" mt-1"}/></label>
   <div className="grid grid-cols-2 gap-2">
    <label className="text-xs text-[#A5B1A8]">Weeks<input className={field+" mt-1"} type="number" min={1} max={12} value={form.duration_weeks} onChange={e=>change("duration_weeks",Number(e.target.value))}/></label>
    <label className="text-xs text-[#A5B1A8]">Days / week<input className={field+" mt-1"} type="number" min={1} max={7} value={form.days_per_week} onChange={e=>change("days_per_week",Number(e.target.value))}/></label>
    <label className="text-xs text-[#A5B1A8]">Experience<select className={field+" mt-1"} value={form.experience} onChange={e=>change("experience",e.target.value as PlannerSettings["experience"])}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
    <label className="text-xs text-[#A5B1A8]">Minutes / session<input className={field+" mt-1"} type="number" min={15} max={180} value={form.session_minutes} onChange={e=>change("session_minutes",Number(e.target.value))}/></label>
   </div>
   <label className="block text-xs text-[#A5B1A8]">Equipment (comma separated)<input className={field+" mt-1"} value={form.equipment} onChange={e=>change("equipment",e.target.value)}/></label>
   {mode==="manual"&&<div className="space-y-2 border-t border-white/10 pt-3">
    <p className="text-xs text-[#A5B1A8]">Choose catalog exercises (used on each training day)</p>
    <ExerciseSearchDropdown catalog={catalog.map(e=>({id:e.catalog_id,name:e.name}))} excludeIds={chosen.map(e=>e.catalog_id)} onChoose={item=>setChosen(p=>[...p,{catalog_id:item.id,name:item.name,sets:3,reps:8}])}/>
    {chosen.map((e,i)=><div key={e.catalog_id} className="rounded-lg border border-white/10 p-2 text-xs"><div className="mb-2 flex items-center justify-between gap-2"><span>{e.name}</span><button type="button" aria-label={`Remove ${e.name}`} onClick={()=>setChosen(p=>p.filter(x=>x.catalog_id!==e.catalog_id))}><Trash2 size={14}/></button></div><div className="grid grid-cols-2 gap-2"><label>Sets<input className={field} type="number" min={1} max={15} value={e.sets} onChange={v=>setChosen(p=>p.map((x,j)=>i===j?{...x,sets:Number(v.target.value)}:x))}/></label><label>Target reps per set<input className={field} type="number" min={1} max={100} value={e.reps} onChange={v=>setChosen(p=>p.map((x,j)=>i===j?{...x,reps:Number(v.target.value)}:x))}/></label></div></div>)}
   </div>}
   {error&&<p role="alert" className="text-xs text-red-300">{error}</p>}
   <button disabled={busy} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F45A] px-4 py-3 text-sm font-semibold text-[#101712] disabled:opacity-60">{busy?<Loader2 size={17} className="animate-spin"/>:<Sparkles size={17}/>} {mode==="ai"?"Generate plan preview":"Preview manual plan"}</button>
  </form></div>;
}

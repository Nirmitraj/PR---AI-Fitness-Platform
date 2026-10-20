"use client";
import {useEffect,useRef,useState} from "react";
import {Search,Plus} from "lucide-react";
export type SearchExercise={id:string;name:string};
export default function ExerciseSearchDropdown({catalog,onChoose,excludeIds=[],placeholder="Search exercises..."}:{catalog:SearchExercise[];onChoose:(exercise:SearchExercise)=>void;excludeIds?:string[];placeholder?:string}){
 const [query,setQuery]=useState("");const [open,setOpen]=useState(false);const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{function dismiss(e:PointerEvent){if(box.current&&!box.current.contains(e.target as Node))setOpen(false)}document.addEventListener("pointerdown",dismiss);return()=>document.removeEventListener("pointerdown",dismiss)},[]);
 const text=query.trim().toLocaleLowerCase();
 const matches=text?catalog.filter(e=>!excludeIds.includes(e.id)&&e.name.toLocaleLowerCase().includes(text)).slice(0,35):[];
 return <div ref={box} className="relative min-w-0">
  <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#101712] px-3 focus-within:border-lime-400/60"><Search size={16} className="shrink-0 text-gray-400"/><input aria-label="Search catalog exercises" role="combobox" aria-expanded={open&&text.length>0} aria-controls="pr-exercise-search-results" autoComplete="off" value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);if(e.key==="Enter"&&open&&matches.length){e.preventDefault();onChoose(matches[0]);setQuery("");setOpen(false)}}} placeholder={placeholder} className="min-w-0 w-full bg-transparent py-3 text-sm text-white outline-none"/></div>
  {open&&text.length>0&&<div id="pr-exercise-search-results" role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/15 bg-[#18211B] p-1 shadow-2xl">
   {!catalog.length?<p className="p-3 text-xs text-gray-400">Loading exercises...</p>:matches.length===0?<p className="p-3 text-xs text-gray-400">No matching exercises</p>:matches.map(e=><button key={e.id} type="button" role="option" aria-selected={false} onClick={()=>{onChoose(e);setQuery("");setOpen(false)}} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs text-white hover:bg-white/10 focus:bg-white/10"><span>{e.name}</span><Plus size={14} className="shrink-0 text-[#B8F45A]"/></button>)}
  </div>}
 </div>;
}

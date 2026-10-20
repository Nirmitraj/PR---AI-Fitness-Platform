"use client";
import { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import PlanComposer from "@/components/training-studio/PlanComposer";
import PlanPreview from "@/components/training-studio/PlanPreview";
import type { PlanDraft } from "@/components/training-studio/types";
import { ArrowLeft, ArrowUp, BrainCircuit, Loader2, MessageCircle, Plus, Trash2 } from "lucide-react";

type Message = { id: string; role: "user" | "assistant"; content: string; tools_used?: string[] };
type Conversation = { id: string; title: string; updated_at: string };
type ChatResult = {message?:string; conversation_id?:string; tools_used?:string[]; error?:string;detail?:string};
const STARTERS = ["What's my latest workout?", "What is my deadlift PR?", "How do I improve my squat form?", "How has my bench press progressed?"];
const NEW = "__new__";
const uuid = () => crypto.randomUUID();

export default function PerryPortfolioChat({studio=false,onPlanSaved,requestPlan}:{studio?:boolean;onPlanSaved?:(id:string)=>void;requestPlan?:number}) {
  const {user,isLoaded} = useUser();
  const [plannerMode,setPlannerMode]=useState<"ai"|"manual"|null>(null);
  const [plannerGoal,setPlannerGoal]=useState("");
  const [planPreview,setPlanPreview]=useState<{draft:PlanDraft;rationale:string}|null>(null);
  const [planNote,setPlanNote]=useState("");
  const [conversations,setConversations] = useState<Conversation[]>([]);
  const [activeId,setActiveId] = useState<string|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [draft,setDraft] = useState("");
  const [loading,setLoading] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [readyForUser,setReadyForUser] = useState<string|null>(null);
  const abortRef = useRef<AbortController|null>(null);
  const scrollRef = useRef<HTMLDivElement|null>(null);
  const activeRef = useRef<string|null>(null);
  function setActive(id:string|null) {activeRef.current=id;setActiveId(id);}

  async function refreshChats(signal?: AbortSignal) {
    const response=await fetch("/api/perry/conversations",{cache:"no-store",signal});
    const data=await response.json();
    if(!response.ok) throw Error(data.error??data.detail??"Unable to load conversations");
    setConversations(Array.isArray(data.conversations)?data.conversations:[]);
  }
  useEffect(()=>{
    const id=user?.id;
    if(!isLoaded)return;
    const controller=new AbortController();
    Promise.resolve().then(async()=>{
      if(controller.signal.aborted)return;
      abortRef.current?.abort();
      setActive(null); setMessages([]); setConversations([]); setReadyForUser(null); setError("");
      if(!id)return;
      try {await refreshChats(controller.signal);if(!controller.signal.aborted)setReadyForUser(id);}
      catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Unable to load history");}
    });
    return()=>controller.abort();
  },[user?.id,isLoaded]);
  useEffect(()=>{if(!studio || !requestPlan)return;Promise.resolve().then(()=>{setPlannerMode("ai");setPlanPreview(null);setPlanNote("");});},[studio,requestPlan]);
  useEffect(()=>{if(scrollRef.current) scrollRef.current.scrollTop=scrollRef.current.scrollHeight;},[messages,busy,activeId]);

  function initiatePlan(mode:"ai"|"manual",goal=""){setPlannerGoal(goal);setPlannerMode(mode);setPlanPreview(null);setPlanNote("");}
  function home(){setPlannerMode(null);setPlanPreview(null);abortRef.current?.abort();abortRef.current=null;setBusy(false);setLoading(false);setActive(null);setMessages([]);setDraft("");setError("");}
  function startNew(){home();setActive(NEW);}
  async function openChat(id:string){
    home();setActive(id);setLoading(true);
    try {const response=await fetch(`/api/perry/conversations/${id}`,{cache:"no-store"});const data=await response.json();
      if(!response.ok)throw Error(data.error??data.detail??"Unable to load chat");
      if(activeRef.current===id)setMessages(data.messages??[]);
    }catch(e){if(activeRef.current===id)setError(e instanceof Error?e.message:"Unable to load chat");}
    finally{if(activeRef.current===id)setLoading(false);}
  }
  async function removeChat(id:string){
    if(!window.confirm("Delete this Perry conversation permanently?"))return;
    try {const response=await fetch(`/api/perry/conversations/${id}`,{method:"DELETE"});
      if(!response.ok)throw Error("Couldn't delete conversation");
      if(activeRef.current===id)home();await refreshChats();
    }catch(e){setError(e instanceof Error?e.message:"Delete failed");}
  }
  async function send(override?:string){
    const content=(override??draft).trim();
    if(studio && /\b(?:make|create|build|design|generate|plan)\b/i.test(content) && /\b(?:plan|program|routine|split)\b/i.test(content)){
      setActive(NEW);setMessages([]);setDraft("");initiatePlan("ai",content);return;
    }
    if(!user?.id || readyForUser!==user.id || busy || loading || !content || content.length>1500)return;
    const chatId=activeRef.current;
    if(!chatId)setActive(NEW);
    const currentId=chatId??NEW;
    const tempMessage:Message={id:uuid(),role:"user",content};
    setMessages(old=>[...old,tempMessage]);setDraft("");setError("");setBusy(true);
    const controller=new AbortController();abortRef.current=controller;
    try {
      const response=await fetch("/api/perry/chat",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({message:content,persist:true,conversation_id:currentId===NEW?null:currentId}),cache:"no-store",signal:controller.signal});
      const data=(await response.json()) as ChatResult;
      if(!response.ok)throw Error(data.error??data.detail??`Request failed (${response.status})`);
      if(!data.conversation_id || !data.message)throw Error("Invalid saved Perry response");
      if(controller.signal.aborted)return;
      setMessages(old=>[...old,{id:uuid(),role:"assistant",content:data.message!,tools_used:data.tools_used??[]}]);
      if(currentId===NEW)setActive(data.conversation_id);
      await refreshChats();
    }catch(e){if(!controller.signal.aborted){setMessages(old=>old.filter(m=>m.id!==tempMessage.id));setDraft(content);setError(e instanceof Error?e.message:"Perry is unavailable");}}
    finally{if(abortRef.current===controller){abortRef.current=null;setBusy(false);}}
  }
  return (
    <aside aria-label="Perry AI fitness chat" className={`pr-card flex ${studio?"h-[calc(100vh-180px)] min-h-[650px]":"h-[560px]"} min-w-0 flex-col overflow-hidden p-0 lg:sticky lg:top-5`}>
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {activeId&&<button type="button" onClick={home} title="Back to chat history" aria-label="Back to chat history" className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10"><ArrowLeft size={17}/></button>}
          <BrainCircuit size={18} className="shrink-0 text-[#B8F45A]"/>
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">Perry AI</p><p className="text-[11px] text-[#96A39A]">Your fitness intelligence</p></div>
        </div>
        <button type="button" onClick={startNew} aria-label="Start a new Perry chat" className="rounded-lg border border-white/10 bg-[#202923] p-2 text-[#B8F45A]"><Plus size={17}/></button>
      </div>
      {studio&&<div className="flex shrink-0 flex-wrap gap-2 border-b border-white/10 px-3 py-2"><button type="button" onClick={()=>{setActive(NEW);initiatePlan("ai");}} className="rounded-lg bg-[#B8F45A]/15 px-3 py-2 text-xs font-semibold text-[#B8F45A]">+ AI Training Plan</button><button type="button" onClick={()=>{setActive(NEW);initiatePlan("manual");}} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white">Create yourself</button></div>}
      {(plannerMode||planPreview)&&studio?<div className="min-h-0 flex-1 overflow-y-auto p-3">
         {plannerMode&&<PlanComposer key={`${plannerMode}-${plannerGoal}`} mode={plannerMode} initialGoal={plannerGoal} onClose={()=>setPlannerMode(null)} onPreview={(next,rationale)=>{setPlannerMode(null);setPlanPreview({draft:next,rationale});}}/>}
         {planPreview&&<PlanPreview key={planPreview.draft.name} draft={planPreview.draft} rationale={planPreview.rationale} onClose={()=>setPlanPreview(null)} onSaved={id=>{setPlanPreview(null);setActive(null);setPlanNote("Plan saved as a draft. It is now listed on the left.");onPlanSaved?.(id);}}/>}
       </div>:!activeId ? <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {studio&&planNote&&<p role="status" className="mb-3 rounded-xl border border-[#B8F45A]/30 p-3 text-xs text-[#B8F45A]">{planNote}</p>}
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#96A39A]">Suggested questions</p>
        <div className="space-y-2">{STARTERS.map(text=><button type="button" key={text} disabled={readyForUser!==user?.id||busy} onClick={()=>{void send(text);}} className="w-full rounded-xl border border-white/10 bg-[#101712] px-3 py-2.5 text-left text-xs leading-5 text-white hover:border-[#B8F45A]/40 disabled:opacity-50">{text}</button>)}</div>
        <div className="mb-3 mt-6 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-widest text-[#96A39A]">Chat history</p><span className="text-[11px] text-[#68776D]">Synced</span></div>
        {!conversations.length&&<p className="text-xs text-[#68776D]">Your chats will appear here.</p>}
        <div className="space-y-1">{conversations.map(chat=><div key={chat.id} className="group flex items-center gap-1 rounded-lg hover:bg-[#1C2620]">
          <button type="button" onClick={()=>{void openChat(chat.id);}} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left text-xs text-gray-200"><MessageCircle size={14} className="shrink-0 text-[#96A39A]"/><span className="truncate">{chat.title}</span></button>
          <button type="button" aria-label={`Delete chat ${chat.title}`} onClick={()=>{void removeChat(chat.id);}} className="p-2 text-[#68776D] hover:text-red-400"><Trash2 size={13}/></button>
        </div>)}</div>
      </div> : <>
        <div ref={scrollRef} role="log" aria-label="Perry conversation" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
          {loading&&<p className="text-xs text-[#96A39A]">Loading conversation...</p>}
          {!loading&&messages.length===0&&<p className="px-2 py-6 text-center text-xs text-[#96A39A]">Ask Perry about your workouts, progress, or exercise technique.</p>}
          {messages.map(msg=><div key={msg.id} className={`flex ${msg.role==="user"?"justify-end":"justify-start"}`}><div className={`max-w-[95%] rounded-xl px-3 py-2.5 text-xs leading-5 ${msg.role==="user"?"bg-[#B8F45A] text-[#0B0F0E]":"border border-white/10 bg-[#202923] text-white"}`}>
            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
            {!!msg.tools_used?.length&&<p className="mt-2 border-t border-white/10 pt-1 text-[10px] text-[#96A39A]">Tools: {msg.tools_used.join(", ")}</p>}
          </div></div>)}
          {busy&&<div className="flex items-center gap-2 text-xs text-[#96A39A]"><Loader2 className="animate-spin" size={14}/> Perry is thinking…</div>}
        </div>
        {error&&<p role="alert" className="mx-3 mb-2 rounded-lg bg-red-500/10 px-2 py-1 text-xs text-red-300">{error}</p>}
        <form onSubmit={e=>{e.preventDefault();void send();}} className="shrink-0 border-t border-white/10 p-3"><div className="flex items-end gap-2 rounded-xl border border-white/15 bg-[#101712] p-2 focus-within:border-[#B8F45A]/50">
          <textarea aria-label="Ask Perry" rows={2} maxLength={1500} disabled={busy||loading} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}} placeholder="Ask about fitness…" className="max-h-24 min-h-10 min-w-0 flex-1 resize-none bg-transparent p-1 text-xs text-white outline-none placeholder:text-[#68776D]"/>
          <button type="submit" aria-label="Send" disabled={busy||loading||!draft.trim()} className="rounded-lg bg-[#B8F45A] p-2 text-black disabled:opacity-40"><ArrowUp size={16}/></button>
        </div></form>
      </>}
      {error&&!activeId&&<p role="alert" className="mx-3 mb-2 text-xs text-red-300">{error}</p>}
      <p className="shrink-0 border-t border-white/5 px-3 py-2 text-[10px] text-[#68776D]">Fitness only · History saved to your account</p>
    </aside>
  );
}

"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {FilesetResolver,PoseLandmarker} from "@mediapipe/tasks-vision";
import {BONES,detectSquats,describeQuality,makeSample,type Rep,type Sample} from "@/lib/squat-analysis";
import MovementInsights from "@/components/form-review/MovementInsights";

const WASM="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";
const MODEL="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const MAX_BYTES=90*1024*1024;
const MAX_SECONDS=40;
function seek(video:HTMLVideoElement,time:number){
  return new Promise<void>((resolve,reject)=>{
    const target=Math.min(Math.max(0,time),Math.max(0,video.duration-0.005));
    if(Math.abs(video.currentTime-target)<0.0005 && video.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA){resolve();return;}
    const timeout=setTimeout(()=>{cleanup();reject(new Error("Video frame seek timed out. Try an MP4 encoded with H.264."));},8000);
    const done=()=>{cleanup();resolve();};
    const failed=()=>{cleanup();reject(new Error("Unable to decode video frame. Try an H.264 MP4 or WebM video."));};
    const cleanup=()=>{clearTimeout(timeout);video.removeEventListener("seeked",done);video.removeEventListener("error",failed);};
    video.addEventListener("seeked",done,{once:true});
    video.addEventListener("error",failed,{once:true});
    try{video.currentTime=target;}catch(e){cleanup();reject(e);}
  });
}
async function allowVideoFrameToPaint(){
  // Browsers may fire seeked before the paused video has updated its presented frame.
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
}

function paint(canvas:HTMLCanvasElement,video:HTMLVideoElement,sample:Sample|null){const width=video.videoWidth||640,height=video.videoHeight||360;if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;const ctx=canvas.getContext("2d");if(!ctx)return;ctx.clearRect(0,0,width,height);if(!sample?.points)return;ctx.lineWidth=Math.max(2,width/240);ctx.strokeStyle="#a3e635";ctx.fillStyle="#d9f99d";for(const[a,b]of BONES){const p=sample.points[a],q=sample.points[b];if(!p||!q||(p.visibility??1)<0.55||(q.visibility??1)<0.55)continue;ctx.beginPath();ctx.moveTo(p.x*width,p.y*height);ctx.lineTo(q.x*width,q.y*height);ctx.stroke();}for(const p of sample.points){if((p.visibility??1)<0.55)continue;ctx.beginPath();ctx.arc(p.x*width,p.y*height,Math.max(2,width/240),0,Math.PI*2);ctx.fill();}}
export default function FormReview(){const videoRef=useRef<HTMLVideoElement>(null),canvasRef=useRef<HTMLCanvasElement>(null),overlayRef=useRef<HTMLCanvasElement>(null),landmarkerRef=useRef<PoseLandmarker|null>(null),urlRef=useRef<string|null>(null),cancelRef=useRef(false),framesRef=useRef<Sample[]>([]);const [videoUrl,setVideoUrl]=useState<string|null>(null),[filename,setFilename]=useState(""),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState(""),[samples,setSamples]=useState<Sample[]>([]),[reps,setReps]=useState<Rep[]>([]),[position,setPosition]=useState(0),[showPose,setShowPose]=useState(true);
useEffect(()=>()=>{cancelRef.current=true;landmarkerRef.current?.close();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
const onFile=useCallback((file?:File)=>{if(!file)return;cancelRef.current=true;if(urlRef.current)URL.revokeObjectURL(urlRef.current);setError("");setSamples([]);setReps([]);setProgress(0);framesRef.current=[];setPosition(0);if(!file.type.startsWith("video/")){setError("Choose a video file (MP4 or WebM recommended).");setVideoUrl(null);return;}if(file.size>MAX_BYTES){setError("Choose a video under 90 MB.");setVideoUrl(null);return;}const next=URL.createObjectURL(file);urlRef.current=next;setFilename(file.name);setVideoUrl(next);},[]);
async function runAnalysis(){const vid=videoRef.current,canvas=canvasRef.current;if(!vid||!canvas||!videoUrl)return;if(!Number.isFinite(vid.duration)||vid.duration<=0||vid.duration>MAX_SECONDS){setError(`Choose a short clip, up to ${MAX_SECONDS} seconds.`);return;}cancelRef.current=false;setBusy(true);setError("");setSamples([]);setReps([]);setProgress(0);const originallyPlaying=!vid.paused;vid.pause();const previousTime=vid.currentTime;
// Install before loading the MediaPipe WASM runtime: it can capture console.error
// at initialization and reuse that reference when detectForVideo runs.
// Match only the known harmless XNNPACK initialization line.
const priorConsoleError=console.error;
console.error=(...args:unknown[])=>{
  if(args.length===1 && typeof args[0]==="string" &&
     args[0].trim()==="INFO: Created TensorFlow Lite XNNPACK delegate for CPU.")return;
  priorConsoleError(...args);
};
try{let detector=landmarkerRef.current;if(!detector){const vision=await FilesetResolver.forVisionTasks(WASM);detector=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:MODEL,delegate:"CPU"},runningMode:"VIDEO",numPoses:1,minPoseDetectionConfidence:0.55,minPosePresenceConfidence:0.55,minTrackingConfidence:0.55});landmarkerRef.current=detector;}const extracted:Sample[]=[];const fps=8,total=Math.min(320,Math.max(1,Math.floor(vid.duration*fps)));for(let i=0;i<total;i++){if(cancelRef.current)throw new Error("Analysis cancelled");const t=Math.min(vid.duration-0.005,i/fps);
      await seek(vid,t);
      await allowVideoFrameToPaint();
      if(vid.readyState<HTMLMediaElement.HAVE_CURRENT_DATA || !vid.videoWidth || !vid.videoHeight){throw new Error(`Video frame at ${t.toFixed(2)}s is not decoded. Please try an H.264 MP4.`);}
      // Draw the decoded frame to a canvas. Inference on the canvas avoids browser
      // video-frame timing races and provides explicit nonzero input dimensions.
      if(canvas.width!==vid.videoWidth)canvas.width=vid.videoWidth;
      if(canvas.height!==vid.videoHeight)canvas.height=vid.videoHeight;
      const ctx=canvas.getContext("2d");
      if(!ctx)throw new Error("Canvas 2D context unavailable");
      ctx.drawImage(vid,0,0,canvas.width,canvas.height);
      const result=detector.detectForVideo(canvas,1+i*(1000/fps));
      extracted.push(makeSample(t,result.landmarks[0]??null));if(i%4===0){setProgress(Math.round((i+1)/total*100));await new Promise<void>(resolve=>setTimeout(resolve,0));}}framesRef.current=extracted;setSamples(extracted);setReps(detectSquats(extracted));setProgress(100);await seek(vid,Math.min(previousTime,vid.duration-0.01));if(originallyPlaying)await vid.play().catch(()=>{});}catch(e){console.error("PR Form Review analysis failed:",e);setError(e instanceof Error?`${e.name}: ${e.message}`:String(e));}finally{console.error=priorConsoleError;setBusy(false);}}
function onTime(){const vid=videoRef.current,overlay=overlayRef.current;if(!vid||!overlay)return;setPosition(vid.currentTime);if(!showPose){overlay.getContext("2d")?.clearRect(0,0,overlay.width,overlay.height);return;}const data=framesRef.current;if(!data.length)return;const index=Math.min(data.length-1,Math.max(0,Math.round(vid.currentTime*8)));paint(overlay,vid,data[index]);}
useEffect(()=>{const vid=videoRef.current,overlay=overlayRef.current;if(!vid||!overlay)return;if(!showPose){overlay.getContext("2d")?.clearRect(0,0,overlay.width,overlay.height);return;}const data=framesRef.current;if(!data.length)return;paint(overlay,vid,data[Math.min(data.length-1,Math.max(0,Math.round(vid.currentTime*8)))]);},[showPose,samples]);
const seekTo=(time:number)=>{const video=videoRef.current;if(!video)return;video.pause();video.currentTime=Math.max(0,Math.min(time,Math.max(0,video.duration-0.01)));};
return <main className="mx-auto w-full max-w-[1920px] px-5 pb-12 pt-7 sm:px-8 lg:px-12 2xl:px-20">
  <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <Link href="/portfolio" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 transition-colors hover:text-lime-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-400">← Portfolio</Link>
      <div className="mt-2 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl border border-lime-400/30 bg-lime-400/10 text-xl text-lime-300">◎</div><div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">AI Form Review</h1><p className="mt-0.5 text-sm text-zinc-400">Track movement, inspect your reps, and ask Perry</p></div></div>
    </div>
    <Link href="/training-plans" className="inline-flex items-center rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-lime-400/50 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400">Training Studio →</Link>
  </header>
  <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <div className="min-w-0 space-y-4 xl:sticky xl:top-5">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 shadow-sm shadow-black/20 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Squat video</h2><p className="mt-1 text-xs text-zinc-400">Full body visible · Side view recommended</p></div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow-sm shadow-lime-400/10 transition hover:bg-lime-300 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lime-400">↑ {videoUrl?"Change video":"Upload video"}<input type="file" accept="video/*" className="sr-only" onChange={e=>onFile(e.target.files?.[0])}/></label>
        </div>
        {videoUrl ? <>
          <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-black"><video key={videoUrl} ref={videoRef} src={videoUrl} controls playsInline preload="auto" className="block max-h-[65vh] w-full object-contain" onTimeUpdate={onTime} onSeeked={onTime} onLoadedMetadata={e=>{if(e.currentTarget.duration>MAX_SECONDS)setError(`Video is too long. Please use a clip under ${MAX_SECONDS} seconds.`);}}/><canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full"/></div>
          <canvas ref={canvasRef} className="hidden"/>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="max-w-[65%] truncate text-xs text-zinc-400" title={filename}>{filename}</span><label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-200"><input type="checkbox" checked={showPose} onChange={e=>setShowPose(e.target.checked)} className="h-4 w-4 accent-lime-400"/>Skeleton overlay</label></div>
          <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" onClick={()=>void runAnalysis()} disabled={busy||!!error} className="inline-flex items-center justify-center rounded-xl bg-lime-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-lime-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400 disabled:cursor-not-allowed disabled:opacity-50">{busy?`Analyzing… ${progress}%`:samples.length?"Reanalyze video":"Analyze video →"}</button>{busy&&<button type="button" onClick={()=>{cancelRef.current=true}} className="rounded-xl border border-amber-400/50 bg-amber-400/10 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/20">Cancel analysis</button>}</div>
          {busy&&<div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full bg-lime-400 transition-all" style={{width:`${progress}%`}}/></div>}
        </> : <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-900/30 p-8 text-center"><span className="text-4xl">🎥</span><h3 className="mt-4 text-lg font-medium text-zinc-100">Upload a squat clip</h3><p className="mt-2 max-w-sm text-sm text-zinc-400">Your video stays in this browser. Choose an MP4 or WebM video up to 40 seconds and 90 MB.</p></div>}
        {error&&<p role="alert" className="mt-4 rounded-xl border border-red-700/60 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
      </section>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm" aria-label="Analysis statistics">
        <span className="text-zinc-400">Reps <strong className="ml-1 text-base font-semibold text-lime-300">{samples.length?reps.length:"—"}</strong></span><span className="hidden h-4 w-px bg-zinc-700 sm:block"/><span className="text-zinc-400">Frames <strong className="ml-1 font-semibold text-zinc-100">{samples.length||"—"}</strong></span><span className="hidden h-4 w-px bg-zinc-700 sm:block"/><span className="text-zinc-400">Position <strong className="ml-1 font-semibold text-zinc-100">{position.toFixed(1)}s</strong></span>
      </div>
      {samples.length>0&&<p className="px-1 text-xs leading-5 text-zinc-400">{describeQuality(samples)} · Rep detection is experimental.</p>}
      {reps.length>0&&<section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4"><h2 className="text-sm font-semibold text-white">Jump to rep</h2><div className="mt-3 flex flex-wrap gap-2">{reps.map((rep,index)=><button key={`${rep.start}-${index}`} type="button" onClick={()=>seekTo(rep.bottom)} className="rounded-lg border border-lime-500/40 bg-lime-400/10 px-3 py-2 text-xs font-semibold text-lime-200 transition hover:border-lime-400 hover:bg-lime-400/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400">▶ Rep {index+1} · {rep.bottom.toFixed(1)}s</button>)}</div></section>}
      <p className="px-1 text-xs leading-5 text-zinc-500">Measurements are approximate single-camera 2D estimates. PR cannot determine bracing, injury risk, or full 3D squat technique from this clip.</p>
    </div>
    <div className="min-w-0">
      {samples.length?<MovementInsights samples={samples} reps={reps} onSeek={seekTo}/>:<section className="flex min-h-[430px] flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 p-7 text-center"><span className="text-3xl text-lime-300">⌁</span><h2 className="mt-3 text-lg font-semibold text-white">Movement analysis & Perry</h2><p className="mt-2 max-w-sm text-sm leading-6 text-zinc-400">Analyze your video to see clickable angle graphs, rep comparisons, and Perry’s coaching right beside playback.</p></section>}
    </div>
  </div>
</main>;
}

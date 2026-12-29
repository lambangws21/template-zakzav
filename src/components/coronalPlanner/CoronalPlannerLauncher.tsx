"use client";

import { useEffect, useRef, useState } from "react";
import type { CanvasSeed } from "../../lib/coronalPlanner/seed";
import CoronalPlanner from "./CoronalPlanner";

function PlannerDialog({seed,onClose}:{seed:CanvasSeed;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    if(dialog && !dialog.open)dialog.showModal();
    return ()=>{if(dialog?.open)dialog.close();};
  },[]);
  return <dialog ref={ref} aria-label="Coronal Alignment Planner"
    onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>e.stopPropagation()}
    className="fixed inset-0 m-auto h-[95dvh] max-h-[95dvh] w-[98vw] max-w-none overflow-auto overscroll-contain rounded-xl border border-slate-400 bg-slate-100 p-0 text-slate-900 shadow-2xl backdrop:bg-black/70">
    <CoronalPlanner seed={seed} onClose={onClose}/>
  </dialog>;
}

export default function CoronalPlannerLauncher({seed}:{seed:CanvasSeed}){
  const [snapshot,setSnapshot]=useState<CanvasSeed|null>(null);
  return <>
    <button type="button" className="planning-inline-action" onClick={()=>setSnapshot(seed)}>
      Coronal Alignment Planner — AP / Long Leg
    </button>
    {snapshot&&<PlannerDialog seed={snapshot} onClose={()=>setSnapshot(null)}/>}
  </>;
}

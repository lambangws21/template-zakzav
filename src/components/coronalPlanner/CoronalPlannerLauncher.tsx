"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { alignmentLiterature, assumedMLDFA, mldfaSpread, estimateVCA } from "../../lib/hka/alignmentBounds";
import { resectionColors, resectionRegion, unit, dot, sub } from "../../lib/coronalPlanner/geometry";

import type { ResectionBandSpec } from "../../lib/coronalPlanner/overlay";

const boneShape = "polygon(35% 4%,65% 4%,65% 38%,71% 48%,83% 57%,94% 72%,95% 85%,89% 95%,76% 98%,63% 95%,50% 88%,37% 95%,24% 98%,11% 95%,5% 85%,6% 72%,17% 57%,29% 48%,35% 38%)";

/** Compact coloured femoral silhouette with the resection contained inside. */
export function BoneCuttingIcon({ size = 22, hatched = true }: { size?: number; hatched?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ display: "inline-block", position: "relative", width: size, height: size, flex: "0 0 auto", verticalAlign: "middle" }}
    >
      <span style={{ position: "absolute", inset: 0, clipPath: boneShape, background: "#64748b" }} />
      <span style={{
        position: "absolute", inset: 1, clipPath: boneShape,
        background: "#e8e6dc",
      }}>
        <span style={{
          position: "absolute", left: 0, right: 0, top: "62%", bottom: 0,
          background: hatched
            ? "repeating-linear-gradient(135deg, #15803d 0 1px, #86efac 1px 3px)"
            : "#4ade80",
          borderTop: "2px solid #047857",
          transform: "skewY(-8deg)",
          transformOrigin: "left top",
        }} />
      </span>
    </span>
  );
}


/** Visual sample of the exact band between the joint and resection lines. */
export function ResectionHatchIcon({ size = 24 }: { size?: number }) {
  return <span aria-hidden="true" style={{
    display:"inline-block",flex:"0 0 auto",width:size,height:Math.round(size*.55),
    verticalAlign:"middle",borderTop:"2px solid #ef4444",borderBottom:"2px solid #16a34a",
    borderRadius:2,background:"repeating-linear-gradient(135deg,#166534 0 1px,#86efac 1px 4px)",
  }}/>;
}

export type ResectionLayerSelection = "femur" | "tibia" | "separate" | "combined";
function ResectionHighlightCard({bone,band}: {bone:"femur"|"tibia";band?:ResectionBandSpec}) {
  const color=band?.color??resectionColors[bone];
  const polygon=band?resectionRegion(band.med,band.lat,band.through,band.normal):[];
  const minX=Math.min(...polygon.map(p=>p.x)), minY=Math.min(...polygon.map(p=>p.y));
  const width=Math.max(1,Math.max(...polygon.map(p=>p.x))-minX);
  const height=Math.max(1,Math.max(...polygon.map(p=>p.y))-minY);
  const clip=polygon.length>=3?"polygon("+polygon.map(p=>`${100*(p.x-minX)/width}% ${100*(p.y-minY)/height}%`).join(",")+")":undefined;
  const thickness=(side:"med"|"lat")=>{
    if(!band)return "—";
    const mm=side==="med"?band.medialMm:band.lateralMm;
    if(mm!=null&&Number.isFinite(mm))return mm.toFixed(1)+" mm";
    const normal=unit(band.normal);
    return normal?dot(sub(band.through,band[side]),normal).toFixed(1)+" px":"—";
  };
  return <div data-resection-highlight-card style={{border:`1px solid ${color}`,borderRadius:6,padding:6,background:`color-mix(in srgb,${color} 10%,var(--pw-panel))`,minWidth:0}}>
    <strong style={{color}}>{bone==="femur"?"Femur":"Tibia"}</strong>
    <div aria-label={"Bentuk arsiran "+bone} style={{height:30,display:"flex",alignItems:"center",justifyContent:"center",background:"#0f172a",borderRadius:3,margin:"4px 0"}}>
      {clip?<span style={{display:"block",width:"90%",height:`${Math.max(5,Math.min(26,90*height/width))}px`,clipPath:clip,background:`repeating-linear-gradient(135deg,${color} 0 2px,#263238 2px 5px)`}}/>:<span style={{fontSize:10,color:"#94a3b8"}}>Belum dipotong</span>}
    </div>
    <div style={{display:"flex",justifyContent:"space-between",gap:4,fontSize:11,fontVariantNumeric:"tabular-nums"}}>
      <span>M <b>{thickness("med")}</b></span><span>LAT <b>{thickness("lat")}</b></span>
    </div>
  </div>;
}
export function ResectionLayerActions({ femur, tibia, bands=[], onCreate, hatchVisible, lineVisible, onHatch, onLine }: {
  femur:boolean;tibia:boolean;bands?:ResectionBandSpec[];onCreate?:(selection:ResectionLayerSelection)=>unknown;
  hatchVisible?:boolean;lineVisible?:boolean;onHatch?:()=>void;onLine?:()=>void;
}) {
  const action="rounded-md border border-[var(--pw-line)] bg-[var(--pw-raised)] px-2 py-1.5 text-[var(--pw-text)] disabled:opacity-40";
  return <div className="space-y-1 rounded-lg border border-emerald-500/60 p-2" data-resection-layer-actions aria-label="Hasil arsiran">
    <strong className="font-semibold">Hasil arsiran reseksi</strong>
    <div data-resection-highlight style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5}}>
      {(["femur","tibia"] as const).map(bone=>{
        const band=bands.find(b=>b.bone===bone);
        return onCreate ? <button type="button" key={bone} aria-label={"Simpan layer arsiran "+bone} disabled={!band}
          className="min-w-0 text-left disabled:cursor-default" onClick={()=>onCreate(bone)}>
          <ResectionHighlightCard bone={bone} band={band}/>
        </button> : <ResectionHighlightCard key={bone} bone={bone} band={band}/>;
      })}
    </div>
    {(onHatch||onLine)&&<div className="grid grid-cols-2 gap-1" data-resection-layer-buttons>
      {onHatch&&<button type="button" className={action} aria-pressed={hatchVisible} onClick={onHatch}>{hatchVisible?"◉":"○"} Arsiran</button>}
      {onLine&&<button type="button" className={action} aria-pressed={lineVisible} onClick={onLine}>{lineVisible?"◉":"○"} Garis potong</button>}
    </div>}
    {onCreate&&<>
      <button type="button" className={action + " w-full font-semibold !border-emerald-500"} disabled={!femur||!tibia} onClick={()=>onCreate("separate")}>
        <span style={{color:resectionColors.femur}}>●</span><span style={{color:resectionColors.tibia}}>●</span> Simpan &amp; tampilkan layer F + T
      </button>
      <details open>
        <summary className="cursor-pointer text-xs">Layer per tulang</summary>
        <div className="grid grid-cols-2 gap-1" data-resection-layer-buttons>
          <button type="button" className={action} disabled={!femur} onClick={()=>onCreate("femur")}><span style={{color:resectionColors.femur}}>●</span> Femur</button>
          <button type="button" className={action} disabled={!tibia} onClick={()=>onCreate("tibia")}><span style={{color:resectionColors.tibia}}>●</span> Tibia</button>
          <button type="button" className={action + " col-span-2"} disabled={!femur||!tibia} onClick={()=>onCreate("combined")}>Gabungkan F+T</button>
        </div>
      </details>
    </>}
  </div>;
}

export function VcaExplanation({ anatomical, actual }: { anatomical:number|null; actual?:number|null }) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const estimate=estimateVCA(anatomical);
  const degrees=(value:number|null|undefined)=>value==null||!Number.isFinite(value)?"—":value.toFixed(1)+"°";
  return <>
    <button type="button" className="rounded-md border border-amber-500/60 px-2 py-1 text-xs font-semibold" onClick={()=>dialog.current?.showModal()}>Asal nilai VCA</button>
    {mounted && createPortal(<dialog ref={dialog} aria-label="Asal nilai VCA" className="fixed inset-0 m-auto w-[min(92vw,420px)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-500 bg-slate-950 p-4 text-slate-100 shadow-2xl backdrop:bg-black/65" onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
      <div className="flex items-center justify-between gap-2">
        <strong className="text-base text-amber-300">Asal nilai VCA</strong>
        <button type="button" aria-label="Tutup penjelasan VCA" onClick={()=>dialog.current?.close()}>×</button>
      </div>
      <div className="my-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
        <small className="block text-amber-200">VCA perkiraan AP</small>
        <div className="text-2xl font-bold tabular-nums text-amber-300">{degrees(estimate?.deg)}</div>
        <div className="mt-2 text-sm">VCA = mLDFA asumsi − aLDFA terukur</div>
        <strong className="block text-lg tabular-nums">{assumedMLDFA}° − {degrees(anatomical)} = {degrees(estimate?.deg)}</strong>
      </div>
      <ul className="space-y-2 text-sm">
        <li><b>aLDFA</b> · sudut dari dua titik shaft femur dan joint line aktual.</li>
        <li><b>mLDFA {assumedMLDFA}° ± {mldfaSpread}°</b> · nilai referensi populasi dari literatur. Rentang ini bukan ketelitian pengukuran pasien.</li>
        <li><b>VCA aktual</b> · sudut anatomis–mekanis pada Long Leg dengan pusat kaput femoris.</li>
      </ul>
      {actual!=null&&<p className="mt-2 text-sm">VCA Long Leg terukur: <b>{degrees(actual)}</b></p>}
      <p className="mt-3 text-xs text-slate-300">AP pendek hanya menghasilkan estimasi edukasi.</p>
      <div className="mt-3 grid gap-2 text-xs">
        <a className="text-cyan-300 underline" target="_blank" rel="noreferrer" href={alignmentLiterature.radiographic.url}>Referensi mLDFA · Radiological assessment ↗</a>
        <a className="text-cyan-300 underline" target="_blank" rel="noreferrer" href={alignmentLiterature.vca.url}>Studi VCA / FMAA ↗</a>
        <button className="mt-2 rounded-md border border-slate-600 p-2" type="button" onClick={()=>dialog.current?.close()}>Tutup</button>
      </div>
    </dialog>,document.body)}
  </>;
}

export default function CoronalPlannerLauncher({
  onOpen,
  disabled = false,
}: {
  onOpen: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="planning-inline-action"
      disabled={disabled}
      onClick={onOpen}
    >
      Coronal Alignment
    </button>
  );
}

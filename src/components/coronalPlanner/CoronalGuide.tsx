"use client";

import { KEY_HINT, KEY_LABEL, coronalGuideImage, coronalGuidePoint } from "../../lib/coronalPlanner/demo";
import { shaftIssues, type ShaftIssue, type Key, ALL_SHAFT_PAIRS, anatomyColors, mid } from "../../lib/coronalPlanner/geometry";
import { isCalibrationKey, keysFor } from "../../lib/coronalPlanner/workspace";
import { displayKeys } from "../../lib/coronalPlanner/overlay";
import { ChevronLeft, ChevronRight, Undo2, Redo2 } from "lucide-react";
import { alignmentText, type AlignedCuts, type PreviewMode, cutPreview } from "../../lib/coronalPlanner/preview";
import type { Controller } from "./CoronalPlanner";

export const button =
  "min-h-9 rounded-md border border-[var(--pw-line)] bg-[var(--pw-raised)] px-2.5 py-1.5 text-[var(--pw-text)] hover:border-[var(--pw-accent)] disabled:opacity-40";
export const chosen = (v: boolean) => button + (v ? " !border-[var(--pw-accent)] !bg-[var(--pw-tint)] font-semibold" : "");
const issueText: Record<ShaftIssue, string> = {
  "too-close": "dua level shaft terlalu dekat untuk membentuk sumbu.",
  short: "jarak antar level lebih pendek dari lebar shaft, sumbu kurang andal.",
  oblique: "pasangan korteks miring terhadap shaft, samakan levelnya.",
  swapped: "titik medial dan lateral tertukar.",
  "middle-level": "level tengah harus berada di antara level proksimal dan distal.",
};

/** The active wizard landmark is highlighted on the reference radiograph. */
function CoronalLandmarkPicture({control:c}:{control:Controller}) {
  const d=c.live!;
  const key=c.active;
  const radiograph=coronalGuideImage(d.mode,d.side);
  const active=coronalGuidePoint(key,d.side,d.medialLeft,d.mode);
  if(!active)return null;
  const side=d.side==="L"?"Kiri":"Kanan";
  const flip=d.medialLeft!==(d.side==="L");
  const pair=ALL_SHAFT_PAIRS.find(p=>p.medial===key||p.lateral===key||p.mid===key);
  let pairKeys: Key[]=[];
  let color="#D9B947";
  if(pair)pairKeys=[pair.medial,pair.lateral];
  else if(key==="fMed"||key==="fLat"){pairKeys=["fMed","fLat"];color=anatomyColors.femur.joint;}
  else if(key==="tMed"||key==="tLat"){pairKeys=["tMed","tLat"];color=anatomyColors.tibia.joint;}
  const ends=pairKeys.map(k=>coronalGuidePoint(k,d.side,d.medialLeft,d.mode)).filter(Boolean);
  const center=pair&&ends.length===2?mid(ends[0]!,ends[1]!):null;
  const span=ends.length===2?Math.abs(ends[0]!.x-ends[1]!.x):0;
  const width=Math.min(radiograph.width, Math.max(radiograph.width*(d.mode==="ap"?0.72:0.43), span*1.5));
  const height=Math.min(radiograph.height,width*1.16);
  const focus=center??(ends.length===2?mid(ends[0]!,ends[1]!):active);
  const x=Math.max(0,Math.min(radiograph.width-width,focus.x-width/2));
  const y=Math.max(0,Math.min(radiograph.height-height,focus.y-height/2));
  const markerScale=width/360;
  return <details open className="rounded-lg border border-[var(--pw-line)] p-1.5">
    <summary className="cursor-pointer px-1 text-xs font-semibold">X-ray panduan · {side}</summary>
    <svg data-coronal-guide-image viewBox={`${x} ${y} ${width} ${height}`} role="img" aria-label={`X-ray panduan ${KEY_LABEL[key]}, sisi ${side}`}
      style={{display:"block",width:"100%",height:190,background:"#101820",borderRadius:5,marginTop:4}}>
      <image href={radiograph.src} width={radiograph.width} height={radiograph.height} transform={flip?`translate(${radiograph.width} 0) scale(-1 1)`:undefined}/>
      {ends.length===2 && <g>
        <line x1={ends[0]!.x} y1={ends[0]!.y} x2={ends[1]!.x} y2={ends[1]!.y} stroke="#17212a" strokeWidth={8*markerScale} strokeLinecap="round"/>
        <line x1={ends[0]!.x} y1={ends[0]!.y} x2={ends[1]!.x} y2={ends[1]!.y} stroke={color} strokeWidth={4*markerScale} strokeLinecap="round"/>
        {ends.map((point,i)=><circle key={i} cx={point!.x} cy={point!.y} r={8*markerScale} fill="#263238" stroke={color} strokeWidth={3*markerScale}/>)}
        {center&&<circle cx={center.x} cy={center.y} r={7*markerScale} fill="#22D3EE" stroke="#0f172a" strokeWidth={3*markerScale}/>}
      </g>}
      <circle cx={active.x} cy={active.y} r={15*markerScale} fill="none" stroke="white" strokeWidth={4*markerScale}/>
      <circle cx={active.x} cy={active.y} r={6*markerScale} fill="#FBBF24" stroke="#111827" strokeWidth={2*markerScale}/>
    </svg>
    <small className="block px-1 pt-1 text-[var(--pw-muted)]">X-ray contoh{flip?" · orientasi cermin":""} · cocokkan titik pada foto aktif. <a href={radiograph.sourceUrl} target="_blank" rel="noreferrer" className="underline">{radiograph.credit}</a> · <a href={radiograph.licenseUrl} target="_blank" rel="noreferrer" className="underline">{radiograph.license}</a></small>
  </details>;
}

/** One instruction at a time, on the existing X-ray canvas. */
export function CoronalGuide({ control: c }: { control: Controller }) {
  const d = c.live;
  if (!d) return null;
  const keys = keysFor(d.mode, d.shaftMethod).filter((k) => !isCalibrationKey(k));
  const done = keys.filter((k) => d.points[k]).length;
  const visibleKeys=displayKeys(d,c.display).filter(k=>!isCalibrationKey(k));
  const index=visibleKeys.indexOf(c.active);
  const focusPoint=(key:Key|undefined)=>{if(key){c.setActive(key);c.setPlacing(true);}};
  const waiting = !d.points[c.active];
  const issues = (["femur", "tibia"] as const).flatMap((bone) =>
    shaftIssues(d.points, bone, d.medialLeft, d.shaftMethod === "cortex3").map((issue) => ({ bone, issue })));
  return (
    <section aria-label="Panduan landmark" className="space-y-2">
      <div aria-live="polite" className="rounded-lg border border-[var(--pw-accent)] p-3">
        <strong className="block text-base leading-snug">{KEY_LABEL[c.active]}</strong>
        <span className="text-[var(--pw-muted)]">{waiting ? KEY_HINT[c.active] : "Geser ujung untuk koreksi sudut. Geser center untuk memindahkan garis."}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className="text-[var(--pw-muted)]">{done}/{keys.length} titik {done===keys.length?"lengkap":"terpasang"}</span>
        {index>=0&&<strong>Titik {index+1}/{visibleKeys.length}</strong>}
      </div>
      <progress className="block h-2 w-full accent-cyan-500" max={keys.length} value={done} aria-label="Kemajuan landmark" />
      <div className="grid grid-cols-2 gap-1.5">
        <button className={button+" flex items-center justify-center gap-1"} disabled={index<=0} onClick={()=>focusPoint(visibleKeys[index-1])}><ChevronLeft size={15}/>Sebelumnya</button>
        <button className={button+" flex items-center justify-center gap-1"} disabled={index>=visibleKeys.length-1} onClick={()=>focusPoint(visibleKeys[index+1])}>Berikutnya<ChevronRight size={15}/></button>
      </div>
      <CoronalLandmarkPicture control={c}/>
      <div className="grid grid-cols-2 gap-1.5">
        <button className={button+" flex items-center justify-center gap-1"} disabled={!c.canUndo} onClick={c.undo}><Undo2 size={14}/>Urungkan</button>
        <button className={button+" flex items-center justify-center gap-1"} disabled={!c.canRedo} onClick={c.redo}><Redo2 size={14}/>Ulangi</button>
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-[var(--pw-muted)]">Reset titik per tulang</summary>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <button className={button} onClick={() => c.reset("femur")}>Reset femur</button>
          <button className={button} onClick={() => c.reset("tibia")}>Reset tibia</button>
        </div>
      </details>
      {issues.map(({ bone, issue }) => (
        <p key={bone + issue} role="status" className="font-medium text-rose-500">{bone === "femur" ? "Femur" : "Tibia"}: {issueText[issue]}</p>
      ))}
    </section>
  );
}

/** Shows the tibia realigned so both planned cuts are parallel. */
export function CutPreviewControl({ aligned, mode, onMode, long, missing, onRealCut, hasRealCut = false }: {
  aligned: AlignedCuts | null; mode: PreviewMode; onMode: (mode: PreviewMode) => void; long: boolean; missing: string;
  onRealCut?: (mode: Exclude<PreviewMode,false>) => void; hasRealCut?: boolean;
}) {
  const current = cutPreview(aligned, mode);
  return (
    <section className="space-y-2" aria-label="Simulasi hasil potong">
      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Mode hasil potong">
        <button type="button" className={chosen(mode === "cut")} aria-pressed={mode === "cut"} disabled={!aligned} onClick={() => onMode(mode === "cut" ? false : "cut")}>Hasil potong</button>
        <button type="button" className={chosen(mode === "aligned")} aria-pressed={mode === "aligned"} disabled={!aligned} onClick={() => onMode(mode === "aligned" ? false : "aligned")}>Koreksi alignment</button>
      </div>
      {onRealCut && <button type="button" className={button + " w-full font-semibold !border-emerald-500 !text-emerald-600"} disabled={!aligned}
        onClick={() => onRealCut(mode === "aligned" ? "aligned" : "cut")}>
        {hasRealCut ? "Buat ulang Real Cut" : "Real Cut · Buat 2 layer"}
      </button>}
      {current ? (
        <>
          <strong className="block tabular-nums">{alignmentText(current)}{mode === "aligned" && current.hka !== null && ` · HKA ${current.hka.toFixed(1)}°`}</strong>
          <p className="text-[var(--pw-muted)]">{mode === "cut" ? "Bagian yang terpotong dikeluarkan dari pratinjau foto." : "Celah antar tulang skematik."}{mode === "aligned" && !long ? " HKA tidak dapat ditentukan dari Knee AP." : ""}</p>
          <button type="button" className={button + " w-full"} onClick={() => onMode(false)}>Kembali ke perencanaan</button>
        </>
      ) : !aligned ? <p className="text-[var(--pw-muted)]">{missing}</p> : null}
    </section>
  );
}

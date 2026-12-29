"use client";

import { useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import { add, axis, mid, mul, norm, rotate, scaleMm, sub, measureBone, measureHka, planCut, type Point, type Key, type Landmarks, type Mode, type Side, type Bone, type ReferenceSide, type BoneMeasurement, type CutPlan } from "../../lib/coronalPlanner/geometry";
import { ANATOMY_KEYS, LONG_KEYS, CAL_KEYS, KEY_LABEL, demo, type Frame } from "../../lib/coronalPlanner/demo";

import { fromCanvas, type CanvasSeed } from "../../lib/coronalPlanner/seed";

type Target={kind:"anatomical"|"mechanical";angle:number;depth:number|null;reference:ReferenceSide};
type CaseData={
  frame:Frame; points:Landmarks; image:string|null; side:Side; medialLeft:boolean;
  knownMm:number|null; inheritedScale:number|null; source:"demo"|"empty"|"canvas"|"upload"; fOffset:number|null;tOffset:number|null;
  fTarget:Target;tTarget:Target
};
type ActiveMode=Mode|"compare";
const C={axis:"#38bdf8",mechanical:"#eab308",joint:"#fb7185",cut:"#4ade80",depth:"#fbbf24",cal:"#c4b5fd"};
const fmt=(n:number|null|undefined,unit="°",digits=1)=>n==null||!Number.isFinite(n)?"—":n.toFixed(digits)+unit;
const signed=(n:number|null|undefined)=>n==null?"—":(n>0?"+":"")+n.toFixed(1)+"°";
const num=(s:string)=>s.trim()===""?null:Number.isFinite(Number(s))?Number(s):null;
const baseTarget=(f:boolean):Target=>({kind:"anatomical",angle:90,depth:null,reference:f?"medial":"lateral"});
function makeCase(mode:Mode,side:Side="L"):CaseData{
  const medialLeft=side==="L";const d=demo(mode,medialLeft);
  return {...d,image:null,side,medialLeft,inheritedScale:null,source:"demo",fOffset:mode==="ap"?6:null,tOffset:mode==="ap"?0:null,
    fTarget:{kind:mode==="long"?"mechanical":"anatomical",angle:mode==="long"?90:84,depth:9,reference:"medial"},
    tTarget:{kind:mode==="long"?"mechanical":"anatomical",angle:90,depth:9,reference:"lateral"}};
}
function emptyCase(mode:Mode,side:Side):CaseData{
  return {...makeCase(mode,side),points:{},knownMm:null,inheritedScale:null,source:"empty",fOffset:null,tOffset:null,fTarget:baseTarget(true),tTarget:baseTarget(false)};
}
function initial(seed?:CanvasSeed):Record<Mode,CaseData>{
  if(!seed)return {ap:makeCase("ap"),long:makeCase("long")};
  const data={ap:emptyCase("ap",seed.side),long:emptyCase("long",seed.side)};
  const copied=fromCanvas(seed);
  if(copied)data[seed.mode]={...data[seed.mode],...copied,image:seed.src,source:"canvas"};
  return data;
}
function results(d:CaseData,mode:Mode) {
  const f=measureBone(d.points,mode,"femur",d.medialLeft);
  const t=measureBone(d.points,mode,"tibia",d.medialLeft);
  const mm=scaleMm(d.points,d.knownMm)??d.inheritedScale;
  const options=(target:Target,offset:number|null)=>({targetKind:target.kind,targetAngle:target.angle,assumedOffset:mode==="ap"?offset:null,mmPerPixel:mm,reference:target.reference,depthMm:target.depth});
  const fp=f?planCut(f,"femur",d.medialLeft,options(d.fTarget,d.fOffset)):null;
  const tp=t?planCut(t,"tibia",d.medialLeft,options(d.tTarget,d.tOffset)):null;
  const amF=f?(f.mechanicalAngle??(mode==="ap"&&d.fOffset!==null?f.anatomicalAngle+d.fOffset:null)):null;
  const amT=t?(t.mechanicalAngle??(mode==="ap"&&d.tOffset!==null?t.anatomicalAngle+d.tOffset:null)):null;
  return {f,t,fp,tp,mm,amF,amT,hka:mode==="long"?measureHka(d.points,d.medialLeft):null};
}

function Line({a,b,color,dash=false,weight=2}:{a:Point;b:Point;color:string;dash?:boolean;weight?:number}){
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={weight} strokeDasharray={dash?"6 5":undefined} vectorEffect="non-scaling-stroke" strokeLinecap="round"/>;
}
function Dot({p,color,r=4}:{p:Point;color:string;r?:number}){
  return <circle cx={p.x} cy={p.y} r={r} fill={color}/>;
}
function AnatomySchematic({frame,mode,medialLeft}:{frame:Frame;mode:Mode;medialLeft:boolean}){
  // Static synthetic illustration. Landmarks are independent and can be moved.
  const y=mode==="long"?485:270;
  const long=mode==="long";
  return <g transform={medialLeft?undefined:`translate(${frame.width} 0) scale(-1 1)`} fill="#b5b0a6" stroke="#e4e0d8" strokeOpacity=".35" strokeWidth="1.2">
    {long&&<><circle cx="166" cy="65" r="32"/><path d={`M168 83 Q197 86 239 105 L237 ${y-122} L184 ${y-122} L184 125 L151 91Z`}/></>}
    <path d={`M181 ${long?122:12} L239 ${long?122:12} L238 ${y-118} Q238 ${y-58} 266 ${y-34} Q297 ${y+1} 268 ${y-6} Q242 ${y+8} 210 ${y-20} Q179 ${y+17} 152 ${y+6} Q126 ${y-3} 153 ${y-38} Q182 ${y-64} 181 ${y-118} Z`}/>
    <path d={`M152 ${y+37} Q181 ${y+25} 210 ${y+30} Q242 ${y+15} 268 ${y+23} Q278 ${y+58} 245 ${y+90} L241 ${long?865:frame.height-9} L180 ${long?865:frame.height-9} L177 ${y+90} Q144 ${y+68} 152 ${y+37}Z`}/>
    <path d={`M279 ${y+48} Q300 ${y+45} 293 ${y+90} L268 ${long?872:frame.height-10} L255 ${long?872:frame.height-10} L269 ${y+90} Z`}/>
    {long&&<path d="M180 854 Q171 873 177 889 H237 Q251 880 241 855Z"/>}
  </g>;
}

function BoneOverlay({measurement:m,plan:p,bone,show,frame}:{measurement:BoneMeasurement|null;plan:CutPlan|null;bone:Bone;show:{reference:boolean;actual:boolean;cut:boolean;mechanical:boolean};frame:Frame}){
  if(!m)return null;
  const ctr=mid(m.med,m.lat),span=norm(sub(m.lat,m.med))*0.9;
  let perpendicular=rotate(m.axis,90);
  if(perpendicular.x<0)perpendicular=mul(perpendicular,-1);
  const refA=add(ctr,mul(perpendicular,-span)),refB=add(ctr,mul(perpendicular,span));
  const jointA=add(ctr,mul(m.joint,-span)),jointB=add(ctr,mul(m.joint,span));
  const r=Math.max(3,frame.width*.009);
  const labelScale=frame.width*.027;
  const referenceShift=bone==="femur"?-span*.16:span*.16;
  return <g pointerEvents="none">
    {show.reference&&<>
      <Line a={refA} b={refB} color={C.axis} dash/>
      <text x={refA.x} y={refA.y+referenceShift} fill={C.axis} fontSize={labelScale}>90°</text>
    </>}
    {show.actual&&<><Line a={jointA} b={jointB} color={C.joint} weight={2.5}/><Dot p={m.med} color={C.joint} r={r}/><Dot p={m.lat} color={C.joint} r={r}/></>}
    {show.cut&&p&&(()=>{
      const center=p.through&&p.medProjection&&p.latProjection?mid(p.medProjection,p.latProjection):ctr;
      const a=add(center,mul(p.direction,-span)),b=add(center,mul(p.direction,span));
      return <>
        {p.medProjection&&p.latProjection&&<polygon points={[m.med,m.lat,p.latProjection,p.medProjection].map(q=>q.x+","+q.y).join(" ")} fill={C.cut} opacity=".14"/>}
        <Line a={a} b={b} color={C.cut} weight={2.7} dash={!p.through}/>
        {!p.through&&<text x={a.x} y={a.y+(bone==="femur"?-labelScale:labelScale*1.4)} fill={C.cut} fontSize={labelScale*.88}>Arah saja</text>}
        {([{point:m.med,projection:p.medProjection,value:p.medialMm,label:"M"},{point:m.lat,projection:p.latProjection,value:p.lateralMm,label:"L"}]).map(({point,projection,value,label})=>projection&&<g key={label}>
          <Line a={point} b={projection} color={C.depth} weight={1.8}/>
          <Dot p={projection} color={C.depth} r={r*.7}/>
          <text x={point.x+(point.x<ctr.x?-r:r)} y={(point.y+projection.y)/2} textAnchor={point.x<ctr.x?"end":"start"} fill={C.depth} fontSize={labelScale*.9} paintOrder="stroke" stroke="#0f172a" strokeWidth="2">{fmt(value," mm")}</text>
        </g>)}
      </>;
    })()}
  </g>;
}

const buttonClass="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const fieldClass="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500";
function Field({label,children,hint}:{label:string;children:React.ReactNode;hint?:string}){
  return <label className="block space-y-1.5"><span className="text-xs font-semibold text-slate-600">{label}</span>{children}{hint&&<span className="block text-xs leading-snug text-slate-500">{hint}</span>}</label>;
}
function Metric({label,value,detail}:{label:string;value:string;detail?:string}){
  return <div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="text-xs text-slate-600">{label}</div><div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{value}</div>{detail&&<p className="mt-1 text-[11px] text-slate-500">{detail}</p>}</div>;
}
function TargetPanel({bone,target,onChange,measurement,plan,mode,offset}:{bone:Bone;target:Target;onChange:(v:Target)=>void;measurement:BoneMeasurement|null;plan:CutPlan|null;mode:Mode;offset:number|null}){
  const f=bone==="femur"; const mechanicalAvailable=measurement?.mechanicalOffset!=null||(mode==="ap"&&offset!==null);
  return <section className="space-y-3 rounded-xl border border-slate-200 p-4">
    <div className="flex items-center justify-between"><h3 className="font-bold text-slate-900">{f?"Distal femur":"Proximal tibia"}</h3><span className="text-xs text-slate-500">{f?"IM reference":"Tibial reference"}</span></div>
    <Field label="Referensi target">
      <select className={fieldClass} value={target.kind} onChange={e=>onChange({...target,kind:e.target.value as Target["kind"],angle:e.target.value==="mechanical"?90:(plan?.targetAnatomical??90)})}>
        <option value="anatomical">Anatomical axis</option>
        <option value="mechanical" disabled={!mechanicalAvailable}>Mechanical axis {mode==="ap"?"(asumsi)":""}</option>
      </select>
    </Field>
    <Field label={`Target ${target.kind==="anatomical"?"a":"m"}${f?"LDFA":"MPTA"} (°)`} hint="Target diisi pengguna; bukan rekomendasi sistem.">
      <input className={fieldClass} type="number" min="45" max="135" step=".1" value={target.angle} onChange={e=>{const v=num(e.target.value);if(v!==null)onChange({...target,angle:v})}}/>
    </Field>
    <div className="grid grid-cols-2 gap-2">
      <Field label="Sisi referensi">
        <select className={fieldClass} value={target.reference} onChange={e=>onChange({...target,reference:e.target.value as ReferenceSide})}><option value="medial">Medial</option><option value="lateral">Lateral</option></select>
      </Field>
      <Field label="Kedalaman input (mm)">
        <input type="number" min="0" step=".1" placeholder="Belum diisi" className={fieldClass} value={target.depth??""} onChange={e=>onChange({...target,depth:num(e.target.value)})}/>
      </Field>
    </div>
    {target.kind==="mechanical"&&!mechanicalAvailable&&<p className="text-xs font-medium text-amber-700">Referensi mekanis belum lengkap. Isi landmark atau pilih target anatomis.</p>}
    <div className="grid grid-cols-2 gap-2">
      <Metric label={f?"Sudut simulasi IM":"Cut relatif axis anatomi"} value={signed(plan?.guideSigned)} detail={f?"+ = valgus relatif sumbu IM model":"+ = varus relatif sumbu tibia lokal"}/>
      <Metric label="Perubahan joint line" value={fmt(plan?Math.abs(plan.change):null)} detail={plan?plan.change===0?"Tidak berubah":(f?plan.change<0:plan.change>0)?"Ke arah valgus":"Ke arah varus":undefined}/>
      <Metric label="Medial resection" value={fmt(plan?.medialMm," mm",2)}/>
      <Metric label="Lateral resection" value={fmt(plan?.lateralMm," mm",2)}/>
      <Metric label="Selisih L − M" value={fmt(plan?.differenceMm," mm",2)}/>
      <Metric label="Jarak antar landmark" value={fmt(plan?.widthMm," mm",2)}/>
    </div>
    {plan&&[plan.medialMm,plan.lateralMm].some(x=>x!==null&&x<0)&&<div className="rounded-lg bg-red-50 p-2 text-xs text-red-800">Nilai negatif: bidang model berada di luar permukaan tulang pada titik itu. Jangan ditafsirkan sebagai reseksi yang bisa dilakukan.</div>}
    {plan&&!plan.through&&<p className="text-xs text-slate-500">Garis hijau putus-putus hanya menunjukkan arah. Kalibrasi dan kedalaman input diperlukan untuk memodelkan lokasi reseksi.</p>}
  </section>;
}
function Compare({ap,long,confirmed,onConfirm}:{ap:CaseData;long:CaseData;confirmed:boolean;onConfirm:(v:boolean)=>void}){
  const a=results(ap,"ap"),l=results(long,"long");
  const valid=ap.side===long.side&&confirmed;
  const rows:[string,number|null|undefined,number|null|undefined][]=[
    ["aLDFA",a.f?.anatomicalAngle,l.f?.anatomicalAngle],["aMPTA",a.t?.anatomicalAngle,l.t?.anatomicalAngle],
    ["mLDFA",a.amF,l.amF],["mMPTA",a.amT,l.amT],
    ["VCA (offset bertanda)",ap.fOffset,l.f?.mechanicalOffset]
  ];
  return <section className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-xl font-bold">Perbandingan AP / Long-Leg</h2>
    <p className="mt-1 text-sm text-slate-500">AP: {ap.image?"gambar diunggah":"demo sintetis"} ({ap.side}) · Long-Leg: {long.image?"gambar diunggah":"demo sintetis"} ({long.side})</p>
    <label className="my-4 flex gap-2 rounded-lg bg-slate-100 p-3 text-sm text-slate-700"><input type="checkbox" checked={confirmed} onChange={e=>onConfirm(e.target.checked)}/>Saya mengonfirmasi keduanya mewakili sisi yang sama dan objek/pasien yang sama, atau pasangan demo.</label>
    {!valid&&<p className="mb-3 text-sm text-amber-800">Selisih dinonaktifkan sampai sisi cocok dan pasangan dikonfirmasi.</p>}
    <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="p-3">Parameter</th><th className="p-3">Knee AP</th><th className="p-3">Long-Leg</th><th className="p-3">AP − Long</th></tr></thead><tbody>
      {rows.map(([label,x,y])=><tr className="border-b border-slate-100" key={label}><th className="p-3 font-semibold">{label}</th><td className="p-3 tabular-nums">{fmt(x)}</td><td className="p-3 tabular-nums">{fmt(y)}</td><td className="p-3 font-semibold tabular-nums">{valid&&x!=null&&y!=null?signed(x-y):"—"}</td></tr>)}
      <tr><th className="p-3 font-semibold">HKA (sudut internal)</th><td className="p-3">Tidak tersedia</td><td className="p-3">{fmt(l.hka?.included)}</td><td className="p-3">—</td></tr>
    </tbody></table></div>
    <p className="mt-4 text-xs text-slate-600">Nilai mekanis AP hanya hasil asumsi yang dimasukkan pengguna. Perbandingan ini bukan metode validasi klinis, dan tidak menyesuaikan perbedaan proyeksi atau posisi pasien.</p>
  </section>;
}

export default function CoronalPlanner({seed,onClose}:{seed?:CanvasSeed;onClose?:()=>void}={}){
  const [mode,setMode]=useState<ActiveMode>(seed?.mode??"ap");
  const [data,setData]=useState<Record<Mode,CaseData>>(()=>initial(seed));
  const [active,setActive]=useState<Key>("fProx");
  const [confirmed,setConfirmed]=useState(false);
  const [notice,setNotice]=useState(seed?.cropped?"Gambar asli dibuka. Crop aktif: landmark dan skala tidak disalin; masukkan ulang.":"");
  const [uploading,setUploading]=useState(false);
  const [show,setShow]=useState({reference:true,actual:true,cut:true,mechanical:true});
  const svg=useRef<SVGSVGElement|null>(null);
  const drag=useRef<{key:Key;pointerId:number;mode:Mode}|null>(null);
  const file=useRef<HTMLInputElement|null>(null);
  const editMode:Mode=mode==="long"?"long":"ap",d=data[editMode];
  const r=results(d,editMode);
  const keys=[...ANATOMY_KEYS,...(editMode==="long"?LONG_KEYS:[]),...CAL_KEYS];
  const anatomyCount=keys.filter(k=>d.points[k]).length;
  function patch(which:Mode,value:Partial<CaseData>){
    setConfirmed(false);
    setData(prev=>({...prev,[which]:{...prev[which],...value}}));
  }
  function point(which:Mode,k:Key,p:Point){
    setConfirmed(false);
    setData(prev=>({...prev,[which]:{...prev[which],points:{...prev[which].points,[k]:p},...(CAL_KEYS.includes(k)?{inheritedScale:null}:{})}}));
  }
  function changeMode(m:ActiveMode){if(uploading)return;setMode(m);setActive("fProx");setNotice("");}
  function xy(e:ReactPointerEvent<SVGSVGElement>,clamp=true):Point|null{
    const mat=svg.current?.getScreenCTM();
    if(!mat)return null;
    try{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(mat.inverse());
      if(!clamp&&(p.x<0||p.y<0||p.x>d.frame.width||p.y>d.frame.height))return null;
      return {x:Math.max(0,Math.min(d.frame.width,p.x)),y:Math.max(0,Math.min(d.frame.height,p.y))};
    }catch{return null}
  }
  function onPlace(e:ReactPointerEvent<SVGSVGElement>){
    if(e.button!==0||drag.current||mode==="compare")return;
    const p=xy(e,false);if(!p)return;
    point(editMode,active,p);
    const next=keys.slice(keys.indexOf(active)+1).find(k=>!d.points[k])??keys.find(k=>k!==active&&!d.points[k]);
    if(next)setActive(next);
  }
  function move(e:ReactPointerEvent<SVGSVGElement>){
    if(!drag.current||drag.current.pointerId!==e.pointerId)return;
    const p=xy(e);if(p)point(drag.current.mode,drag.current.key,p);
  }
  function end(e:ReactPointerEvent<SVGSVGElement>){
    if(drag.current?.pointerId!==e.pointerId)return;
    drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  async function chooseImage(e:ChangeEvent<HTMLInputElement>){
    const picked=e.target.files?.[0]; e.target.value="";
    if(!picked)return;
    if(!["image/jpeg","image/png","image/webp"].includes(picked.type)||picked.size>25*1024*1024){setNotice("Gunakan JPEG, PNG, atau WebP maksimal 25 MB.");return}
    const which=editMode;setUploading(true);setNotice("");
    try{
      const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(picked)});
      const frame=await new Promise<Frame>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve({width:img.naturalWidth,height:img.naturalHeight});img.onerror=reject;img.src=url});
      if(!frame.width||!frame.height)throw Error("empty");
      // No demo points or calibration carried over to a real image.
      patch(which,{frame,image:url,points:{},knownMm:null,inheritedScale:null,source:"upload",fOffset:null,tOffset:null,fTarget:baseTarget(true),tTarget:baseTarget(false)});
      setActive("fProx");setNotice("Gambar dimuat lokal. Tempatkan landmark dan periksa laterality sebelum mengukur.");
    }catch{setNotice("Gagal membaca gambar.")}finally{setUploading(false)}
  }
  function exportData(){
    const clean=(item:CaseData)=>{const {image,...rest}=item;return {...rest,imageSource:item.source}};
    const payload={version:"0.1.0",purpose:"education-only",coordinateSystem:"image pixels, x right y down",ap:clean(data.ap),long:clean(data.long),pairConfirmed:confirmed&&data.ap.side===data.long.side,results:{ap:results(data.ap,"ap"),long:results(data.long,"long")}};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="zakzav-coronal-plan.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function changeSide(side:Side){
    if(d.source==="demo"){patch(editMode,makeCase(editMode,side));setActive("fProx");return}
    patch(editMode,{side});
    setNotice("Sisi pasien diubah; posisi medial/lateral pada gambar harus dikonfirmasi secara terpisah.");
  }
  function flipOrientation(){
    if(!d.image){const mirrored:Landmarks={};for(const key of Object.keys(d.points) as Key[]){const p=d.points[key]!;mirrored[key]={x:d.frame.width-p.x,y:p.y}}patch(editMode,{medialLeft:!d.medialLeft,points:mirrored});}
    else{patch(editMode,{medialLeft:!d.medialLeft});setNotice("Periksa ulang landmark M/L setelah konvensi citra diubah.");}
  }
  const legend=[["reference","Axis & 90°",C.axis],["actual","Joint line",C.joint],["mechanical","Mechanical axis",C.mechanical],["cut","Resection model",C.cut]] as const;
  const pointColor=(k:Key)=>CAL_KEYS.includes(k)?C.cal:LONG_KEYS.includes(k)?C.mechanical:ANATOMY_KEYS.indexOf(k)>=4?C.joint:C.axis;
  const activePoint=d.points[active];
  const fcenter=d.points.fMed&&d.points.fLat?mid(d.points.fMed,d.points.fLat):null;
  const tcenter=d.points.tMed&&d.points.tLat?mid(d.points.tMed,d.points.tLat):null;
  const drawAxis=(a?:Point,b?:Point,c?:Point)=>{
    if(!a||!b)return null;const u=axis(a,b);if(!u)return null;
    const length=norm(sub(b,a));const endPoint=c?add(b,mul(u,Math.max(0,(c.x-b.x)*u.x+(c.y-b.y)*u.y))):b;
    return <Line a={add(a,mul(u,-length*.15))} b={endPoint} color={C.axis} dash/>;
  };
  return <main className="min-h-full bg-slate-100 text-slate-900">
    <header className="border-b border-slate-800 bg-slate-950 px-4 py-4 text-white sm:px-7">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
        <div><div className="text-xs font-bold tracking-[.18em] text-sky-400">ZAKZAV / TKA</div><h1 className="text-xl font-bold sm:text-2xl">Coronal Alignment Planner</h1></div>
        <div className="flex gap-2">{onClose&&<button type="button" onClick={onClose} className="rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold hover:bg-slate-800">Kembali</button>}<button type="button" onClick={exportData} className="rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold hover:bg-slate-800">Ekspor JSON</button></div>
      </div>
    </header>
    <div className="mx-auto max-w-[1600px] space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <nav aria-label="Mode" className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {(["ap","long","compare"] as ActiveMode[]).map(m=><button key={m} disabled={uploading} onClick={()=>changeMode(m)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${m===mode?"bg-slate-900 text-white":"text-slate-600 hover:bg-slate-100"}`}>{m==="ap"?"Knee AP":m==="long"?"Long-Leg":"Compare"}</button>)}
        </nav>
        <span className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">Prototipe edukasi · tidak tervalidasi klinis</span>
      </div>
      {seed&&<p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">Snapshot dari canvas TKA. Konfirmasi sisi, orientasi, landmark, dan kalibrasi; perubahan di sini tidak mengubah canvas utama. Citra asli tanpa rotasi/flip tampilan.</p>}
      {mode==="compare"?<Compare ap={data.ap} long={data.long} confirmed={confirmed} onConfirm={setConfirmed}/>:<>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[270px_minmax(0,1fr)_365px]">
          <aside className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div><h2 className="font-bold">Landmark</h2><p className="mt-1 text-xs text-slate-500">Pilih titik, klik pada gambar, atau geser handle. Panah keyboard: geser 1 px; Shift + panah: 10 px.</p></div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Sisi pasien"><select className={fieldClass} value={d.side} onChange={e=>changeSide(e.target.value as Side)}><option value="L">Kiri (L)</option><option value="R">Kanan (R)</option></select></Field>
              <Field label="Medial pada citra"><button onClick={flipOrientation} className={buttonClass+" w-full"}>{d.medialLeft?"Kiri":"Kanan"} ↔</button></Field>
            </div>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={chooseImage}/>
            <button disabled={uploading} onClick={()=>file.current?.click()} className="w-full rounded-lg bg-sky-700 px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50">{uploading?"Memuat…":"Unggah X-ray"}</button>
            <div className="grid grid-cols-2 gap-2"><button disabled={uploading} className={buttonClass} onClick={()=>{patch(editMode,makeCase(editMode,d.side));setActive("fProx");setNotice("Demo sintetis dimuat.")}}>Muat demo</button><button disabled={uploading} className={buttonClass} onClick={()=>{patch(editMode,{points:{},knownMm:null,inheritedScale:null});setActive("fProx")}}>Hapus titik</button></div>
            {notice&&<p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-900" role="status">{notice}</p>}
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600"><span>Titik terisi</span><span>{anatomyCount}/{keys.length}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-sky-600" style={{width:`${anatomyCount/keys.length*100}%`}}/></div>
            <div className="space-y-1">
              {keys.map(k=><button key={k} onClick={()=>setActive(k)} className={`flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left text-xs ${active===k?"border-sky-500 bg-sky-50 font-semibold":"border-transparent hover:bg-slate-50"}`}><span className="size-2.5 shrink-0 rounded-full" style={{background:pointColor(k)}}/><span className="flex-1">{KEY_LABEL[k]}</span><span className={d.points[k]?"text-emerald-700":"text-slate-400"}>{d.points[k]?"✓":"○"}</span></button>)}
            </div>
            {activePoint&&<div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2">
              <Field label="X (pixel)"><input className={fieldClass} type="number" min="0" max={d.frame.width} step=".1" value={Number(activePoint.x.toFixed(2))} onChange={e=>{const v=num(e.target.value);if(v!==null)point(editMode,active,{...activePoint,x:Math.max(0,Math.min(d.frame.width,v))})}}/></Field>
              <Field label="Y (pixel)"><input className={fieldClass} type="number" min="0" max={d.frame.height} step=".1" value={Number(activePoint.y.toFixed(2))} onChange={e=>{const v=num(e.target.value);if(v!==null)point(editMode,active,{...activePoint,y:Math.max(0,Math.min(d.frame.height,v))})}}/></Field>
            </div>}
            <div className="border-t border-slate-200 pt-3"><Field label="Jarak kalibrasi A–B (mm)" hint="Gunakan marker skala pada bidang anatomi; demo memakai skala sintetis."><input type="number" min=".1" step=".1" className={fieldClass} value={d.knownMm??""} placeholder="Belum dikalibrasi" onChange={e=>patch(editMode,{knownMm:num(e.target.value),inheritedScale:null})}/></Field>
            <p className="mt-2 text-xs font-semibold text-slate-600">{r.mm===null?"Kalibrasi belum tersedia":`Skala: ${r.mm.toFixed(5)} mm/px${d.inheritedScale!==null?" (canvas utama, verifikasi)":""}`}</p></div>
          </aside>
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-sm">
            <div className="flex flex-wrap gap-2 border-b border-slate-800 px-4 py-3 text-xs text-slate-200">
              {legend.map(([k,label,color])=><label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={show[k]} disabled={k==="mechanical"&&editMode==="ap"} onChange={e=>setShow(p=>({...p,[k]:e.target.checked}))}/><span className="size-2 rounded-sm" style={{background:color}}/>{label}</label>)}
            </div>
            <div className="flex items-center justify-center p-2 sm:p-4">
              <svg ref={svg} viewBox={`0 0 ${d.frame.width} ${d.frame.height}`} className="block max-h-[74vh] w-full touch-none select-none" style={{cursor:"crosshair"}} onPointerDown={onPlace} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={()=>{drag.current=null}} aria-label="Canvas X-ray dan landmark">
                <rect width={d.frame.width} height={d.frame.height} rx="2" fill="#101826"/>
                {d.image?<image href={d.image} x="0" y="0" width={d.frame.width} height={d.frame.height}/>:<AnatomySchematic frame={d.frame} mode={editMode} medialLeft={d.medialLeft}/>}
                {show.reference&&<>{drawAxis(d.points.fProx,d.points.fDist,fcenter)}{drawAxis(d.points.tDist,d.points.tProx,tcenter)}</>}
                {show.mechanical&&editMode==="long"&&<>
                  {d.points.hip&&d.points.knee&&<Line a={d.points.hip} b={d.points.knee} color={C.mechanical} weight={2.5}/>}
                  {d.points.knee&&d.points.ankle&&<Line a={d.points.knee} b={d.points.ankle} color={C.mechanical} weight={2.5}/>}
                </>}
                <BoneOverlay measurement={r.f} plan={r.fp} bone="femur" show={show} frame={d.frame}/>
                <BoneOverlay measurement={r.t} plan={r.tp} bone="tibia" show={show} frame={d.frame}/>
                {d.points.calA&&d.points.calB&&<Line a={d.points.calA} b={d.points.calB} color={C.cal} dash/>}
                {keys.map(k=>{const p=d.points[k];if(!p)return null;
                  const size=Math.max(d.frame.width*.012,d.frame.height*.004);return <g key={k} tabIndex={0} role="button" aria-label={KEY_LABEL[k]} style={{cursor:"grab"}} onPointerDown={e=>{
                    e.stopPropagation(); if(e.button!==0)return;setActive(k);drag.current={key:k,pointerId:e.pointerId,mode:editMode};svg.current?.setPointerCapture(e.pointerId);
                  }} onKeyDown={e=>{
                    const delta:Record<string,Point>={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}};
                    if(!delta[e.key])return;e.preventDefault();const q=add(p,mul(delta[e.key],e.shiftKey?10:1));point(editMode,k,{x:Math.max(0,Math.min(d.frame.width,q.x)),y:Math.max(0,Math.min(d.frame.height,q.y))});
                  }}>
                    <circle cx={p.x} cy={p.y} r={size*2.2} fill="transparent"/>
                    <circle cx={p.x} cy={p.y} r={size} fill="#0f172a" stroke={k===active?"#fff":pointColor(k)} strokeWidth={k===active?3:2} vectorEffect="non-scaling-stroke"/>
                    <circle cx={p.x} cy={p.y} r={size*.45} fill={pointColor(k)}/>
                  </g>})}
                <text x={d.frame.width*.06} y={d.frame.height*.06} fill="#fff" fontSize={d.frame.width*.045} fontWeight="bold" paintOrder="stroke" stroke="#0f172a" strokeWidth="3">{d.side}</text>
                <text x={d.frame.width*.07} y={d.frame.height*.96} fill="#e2e8f0" fontSize={d.frame.width*.028} paintOrder="stroke" stroke="#0f172a" strokeWidth="2">{d.medialLeft?"MEDIAL":"LATERAL"}</text>
                <text x={d.frame.width*.93} y={d.frame.height*.96} fill="#e2e8f0" fontSize={d.frame.width*.028} textAnchor="end" paintOrder="stroke" stroke="#0f172a" strokeWidth="2">{d.medialLeft?"LATERAL":"MEDIAL"}</text>
              </svg>
            </div>
            <div className="border-t border-slate-800 px-4 py-3 text-xs text-slate-300"><span className="font-semibold text-sky-300">{d.source==="canvas"?"Citra canvas utama":d.image?"Citra lokal":d.source==="empty"?"Skema kosong (bukan radiograf)":"Demo sintetis (bukan radiograf)"}</span> · Titik aktif: {KEY_LABEL[active]}</div>
          </section>
          <aside className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <section className="space-y-3"><h2 className="font-bold">Pengukuran dari landmark</h2>
              <div className="grid grid-cols-2 gap-2">
                <Metric label="aLDFA" value={fmt(r.f?.anatomicalAngle)} detail="Sudut lateral femur"/>
                <Metric label="aMPTA" value={fmt(r.t?.anatomicalAngle)} detail="Sudut medial tibia"/>
                <Metric label="Femur: joint line vs 90°" value={signed(r.f?.inclination)}/>
                <Metric label="Tibia: joint line vs 90°" value={signed(r.t?.inclination)}/>
                <Metric label={editMode==="ap"?"mLDFA (estimasi)":"mLDFA"} value={fmt(r.amF)}/>
                <Metric label={editMode==="ap"?"mMPTA (estimasi)":"mMPTA"} value={fmt(r.amT)}/>
                <Metric label={editMode==="ap"?"VCA aktual":"VCA (besar sudut)"} value={editMode==="ap"?"Tidak tersedia":fmt(r.f?.vcaMagnitude)} detail={editMode==="ap"?"Hip center tidak terlihat":"Sudut antara kedua sumbu"}/>
                <Metric label="HKA (sudut internal)" value={fmt(r.hka?.included)} detail={r.hka?Math.abs(r.hka.varus)<.05?"Netral model":`${Math.abs(r.hka.varus).toFixed(1)}° ${r.hka.varus>0?"varus":"valgus"}`:"Perlu hip–knee–ankle"}/>
              </div>
              {(!r.f||!r.t)&&<p className="text-xs text-amber-800">Lengkapi sumbu proksimal/distal dan titik M/L. Periksa orientasi landmark bila hasil kosong.</p>}
            </section>
            {editMode==="ap"&&<section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <h3 className="text-sm font-bold text-amber-900">Asumsi AP (opsional)</h3>
              <p className="text-xs text-amber-800">Offset bertanda = sudut mekanis − sudut anatomis. Tidak dihitung dari short AP.</p>
              <div className="grid grid-cols-2 gap-2"><Field label="Offset femur / VCA (°)"><input className={fieldClass} type="number" step=".1" min="-20" max="20" value={d.fOffset??""} placeholder="Tidak diketahui" onChange={e=>patch(editMode,{fOffset:num(e.target.value)})}/></Field><Field label="Offset tibia (°)"><input className={fieldClass} type="number" step=".1" min="-20" max="20" value={d.tOffset??""} placeholder="Tidak diketahui" onChange={e=>patch(editMode,{tOffset:num(e.target.value)})}/></Field></div>
            </section>}
            <TargetPanel bone="femur" target={d.fTarget} onChange={fTarget=>patch(editMode,{fTarget})} measurement={r.f} plan={r.fp} mode={editMode} offset={d.fOffset}/>
            <TargetPanel bone="tibia" target={d.tTarget} onChange={tTarget=>patch(editMode,{tTarget})} measurement={r.t} plan={r.tp} mode={editMode} offset={d.tOffset}/>
          </aside>
        </div>
        <p className="rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600">Model 2D bidang koronal saja. Tidak menghitung kartilago, posterior slope, defek 3D, kerf gergaji, ligament balance, atau efek implant. Hasil bergantung pada landmark, proyeksi, kalibrasi, serta panjang referensi shaft. Bukan panduan tindakan intraoperatif.</p>
      </>}
    </div>
  </main>;
}

'use client';
import {useEffect,useRef,useState} from 'react';
import { Settings2, X } from 'lucide-react';
import type {PointerEvent as ReactPointerEvent, ReactNode} from 'react';
import {makeHipCup,sizes,lips,headSize,paths,loadModel,fitImage,renderCup} from '@/lib/cupProjection';
import type {CupConfig,Model,CupSize,Lip,HipSide,HipCups} from '@/lib/cupProjection';
import { leftCupPreset } from "@/lib/leftCupPreset";
import './cup-planner.css';
export type {CupConfig} from '@/lib/cupProjection';
const BASE='/models/zakzav-cup';
export type CupLayerProps={config:CupConfig;onChange:(next:CupConfig)=>void;viewport:{width:number;height:number};imageRect:{x:number;y:number;ratio:number};pixelsPerMm:number;modelBase?:string;selected?:boolean;onSelect?:()=>void;onStatus?:(s:string)=>void;};
/** Mount inside the SAME positioned container as your X-ray. Coordinates are source image pixels. */
export function CupLayer({config,onChange,viewport,imageRect,pixelsPerMm,modelBase=BASE,selected=true,onSelect,onStatus}:CupLayerProps){
 const ref=useRef<HTMLCanvasElement>(null),drag=useRef<{id:number;x:number;y:number;px:number;py:number}|null>(null);
 const [loaded,setLoaded]=useState<{key:string;models:[Model,Model]}|null>(null),[error,setError]=useState('');
 const [shell,liner]=paths(config,modelBase),key=shell+'|'+liner;
 const statusRef=useRef(onStatus);statusRef.current=onStatus;
 useEffect(()=>{let alive=true;setError('');statusRef.current?.('Memuat model…');Promise.all([loadModel(shell),loadModel(liner)]).then(models=>{if(alive){setLoaded({key,models});statusRef.current?.('Model siap');}}).catch(e=>{if(alive){setError(String(e));statusRef.current?.('Model gagal dimuat');}});return()=>{alive=false};},[shell,liner,key]);
 const center={x:imageRect.x+config.position.x*imageRect.ratio,y:imageRect.y+config.position.y*imageRect.ratio},ppm=pixelsPerMm*imageRect.ratio;
 const {width,height}=viewport;
 useEffect(()=>{const canvas=ref.current;if(!canvas)return;const id=requestAnimationFrame(()=>{if(loaded?.key===key)renderCup(canvas,loaded.models,config,center,ppm,width,height);else canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);});return()=>cancelAnimationFrame(id);},[loaded,key,config,center.x,center.y,ppm,width,height]);
 const radius=Math.max(20,(config.size/2+config.explodedMm+8)*ppm);
 function down(e:ReactPointerEvent<HTMLDivElement>){if(e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();e.stopPropagation();onSelect?.();e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,px:config.position.x,py:config.position.y};}
 function move(e:ReactPointerEvent<HTMLDivElement>){const d=drag.current;if(!d||d.id!==e.pointerId)return;onChange({...config,position:{x:d.px+(e.clientX-d.x)/imageRect.ratio,y:d.py+(e.clientY-d.y)/imageRect.ratio}});}
 return <><canvas ref={ref} data-cup-canvas className="zc-mesh" aria-hidden="true"/>{error?<div className="zc-error" role="alert">{error}</div>:<div role="button" tabIndex={0} aria-label={`Pindahkan cup ${config.side}; gunakan tombol panah`} className={'zc-hit'+(selected?' selected':'')} style={{left:center.x-radius,top:center.y-radius,width:radius*2,height:radius*2}} onPointerDown={down} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null} onKeyDown={e=>{const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(delta[e.key]){e.preventDefault();const [x,y]=delta[e.key];onChange({...config,position:{x:config.position.x+x,y:config.position.y+y}});}}}>{selected&&<><span className="zc-cross"/><span className="zc-tag">{config.side==='right'?'R':'L'} · Ø {config.size} · {config.showLiner?config.liner+'°':'No liner'}</span></>}</div>}</>;
}
function makeDemoCup(side: HipSide, width?: number, height?: number): CupConfig {
  const cup = makeHipCup(side, width, height);
  return side === "left"
    ? { ...leftCupPreset, id: cup.id, position: cup.position }
    : cup;
}

function Choices<T extends string|number>({values,value,onChange,label,format}:{values:readonly T[];value:T;onChange:(v:T)=>void;label:string;format?:(v:T)=>ReactNode}){return <div className="zc-field"><label>{label}</label><div className="zc-choices">{values.map(v=><button key={v} type="button" aria-pressed={v===value} className={v===value?'active':''} onClick={()=>onChange(v)}>{format?format(v):v}</button>)}</div></div>}
function Range({label,value,min,max,unit,onChange}:{label:string;value:number;min:number;max:number;unit:string;onChange:(v:number)=>void}){return <label className="zc-range"><span>{label}<strong>{value}{unit}</strong></span><input type="range" min={min} max={max} step={1} value={value} onChange={e=>onChange(+e.target.value)}/></label>}
export function CupInspector({config,onChange,lockSide=false,shellOnly=false}:{config:CupConfig;onChange:(c:CupConfig)=>void;lockSide?:boolean;shellOnly?:boolean}){const patch=(p:Partial<CupConfig>)=>onChange({...config,...p});return <div className="zc-inspector">
 <div className="zc-section"><h3>01 <span>Implant</span></h3><Choices label="Tampilan overlay" values={['2D','Hybrid','3D'] as const} value={config.mode} onChange={mode=>patch({mode})}/><Choices label="Diameter (mm)" values={sizes} value={config.size} onChange={(size:CupSize)=>patch({size})}/><Choices label="Coating" values={['ha','porous'] as const} value={config.coating} format={v=>v==='ha'?'Ti + HA':'Porous Ti'} onChange={coating=>patch({coating})}/>{config.size === 62
   ? <p className="zc-model-note">Ø62 mm menggunakan model Ø60 mm yang diperbesar untuk simulasi.</p>
   : <div className="zc-spec"><span>Depth <b>{config.size/2+1.5} mm</b></span><span>Head nominal <b>{headSize(config.size)} mm</b></span></div>}</div>
 {!shellOnly && <div className="zc-section"><h3>02 <span>Liner</span></h3><Choices label="Elevated rim" values={lips} value={config.liner} format={v=>v===0?'Neutral':v+'°'} onChange={(liner:Lip)=>patch({liner})}/><label className="zc-check"><input type="checkbox" checked={config.showLiner} onChange={e=>patch({showLiner:e.target.checked})}/> Tampilkan liner</label><Range label="Exploded view" min={0} max={35} unit=" mm" value={config.explodedMm} onChange={explodedMm=>patch({explodedMm})}/></div>}
 <div className="zc-section"><h3>03 <span>Projection</span></h3>{!lockSide&&<Choices label="Sisi (konvensi visual)" values={['right','left'] as const} value={config.side} format={v=>v==='right'?'Right':'Left'} onChange={side=>patch({side})}/>}<Range label="Inklinasi" min={0} max={90} unit="°" value={config.inclination} onChange={inclination=>patch({inclination})}/><Range label="Anteversi" min={-45} max={60} unit="°" value={config.anteversion} onChange={anteversion=>patch({anteversion})}/>{!shellOnly && <Range label="Rotasi lip" min={0} max={360} unit="°" value={config.lipRotation} onChange={lipRotation=>patch({lipRotation})}/>}<Range label="Opacity" min={10} max={100} unit="%" value={Math.round(config.opacity*100)} onChange={v=>patch({opacity:v/100})}/></div>
 </div>}
export default function CupPlanner(){
 const [cups,setCups]=useState<HipCups>(()=>({right:makeDemoCup('right'),left:makeDemoCup('left')}));
 const [active,setActive]=useState<HipSide>('left'),[display,setDisplay]=useState<HipSide|'both'>('both'),[selected,setSelected]=useState(true),[placing,setPlacing]=useState(false),[sideConfirmed,setSideConfirmed]=useState(false);
 const [src,setSrc]=useState(BASE+'/demo.svg'),[demo,setDemo]=useState(true),[imageSize,setImageSize]=useState({w:800,h:600}),[ppm,setPpm]=useState('3.2'),[calibrated,setCalibrated]=useState(false),[view,setView]=useState({width:800,height:600}),[notice,setNotice]=useState('');
 const stage=useRef<HTMLDivElement>(null),image=useRef<HTMLImageElement>(null),file=useRef<HTMLInputElement>(null),objectUrl=useRef<string|null>(null);
 const rect=fitImage(view.width,view.height,imageSize.w,imageSize.h),numericPpm=Math.max(.01,Math.min(100,Number(ppm)||3.2));
 const [settingsSide, setSettingsSide] = useState<HipSide | null>(null);
 const settingsDialog = useRef<HTMLDialogElement>(null);
 const settingsConfig = settingsSide ? cups[settingsSide] : null;
 useEffect(() => {
   const dialog = settingsDialog.current;
   if (settingsSide && dialog && !dialog.open) dialog.showModal();
 }, [settingsSide]);
 const config=cups[active]; const sides:HipSide[]=display==='both'?['right','left']:[display];
 useEffect(()=>{const el=stage.current;if(!el)return;const observer=new ResizeObserver(()=>setView({width:el.clientWidth,height:el.clientHeight}));observer.observe(el);return()=>observer.disconnect();},[]);
 useEffect(()=>()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current)},[]);
 function update(side:HipSide,c:CupConfig|null){setCups(prev=>({...prev,[side]:c?{...c,side,id:`cup-${side}`}:null}));}
 function activate(side:HipSide){setActive(side);setSelected(true);setPlacing(false);if(display!=='both')setDisplay(side);}
 function openSettings(side: HipSide) {
   activate(side);
   setSettingsSide(side);
 }
 function chooseDisplay(v:HipSide|'both'){setDisplay(v);setPlacing(false);if(v!=='both'){setActive(v);setSelected(true);}}
 function add(){update(active,makeDemoCup(active,imageSize.w,imageSize.h));setSelected(true);}
 function copyToOther(){if(!config)return;const other=active==='right'?'left':'right';setCups(prev=>({...prev,[other]:{...config,id:`cup-${other}`,side:other,position:prev[other]?.position??makeHipCup(other,imageSize.w,imageSize.h).position}}));setDisplay('both');}
 function saveFile(name:string,blob:Blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function saveJSON(){saveFile('zakzav-bilateral.json',new Blob([JSON.stringify({cups,active,display,pixelsPerMm:numericPpm,calibrationConfirmed:calibrated,imageSize,sideConfirmed:demo?false:sideConfirmed,viewConvention:'AP: patient right on screen left'},null,2)],{type:'application/json'}));}
 function exportPNG(){const srcImage=image.current;if(!srcImage?.complete||!srcImage.naturalWidth||!view.width)return;const c=document.createElement('canvas');c.width=view.width;c.height=view.height;const ctx=c.getContext('2d');if(!ctx)return;ctx.fillStyle='#080f16';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(srcImage,rect.x,rect.y,rect.width,rect.height);stage.current?.querySelectorAll<HTMLCanvasElement>('[data-cup-canvas]').forEach(layer=>ctx.drawImage(layer,0,0,c.width,c.height));ctx.fillStyle='#fff';ctx.font='12px sans-serif';ctx.fillText('ZAKZAV · VISUAL SIMULATION · NOT CLINICALLY VALIDATED',10,20);ctx.font='bold 20px sans-serif';if(demo||sideConfirmed){ctx.fillText('R',rect.x+16,rect.y+48);ctx.fillText('L',rect.x+rect.width-28,rect.y+48);}else ctx.fillText('R/L UNCONFIRMED',rect.x+16,rect.y+48);c.toBlob(b=>{if(b)saveFile('zakzav-bilateral.png',b)},'image/png');}
 return <div className="zc-root"><header className="zc-header"><div><b>zakzav<span>.</span></b><small> / Bilateral hip workspace</small></div><div className="zc-toolbar"><button onClick={()=>file.current?.click()}>Upload X-ray AP</button><button className="primary" onClick={add}>{config?'Reset active':'+ Add cup'}</button><button onClick={saveJSON}>JSON</button><button onClick={exportPNG}>PNG</button></div><input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=URL.createObjectURL(f);setSrc(objectUrl.current);setDemo(false);setCalibrated(false);setSideConfirmed(false);setNotice('Periksa marker R/L asli sebelum menggunakan orientasi.');e.target.value='';}}/></header>
 <div className="zc-workspace"><main className="zc-main"><div className="zc-stagebar"><span>{demo?'DEMO PELVIS':'X-RAY AP'} · {calibrated?'Skala dikonfirmasi':'Belum terkalibrasi'}</span><div className="zc-toolbar">{(['right','both','left'] as const).map(v=><button key={v} className={display===v?'active':''} aria-pressed={display===v} onClick={()=>chooseDisplay(v)}>{v==='both'?'Both hips':v==='right'?'R hip':'L hip'}</button>)}</div></div>
 <div ref={stage} className={'zc-stage'+(placing?' zc-placing':'')} onPointerDown={e=>{if(placing){const b=e.currentTarget.getBoundingClientRect();const x=(e.clientX-b.left-rect.x)/rect.ratio,y=(e.clientY-b.top-rect.y)/rect.ratio;if(x>=0&&y>=0&&x<=imageSize.w&&y<=imageSize.h){update(active,{...(config??makeDemoCup(active,imageSize.w,imageSize.h)),position:{x,y}});setPlacing(false);setSelected(true);}return;}setSelected(false);}}>
 <img ref={image} src={src} alt={demo?'Ilustrasi pelvis demo':'X-ray AP unggahan lokal'} draggable={false} onLoad={e=>{const {naturalWidth:w,naturalHeight:h}=e.currentTarget;setImageSize({w,h});setCups(prev=>({right:prev.right?{...prev.right,position:makeHipCup('right',w,h).position}:null,left:prev.left?{...prev.left,position:makeHipCup('left',w,h).position}:null}));}} onError={()=>setNotice('Gambar gagal dibuka.')} style={{left:rect.x,top:rect.y,width:rect.width,height:rect.height}}/>
 {sides.map(side=>cups[side]&&<CupLayer key={side} config={cups[side]!} onChange={c=>update(side,c)} viewport={view} imageRect={rect} pixelsPerMm={numericPpm} selected={selected&&active===side} onSelect={()=>activate(side)}/>)}
 <span className="zc-side-marker" style={{left:rect.x+12,top:rect.y+12}}>{demo||sideConfirmed?'R':'R?'} <small>Patient right</small></span><span className="zc-side-marker" style={{right:rect.x+12,top:rect.y+12}}>{demo||sideConfirmed?'L':'L?'} <small>Patient left</small></span>
 <div className="zc-stagefoot">{placing?'Klik pusat cup '+active+' pada gambar':notice||(demo?'Demo pelvis · drag cup untuk menggeser':'Posisi awal hanya perkiraan · tempatkan secara manual')}</div></div>
 <div className="zc-calibration"><label>Skala sumber (px/mm) <input type="number" min="0.01" max="100" step="0.01" value={ppm} onChange={e=>{setPpm(e.target.value);setCalibrated(false);}}/></label><button onClick={()=>setCalibrated(!calibrated)} disabled={demo||!Number.isFinite(+ppm)||+ppm<=0||+ppm>100}>{calibrated?'Batalkan konfirmasi':'Konfirmasi skala eksternal'}</button><label className="zc-check"><input type="checkbox" disabled={demo} checked={sideConfirmed} onChange={e=>setSideConfirmed(e.target.checked)}/> Marker asli sesuai AP (R di kiri layar)</label><small>Konvensi AP: R pasien di kiri layar. Cocokkan dengan marker asli; gambar tidak dibalik otomatis.</small></div></main>
 <aside className="zc-panel" aria-labelledby="zc-cup-list-title">
   <div className="zc-panelhead">
     <h2 id="zc-cup-list-title">Daftar Cup</h2>
   </div>
   <ul className="zc-cup-list">
     {(['right', 'left'] as const).map(side => {
       const cup = cups[side];
       const name = side === 'left' ? 'Cup kiri' : 'Cup kanan';
       return (
         <li key={side} className="zc-cup-row" data-active={active === side}>
           <button type="button" className="zc-cup-select" aria-pressed={active === side} onClick={() => activate(side)}>
             <strong>{name}</strong>
             {cup ? (
               <>
                 <small>Ø{cup.size} mm · {cup.coating === 'ha' ? 'HA' : 'Porous Ti'} · {cup.showLiner ? `Liner ${cup.liner}°` : 'Liner disembunyikan'}</small>
                 <small>Inklinasi {cup.inclination}° · Anteversi {cup.anteversion}° · Lip {cup.lipRotation}°</small>
               </>
             ) : <small>Belum ada Cup</small>}
           </button>
           {cup ? (
             <button type="button" className="zc-cup-settings" aria-label={`Pengaturan ${name}`} title={`Pengaturan ${name}`} onClick={() => openSettings(side)}>
               <Settings2 size={17} aria-hidden="true" />
               <span>Atur</span>
             </button>
           ) : (
             <button type="button" aria-label={`Tambah ${name}`} onClick={() => {
               update(side, makeDemoCup(side, imageSize.w, imageSize.h));
               openSettings(side);
             }}>Tambah</button>
           )}
         </li>
       );
     })}
   </ul>
   {config && <div className="zc-hip-actions">
     <button type="button" className={placing ? 'active' : ''} onClick={() => setPlacing(!placing)}>
       {placing ? 'Batal menempatkan' : 'Tempatkan cup'}
     </button>
     <button type="button" onClick={copyToOther}>Salin ke sisi lain</button>
     <button type="button" onClick={() => update(active, null)}>Hapus cup aktif</button>
   </div>}
 </aside>
 </div>
 <dialog ref={settingsDialog} className="zc-settings-dialog" aria-labelledby="zc-settings-title" onClose={() => setSettingsSide(null)}>
   {settingsSide && settingsConfig && <>
     <header className="zc-settings-header">
       <h2 id="zc-settings-title">Pengaturan Cup {settingsSide === 'left' ? 'kiri' : 'kanan'}</h2>
       <button type="button" aria-label="Tutup pengaturan" onClick={() => settingsDialog.current?.close()}>
         <X size={18} aria-hidden="true" />
       </button>
     </header>
     <div className="zc-settings-body">
       <CupInspector config={settingsConfig} onChange={next => update(settingsSide, next)} lockSide />
       <p className="zc-warning">Rotasi lip 0° mengarah ke medial lokal. Fase sisi kiri dicerminkan. Sudut bersifat simulatif.</p>
     </div>
     <footer className="zc-settings-footer">
       <button type="button" className="primary" onClick={() => settingsDialog.current?.close()}>Selesai</button>
     </footer>
   </>}
 </dialog>
 </div>;
}

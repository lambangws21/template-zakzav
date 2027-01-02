import type { Key, Landmarks, Mode, Point } from "./geometry";
export type Frame={width:number;height:number};
export const KEY_LABEL:Record<Key,string>={
 fMidM:"Femur — korteks medial, shaft tengah",fMidL:"Femur — korteks lateral, shaft tengah",
 tMidM:"Tibia — korteks medial, shaft tengah",tMidL:"Tibia — korteks lateral, shaft tengah",
 fMid:"Femur — center shaft tengah",tMid:"Tibia — center shaft tengah",
 fProxM:"Femur — korteks medial, shaft proksimal",fProxL:"Femur — korteks lateral, shaft proksimal",
 fDistM:"Femur — korteks medial, shaft distal",fDistL:"Femur — korteks lateral, shaft distal",
 tProxM:"Tibia — korteks medial, shaft proksimal",tProxL:"Tibia — korteks lateral, shaft proksimal",
 tDistM:"Tibia — korteks medial, shaft distal",tDistL:"Tibia — korteks lateral, shaft distal",
 fProx:"Femur — pusat shaft proksimal",fDist:"Femur — pusat shaft distal",
 tProx:"Tibia — pusat shaft proksimal",tDist:"Tibia — pusat shaft distal",
 fMed:"Femur — titik distal kondilus medial",fLat:"Femur — titik distal kondilus lateral",
 tMed:"Tibia — plateau medial",tLat:"Tibia — plateau lateral",
 hip:"Pusat femoral head",knee:"Pusat lutut (referensi bersama)",ankle:"Pusat ankle",
 calA:"Kalibrasi — titik A",calB:"Kalibrasi — titik B"
};
export const ANATOMY_KEYS:Key[]=["fProx","fDist","tProx","tDist","fMed","fLat","tMed","tLat"];
/** Four cortex points and two joint points per bone, in guided order. */
export const CORTEX_KEYS:Key[]=["fProxM","fProxL","fDistM","fDistL","fMed","fLat","tProxM","tProxL","tDistM","tDistL","tMed","tLat"];
export const CORTEX3_KEYS:Key[]=["fProxM","fProxL","fMidM","fMidL","fDistM","fDistL","fMed","fLat","tProxM","tProxL","tMidM","tMidL","tDistM","tDistL","tMed","tLat"];
export const KEY_HINT:Partial<Record<Key,string>>={
 fMidM:"Klik tepi korteks medial di level antara shaft proksimal dan distal.",
 fMidL:"Klik korteks lateral setinggi titik medial tengah.",
 tMidM:"Klik tepi korteks medial di level tengah shaft tibia.",
 tMidL:"Klik korteks lateral tibia setinggi titik medial tengah, bukan fibula.",
 fMid:"Center otomatis dari korteks medial dan lateral.",
 tMid:"Center otomatis dari korteks medial dan lateral.",
 fProxM:"Klik tepi luar korteks medial pada shaft femur proksimal.",
 fProxL:"Klik korteks lateral setinggi titik medial.",
 fDistM:"Klik korteks medial shaft distal, di atas pelebaran metafisis.",
 fDistL:"Klik korteks lateral setinggi titik medial.",
 fMed:"Klik titik paling distal kondilus medial, bukan osteofit.",
 fLat:"Klik titik paling distal kondilus lateral, bukan osteofit.",
 tProxM:"Klik korteks medial shaft tibia, di bawah pelebaran metafisis.",
 tProxL:"Klik korteks lateral tibia setinggi titik medial, bukan fibula.",
 tDistM:"Klik korteks medial tibia sejauh mungkin ke distal pada foto.",
 tDistL:"Klik korteks lateral tibia setinggi titik medial, bukan fibula.",
 tMed:"Klik permukaan subkondral plateau medial, bukan osteofit.",
 tLat:"Klik permukaan subkondral plateau lateral, bukan tibial spine.",
 fProx:"Klik tengah shaft femur proksimal.",fDist:"Klik tengah shaft femur distal.",
 tProx:"Klik tengah shaft tibia proksimal.",tDist:"Klik tengah shaft tibia distal.",
 hip:"Klik pusat caput femur.",knee:"Klik pusat lutut.",ankle:"Klik pusat ankle.",
 calA:"Klik ujung pertama benda kalibrasi.",calB:"Klik ujung kedua benda kalibrasi."
};
export const LONG_KEYS:Key[]=["hip","knee","ankle"];
export const CAL_KEYS:Key[]=["calA","calB"];
export function demo(mode:Mode,medialLeft=true):{frame:Frame;points:Landmarks;knownMm:number}{
 const long=mode==="long";
 const frame={width:420,height:long?940:540};
 const cy=long?485:270;
 const x=210,w=116;
 const fTilt=6.1*Math.PI/180,tTilt=6.8*Math.PI/180;
 const points:Landmarks={
  fProx:{x,y:cy-185},fDist:{x,y:cy-65},
  tProx:{x,y:cy+70},tDist:{x,y:cy+205},
  fMed:{x:x-w/2,y:cy+w/2*Math.tan(fTilt)},
  fLat:{x:x+w/2,y:cy-w/2*Math.tan(fTilt)},
  tMed:{x:x-w/2,y:cy+30+w/2*Math.tan(tTilt)},
  tLat:{x:x+w/2,y:cy+30-w/2*Math.tan(tTilt)},
  calA:{x:35,y:cy+120},calB:{x:35,y:cy+200}
 };
 if(long){
  points.hip={x:x-(cy+15-65)*Math.tan(7*Math.PI/180),y:65};
  points.knee={x,y:cy+15};
  // Reference center differs slightly from native tibial shaft (example only).
  points.ankle={x:x-18,y:880};
 }
 if(!medialLeft)for(const k of Object.keys(points) as Key[]){
  const p=points[k] as Point; points[k]={x:frame.width-p.x,y:p.y};
 }
 return {frame,points,knownMm:50};
}

/** Registered to the local 1024×1536 anatomical illustration, never to a patient image. */
const GUIDE_CORTEX = {
  L: {
    fProxM:[538,500],fProxL:[583,500],fMidM:[530,575],fMidL:[580,575],fDistM:[519,650],fDistL:[579,650],
    tProxM:[521,930],tProxL:[572,930],tMidM:[522,1025],tMidL:[566,1025],tDistM:[523,1120],tDistL:[562,1120],
    fMed:[494,800],fLat:[591,800],tMed:[501,817],tLat:[592,815],
    hip:[512,227],knee:[548,802],ankle:[536,1450],
  },
  R: {
    fProxM:[518,500],fProxL:[467,500],fMidM:[528,575],fMidL:[474,575],fDistM:[542,650],fDistL:[478,650],
    tProxM:[542,930],tProxL:[499,930],tMidM:[545,1025],tMidL:[505,1025],tDistM:[550,1120],tDistL:[509,1120],
    fMed:[553,777],fLat:[479,777],tMed:[553,793],tLat:[480,793],
    hip:[522,209],knee:[518,784],ankle:[540,1403],
  },
} as const;

export function coronalGuidePoint(key:Key,side:"L"|"R",medialLeft:boolean):Point|undefined {
  const points = GUIDE_CORTEX[side];
  let coordinate = points[key as keyof typeof points] as readonly [number,number] | undefined;
  if (!coordinate && /^(f|t)(Prox|Mid|Dist)$/.test(key)) {
    const med=points[(key+"M") as keyof typeof points],lat=points[(key+"L") as keyof typeof points];
    if(med&&lat) coordinate=[(med[0]+lat[0])/2,(med[1]+lat[1])/2];
  }
  if(!coordinate)return undefined;
  return {x:medialLeft===(side==="L")?coordinate[0]:1024-coordinate[0],y:coordinate[1]};
}

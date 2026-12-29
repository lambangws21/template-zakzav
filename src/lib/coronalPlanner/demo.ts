import type { Key, Landmarks, Mode, Point } from "./geometry";
export type Frame={width:number;height:number};
export const KEY_LABEL:Record<Key,string>={
 fProx:"Femur — pusat shaft proksimal",fDist:"Femur — pusat shaft distal",
 tProx:"Tibia — pusat shaft proksimal",tDist:"Tibia — pusat shaft distal",
 fMed:"Femur — titik distal kondilus medial",fLat:"Femur — titik distal kondilus lateral",
 tMed:"Tibia — plateau medial",tLat:"Tibia — plateau lateral",
 hip:"Pusat femoral head",knee:"Pusat lutut (referensi bersama)",ankle:"Pusat ankle",
 calA:"Kalibrasi — titik A",calB:"Kalibrasi — titik B"
};
export const ANATOMY_KEYS:Key[]=["fProx","fDist","tProx","tDist","fMed","fLat","tMed","tLat"];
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

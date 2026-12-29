import type { Key, Landmarks, Mode, Point, Side } from "./geometry";
import type { Frame } from "./demo";

export type RawHka = {
  mode?: string;
  side?: string;
  femoralProximal?: Point;
  femoralDistal?: Point;
  tibialProximal?: Point;
  tibialDistal?: Point;
  femCondyleMedial?: Point;
  femCondyleLateral?: Point;
  tibPlateauMedial?: Point;
  tibPlateauLateral?: Point;
  hip?: Point;
  knee?: Point;
  ankle?: Point;
  axisReference?: string;
  anatomicalAxes?: { femoral?: {start?:Point;end?:Point}; tibial?: {start?:Point;end?:Point} };
};
export type CanvasSeed = {
  mode: Mode;
  side: Side;
  src: string | null;
  width: number;
  height: number;
  rawLandmarks?: RawHka | null;
  mmPerPixel?: number | null;
  cropped?: boolean;
};
export function fromCanvas(seed: CanvasSeed): {frame:Frame;points:Landmarks;medialLeft:boolean;inheritedScale:number|null}|null {
  if (!seed.src || !Number.isFinite(seed.width) || !Number.isFinite(seed.height) || seed.width <= 0 || seed.height <= 0) return null;
  const frame = {width:seed.width,height:seed.height};
  const points:Landmarks = {};
  const raw=seed.rawLandmarks;
  const side=raw?.side?.toLowerCase();
  const validSide=side===(seed.side==="L"?"left":"right") || side===seed.side.toLowerCase();
  const expected=seed.mode==="ap"?"knee-ap":"jla";
  const valid=(p:Point|undefined):p is Point=>!!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=frame.width && p.y>=0 && p.y<=frame.height;
  const put=(key:Key,p:Point|undefined)=>{if(valid(p))points[key]={x:p.x,y:p.y};};
  // Cropping changes canvas coordinates; never silently shift inherited points.
  if (!seed.cropped && raw && raw.mode===expected && validSide) {
    put("fMed",raw.femCondyleMedial);put("fLat",raw.femCondyleLateral);
    put("tMed",raw.tibPlateauMedial);put("tLat",raw.tibPlateauLateral);
    put("fProx",raw.femoralProximal);put("fDist",raw.femoralDistal);
    put("tProx",raw.tibialProximal);put("tDist",raw.tibialDistal);
    // AP references may contain synthetic hip/ankle points. Never import them.
    if(seed.mode==="long" && raw.axisReference!=="estimated-ap"){
      put("hip",raw.hip);put("knee",raw.knee);put("ankle",raw.ankle);
    }
  }
  const femOrientation=points.fMed&&points.fLat ? points.fMed.x<points.fLat.x : null;
  const tibOrientation=points.tMed&&points.tLat ? points.tMed.x<points.tLat.x : null;
  const medialLeft=femOrientation??tibOrientation??(seed.side==="L");
  // Contradictory medial/lateral assignments require manual re-entry.
  if(femOrientation!==null && tibOrientation!==null && femOrientation!==tibOrientation){
    delete points.fMed;delete points.fLat;delete points.tMed;delete points.tLat;
  }
  const inheritedScale=!seed.cropped && typeof seed.mmPerPixel==="number" && Number.isFinite(seed.mmPerPixel) && seed.mmPerPixel>0?seed.mmPerPixel:null;
  return {frame,points,medialLeft,inheritedScale};
}

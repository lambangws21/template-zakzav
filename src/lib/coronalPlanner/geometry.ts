export type Point = { x: number; y: number };
export type Mode = "ap" | "long";
export type Side = "L" | "R";
export type Key =
  | "fProx" | "fDist" | "tProx" | "tDist"
  | "fMed" | "fLat" | "tMed" | "tLat"
  | "hip" | "knee" | "ankle" | "calA" | "calB";
export type Landmarks = Partial<Record<Key, Point>>;
export type Bone = "femur" | "tibia";
export type ReferenceSide = "medial" | "lateral";
export const RAD = Math.PI / 180;
export const add = (a: Point, b: Point): Point => ({x:a.x+b.x,y:a.y+b.y});
export const sub = (a: Point, b: Point): Point => ({x:a.x-b.x,y:a.y-b.y});
export const mul = (a: Point, s: number): Point => ({x:a.x*s,y:a.y*s});
export const dot = (a: Point,b: Point) => a.x*b.x+a.y*b.y;
export const cross = (a: Point,b: Point) => a.x*b.y-a.y*b.x;
export const norm = (a: Point) => Math.hypot(a.x,a.y);
export const mid = (a: Point,b: Point) => mul(add(a,b),.5);
export function unit(a: Point): Point | null {
  const n=norm(a); return Number.isFinite(n)&&n>1e-6?mul(a,1/n):null;
}
export function rotate(a: Point, degrees: number): Point {
  const c=Math.cos(degrees*RAD),s=Math.sin(degrees*RAD);
  return {x:a.x*c-a.y*s,y:a.x*s+a.y*c};
}
export function angle(a: Point,b: Point): number | null {
  const u=unit(a),v=unit(b); if(!u||!v)return null;
  return Math.atan2(Math.abs(cross(u,v)),dot(u,v))/RAD;
}
export function signedAngle(a: Point,b: Point): number | null {
  const u=unit(a),v=unit(b); if(!u||!v)return null;
  return Math.atan2(cross(u,v),dot(u,v))/RAD;
}
export function axis(a?: Point,b?: Point): Point | null {
  return a&&b?unit(sub(b,a)):null;
}
export function scaleMm(p: Landmarks, knownMm: number|null): number|null {
  if(!p.calA||!p.calB||knownMm===null||!Number.isFinite(knownMm)||knownMm<=0)return null;
  const d=norm(sub(p.calB,p.calA));
  return d>1e-6?knownMm/d:null;
}
export type BoneMeasurement = {
  axis: Point; joint: Point; med: Point; lat: Point;
  anatomicalAngle: number; mechanicalAngle: number|null;
  mechanicalAxis: Point|null; mechanicalOffset: number|null;
  inclination: number; mechanicalInclination: number|null;
  vcaMagnitude: number|null;
};
export function measureBone(p: Landmarks, mode: Mode, bone: Bone, medialLeft: boolean): BoneMeasurement|null {
  const f=bone==="femur";
  const prox=f?p.fProx:p.tProx,dist=f?p.fDist:p.tDist;
  const med=f?p.fMed:p.tMed,lat=f?p.fLat:p.tLat;
  if(!prox||!dist||!med||!lat||prox.y>=dist.y)return null;
  if((lat.x-med.x)*(medialLeft?1:-1)<=0)return null;
  // Femur: proximal ray + lateral joint ray. Tibia: distal ray + medial joint ray.
  const a=f?axis(dist,prox):axis(prox,dist);
  const j=f?axis(med,lat):axis(lat,med);
  if(!a||!j)return null;
  const anatomicalAngle=angle(a,j);
  if(anatomicalAngle===null)return null;
  let m:Point|null=null;
  if(mode==="long"&&p.knee){
    if(f&&p.hip&&p.hip.y<p.knee.y)m=axis(p.knee,p.hip);
    if(!f&&p.ankle&&p.ankle.y>p.knee.y)m=axis(p.knee,p.ankle);
  }
  const mechanicalAngle=m?angle(m,j):null;
  const mechanicalOffset=mechanicalAngle===null?null:mechanicalAngle-anatomicalAngle;
  return {
    axis:a,joint:j,med,lat,anatomicalAngle,mechanicalAngle,mechanicalAxis:m,
    mechanicalOffset,inclination:90-anatomicalAngle,
    mechanicalInclination:mechanicalAngle===null?null:90-mechanicalAngle,
    vcaMagnitude:f&&m?angle(a,m):null
  };
}
export function measureHka(p: Landmarks, medialLeft: boolean) {
  if(!p.hip||!p.knee||!p.ankle||p.hip.y>=p.knee.y||p.knee.y>=p.ankle.y)return null;
  const f=axis(p.hip,p.knee),t=axis(p.knee,p.ankle);
  if(!f||!t)return null;
  const rotation=signedAngle(f,t);
  if(rotation===null)return null;
  // Positive = varus in the configured image orientation. Negative = valgus.
  const varus=rotation*(medialLeft?1:-1);
  return {included:180-Math.abs(varus),varus};
}
export type CutPlan = {
  targetAnatomical:number; targetMechanical:number|null;
  guideSigned:number; change:number; direction:Point; normal:Point;
  through:Point|null; medialMm:number|null; lateralMm:number|null;
  differenceMm:number|null; widthMm:number|null;
  medProjection:Point|null;latProjection:Point|null;
  offsetSource:"measured"|"assumed"|"none";
};
/**
 * Pure 2D projection, not a clinically validated cutting prescription.
 * offset = mechanical angle minus anatomical angle, signed.
 * A target mechanical angle may be converted only when the offset exists.
 * When mm/pixel is absent, line represents direction only (no depth).
 */
export function planCut(m:BoneMeasurement,bone:Bone,medialLeft:boolean,options:{
  targetKind:"anatomical"|"mechanical"; targetAngle:number;
  assumedOffset:number|null; mmPerPixel:number|null;
  reference:ReferenceSide; depthMm:number|null;
}):CutPlan|null {
  const {targetKind,targetAngle,assumedOffset,mmPerPixel,reference,depthMm}=options;
  if(!Number.isFinite(targetAngle)||targetAngle<45||targetAngle>135)return null;
  const offset=m.mechanicalOffset??assumedOffset;
  const offsetSource=m.mechanicalOffset!==null?"measured":assumedOffset!==null?"assumed":"none";
  if(targetKind==="mechanical"&&offset===null)return null;
  const targetAnatomical=targetKind==="mechanical"?targetAngle-offset!:targetAngle;
  if(targetAnatomical<45||targetAnatomical>135)return null;
  const targetMechanical=offset===null?null:targetAnatomical+offset;
  const lateralSign=medialLeft?1:-1;
  // Rotation of proximal femoral or distal tibial ray toward its angle-defining side.
  const jointDir=rotate(m.axis,lateralSign*targetAnatomical);
  // Inward normal points toward proximal femur or distal tibial shaft.
  let normal=rotate(jointDir,90);
  if(dot(normal,m.axis)<0)normal=mul(normal,-1);
  const direction=bone==="femur"?jointDir:mul(jointDir,-1);
  const validScale=mmPerPixel!==null&&Number.isFinite(mmPerPixel)&&mmPerPixel>0;
  const referencePoint=reference==="medial"?m.med:m.lat;
  const through=validScale&&depthMm!==null&&Number.isFinite(depthMm)&&depthMm>=0
    ?add(referencePoint,mul(normal,depthMm/mmPerPixel!)):null;
  const signedDistance=(point:Point)=>through?dot(sub(through,point),normal):null;
  const dm=signedDistance(m.med),dl=signedDistance(m.lat);
  const medialMm=dm===null?null:dm*mmPerPixel!;
  const lateralMm=dl===null?null:dl*mmPerPixel!;
  return {
    targetAnatomical,targetMechanical,guideSigned:90-targetAnatomical,
    change:targetAnatomical-m.anatomicalAngle,
    direction,normal,through,medialMm,lateralMm,
    differenceMm:medialMm!==null&&lateralMm!==null?lateralMm-medialMm:null,
    widthMm:validScale?norm(sub(m.lat,m.med))*mmPerPixel!:null,
    medProjection:dm===null?null:add(m.med,mul(normal,dm)),
    latProjection:dl===null?null:add(m.lat,mul(normal,dl)),
    offsetSource
  };
}

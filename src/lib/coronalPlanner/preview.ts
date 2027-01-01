import { add, axis, mid, mul, rotate, signedAngle, dot, sub, norm, unit, anatomyColors, resectionColors, type Point } from "./geometry.ts";
import { results, measurementLandmarks, type CoronalCase } from "./workspace.ts";
import type { Project } from "./overlay.ts";

export type PreviewMode = false | "cut" | "aligned";
export type CutPlane = { direction: Point; normal: Point; medProjection: Point; latProjection: Point; span?: number };
export type BoneFrame = { prox?: Point; dist?: Point; med?: Point; lat?: Point };

/** Schematic space between the two cuts. It is not an implant or insert size. */
export const COMPONENT_GAP_MM = 18;

/** Shared by Coronal Alignment and Reseksi Tulang: move the tibia until both planes are parallel. */
export function alignPlanes(femur: CutPlane, tibia: CutPlane, mm: number, bones: { femur: BoneFrame; tibia: BoneFrame }, angles: { atfa: number; hka: number | null }) {
  const rotation = signedAngle(tibia.direction, femur.direction);
  if (rotation === null || !(mm > 0)) return null;
  const femurCentre = mid(femur.medProjection, femur.latProjection);
  const tibiaCentre = mid(tibia.medProjection, tibia.latProjection);
  const origin = add(femurCentre, mul(femur.normal, -COMPONENT_GAP_MM / mm));
  return {
    femur, tibia, femurCentre, tibiaCentre, rotation, bones,
    mode: "aligned" as Exclude<PreviewMode, false>,
    move: (p: Point): Point => add(origin, rotate(sub(p, tibiaCentre), rotation)),
    /** + = valgus */
    atfa: angles.atfa,
    /** Only from measured hip, knee and ankle centres; never from an assumed AP offset. */
    hka: angles.hka,
  };
}
/** Tibial position when both planned cuts are made parallel. Landmarks stay untouched. */
export function alignCuts(d: CoronalCase) {
  const r = results(d), { fp, tp, mm } = r;
  if (!fp?.through || !tp?.through || !fp.medProjection || !fp.latProjection || !tp.medProjection || !tp.latProjection || !mm) return null;
  const p = measurementLandmarks(d);
  const measured = fp.offsetSource === "measured" && tp.offsetSource === "measured";
  return alignPlanes(
    { direction: fp.direction, normal: fp.normal, medProjection: fp.medProjection, latProjection: fp.latProjection },
    { direction: tp.direction, normal: tp.normal, medProjection: tp.medProjection, latProjection: tp.latProjection },
    mm,
    { femur: { prox: p.fProx, dist: p.fDist, med: p.fMed, lat: p.fLat }, tibia: { prox: p.tProx, dist: p.tDist, med: p.tMed, lat: p.tLat } },
    {
      atfa: tp.targetAnatomical - fp.targetAnatomical,
      hka: measured && fp.targetMechanical !== null && tp.targetMechanical !== null
        ? 180 + tp.targetMechanical - fp.targetMechanical : null,
    },
  );
}
export type AlignedCuts = NonNullable<ReturnType<typeof alignPlanes>>;

/** Show the exact existing cut planes without moving the remaining pieces. */
export function cutPreview(g: AlignedCuts | null, mode: PreviewMode): AlignedCuts | null {
  if (!g || !mode) return null;
  if (mode === "aligned") return g;
  return { ...g, mode, rotation: 0, move: (point: Point) => point };
}

/** A Real Cut uses the image-local retained regions of both planned planes.
 * If the infinite lines cross outside the joint, split the overlap by the
 * equal-distance boundary so no source pixel is assigned to both fragments. */
export function realCutPolygons(g: AlignedCuts | null, width: number, height: number) {
  if (!g || !Number.isFinite(width + height) || width <= 0 || height <= 0) return null;
  const fNormal = unit(g.femur.normal), tNormal = unit(g.tibia.normal);
  if (!fNormal || !tNormal) return null;
  const rectangle = [{x:0,y:0},{x:width,y:0},{x:width,y:height},{x:0,y:height}];
  const clip = (polygon: Point[], distance: (point: Point) => number) => {
    const result: Point[] = [];
    for (let i=0;i<polygon.length;i++) {
      const a = polygon[i], b = polygon[(i+1)%polygon.length];
      const da = distance(a), db = distance(b);
      if (da >= 0) result.push(a);
      if (da * db < 0) result.push(add(a,mul(sub(b,a),da/(da-db))));
    }
    return result;
  };
  const fDistance = (p: Point) => dot(sub(p,g.femurCentre),fNormal);
  const tDistance = (p: Point) => dot(sub(p,g.tibiaCentre),tNormal);
  const femur = clip(clip(rectangle,fDistance),p => fDistance(p)-tDistance(p));
  const tibia = clip(clip(rectangle,tDistance),p => tDistance(p)-fDistance(p));
  const area = (polygon: Point[]) => Math.abs(polygon.reduce((sum,p,i) => {
    const q = polygon[(i+1)%polygon.length];
    return sum + p.x*q.y - p.y*q.x;
  },0))/2;
  if (femur.length < 3 || tibia.length < 3 || area(femur)<1 || area(tibia)<1) return null;
  return {rectangle,femur,tibia};
}

function clipHalf(ctx: CanvasRenderingContext2D, project: Project, through: Point, direction: Point, normal: Point, reach: number) {
  const a = add(through, mul(direction, -reach)), b = add(through, mul(direction, reach));
  ctx.beginPath();
  [a, b, add(b, mul(normal, reach)), add(a, mul(normal, reach))].forEach((p, i) => {
    const q = project(p.x, p.y);
    if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
  });
  ctx.clip();
}
/** Screen-space matrix equal to: unproject, move the tibia, project again. */
export function screenMotion(project: Project, move: (p: Point) => Point) {
  const at = (x: number, y: number) => ({ from: project(x, y), to: ((p) => project(p.x, p.y))(move({ x, y })) });
  const o = at(0, 0), i = at(100, 0), j = at(0, 100);
  const u = sub(i.from, o.from), v = sub(j.from, o.from), U = sub(i.to, o.to), V = sub(j.to, o.to);
  const k = u.x * v.y - v.x * u.y;
  if (Math.abs(k) < 1e-9) return null;
  const a = (U.x * v.y - V.x * u.y) / k, c = (V.x * u.x - U.x * v.x) / k;
  const b = (U.y * v.y - V.y * u.y) / k, e = (V.y * u.x - U.y * v.x) / k;
  return [a, b, c, e, o.to.x - a * o.from.x - c * o.from.y, o.to.y - b * o.from.x - e * o.from.y] as const;
}
/** Repaint the visible X-ray as two pieces. Bone inside both resections is left out. */
export function drawAlignedImage(ctx: CanvasRenderingContext2D, source: CanvasImageSource, g: AlignedCuts | null, project: Project, width: number, height: number) {
  const motion = g && screenMotion(project, g.move);
  if (!g || !motion) return false;
  // Large enough to cover the viewport in image pixels at any zoom.
  const o = project(0, 0), x = project(1, 0), perPixel = Math.max(1e-3, norm(sub(x, o)));
  const reach = (Math.hypot(width, height) * 2 + norm(o)) / perPixel;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  clipHalf(ctx, project, g.femurCentre, g.femur.direction, g.femur.normal, reach);
  ctx.drawImage(source, 0, 0, width, height);
  ctx.restore();
  ctx.save();
  ctx.transform(...motion);
  clipHalf(ctx, project, g.tibiaCentre, g.tibia.direction, g.tibia.normal, reach);
  ctx.drawImage(source, 0, 0, width, height);
  ctx.restore();
  return true;
}
export const alignmentText = (g: AlignedCuts) => {
  if (g.mode === "cut") return "Hasil potong sesuai garis";
  const value = Math.abs(g.atfa) < 0.05 ? 0 : g.atfa;
  return `aTFA simulasi ${Math.abs(value).toFixed(1)}°${value ? (value > 0 ? " valgus" : " varus") : ""}`;
};
/** Shaft axes and cut lines after the simulated reduction. */
export function drawAlignedOverlay(ctx: CanvasRenderingContext2D, g: AlignedCuts | null, project: Project, lineWidth = 2) {
  if (!g) return;
  const { femur: f, tibia: t } = g.bones, keep = (q: Point) => q;
  const line = (a: Point, b: Point, color: string, move: (q: Point) => Point) => {
    const [s, e] = [move(a), move(b)].map((q) => project(q.x, q.y));
    ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
  };
  ctx.save();
  ctx.setLineDash([]);
  for (const [bone, cut, centre, outer, inner, move, med, lat] of [
    ["femur", g.femur, g.femurCentre, f.prox, f.dist, keep, f.med, f.lat],
    ["tibia", g.tibia, g.tibiaCentre, t.dist, t.prox, g.move, t.med, t.lat],
  ] as const) {
    const shaft = axis(outer, inner), across = shaft ? dot(shaft, cut.normal) : 0;
    if (shaft && outer && Math.abs(across) > 1e-6)
      line(outer, add(outer, mul(shaft, dot(sub(centre, outer), cut.normal) / across)), anatomyColors[bone].axis, move);
    const span = cut.span ?? (med && lat ? norm(sub(lat, med)) * 0.8 : 0);
    line(add(centre, mul(cut.direction, -span)), add(centre, mul(cut.direction, span)), resectionColors[bone], move);
  }
  const m = g.move(g.tibiaCentre), q = project((m.x + g.femurCentre.x) / 2, (m.y + g.femurCentre.y) / 2);
  ctx.font = "700 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 4; ctx.strokeStyle = "#020617"; ctx.fillStyle = "#f8fafc";
  ctx.strokeText(alignmentText(g), q.x, q.y); ctx.fillText(alignmentText(g), q.x, q.y);
  ctx.restore();
}

import { alignPlanes } from "../coronalPlanner/preview.ts";
import { results, measurementLandmarks } from "../coronalPlanner/workspace.ts";
import { mechanicalJointAngle } from "../coronalPlanner/geometry.ts";
import { bones, calculate, initialPlan, projectLandmark } from "./boneResection.mjs";

/** Same reduction as Coronal Alignment, from the planes planned in Reseksi Tulang. */
export function alignBonePlan(plan, scale, source) {
  if (!plan?.confirmed || plan.needsReview || !(scale > 0)) return null;
  const { manual, candidate, angles } = calculate(plan, scale);
  const set = angles && plan.showCandidate !== false && plan.dimensions === "candidate" ? candidate : manual;
  if (!set.femur || !set.tibia) return null;
  const plane = (name) => ({
    direction: set[name].cut, normal: set[name].normal,
    span: Math.hypot(plan[name].m.x-plan[name].l.x,plan[name].m.y-plan[name].l.y)*0.7,
    medProjection: projectLandmark(plan[name].m, set[name]), latProjection: projectLandmark(plan[name].l, set[name]),
  });
  const frame = (name) => ({ prox: plan[name].a, dist: plan[name].b, med: plan[name].m, lat: plan[name].l });
  // A mechanical result needs real Long Leg centres.
  const real = plan.long && source && source.axisReference !== "estimated-ap";
  const points = real ? {
    hip: source.hip, knee: source.knee, ankle: source.ankle,
    fMed: plan.femur.m, fLat: plan.femur.l, tMed: plan.tibia.m, tLat: plan.tibia.l,
  } : {};
  const [mf, mt] = bones.map((name) => mechanicalJointAngle(points, "long", name, plan.left));
  const hka = mf === null || mt === null ? null
    : 180 + (set.tibia.target + mt - set.tibia.actual) - (set.femur.target + mf - set.femur.actual);
  return alignPlanes(plane("femur"), plane("tibia"), scale, { femur: frame("femur"), tibia: frame("tibia") },
    { atfa: set.tibia.target - set.femur.target, hka });
}

/** Landmarks measured in Coronal Alignment become the anatomy of a resection plan.
 *  An existing plan keeps its instruments, depths, layers and saved scenarios. */
export function bonePlanFromCoronal(d, current) {
  const r = results(d), p = measurementLandmarks(d);
  if (!r.f || !r.t) return null;
  const base = current || initialPlan(d.frame.width, d.frame.height, d.medialLeft, d.mode === "long");
  const next = { ...base, left: d.medialLeft, long: d.mode === "long", confirmed: true, needsReview: false };
  for (const [name, k, target, cut] of [["femur", "f", d.fTarget, r.fp], ["tibia", "t", d.tTarget, r.tp]]) {
    next[name] = {
      ...base[name], a: p[k + "Prox"], b: p[k + "Dist"], m: p[k + "Med"], l: p[k + "Lat"], shift: 0,
      axisCortex: (() => {
        if (d.shaftMethod !== "cortex" && d.shaftMethod !== "cortex3") return null;
        const levels = d.shaftMethod === "cortex3" ? ["Prox","Mid","Dist"] : ["Prox","Dist"];
        const pairs = levels.map(level => ({
          medial: d.points[k + level + "M"], lateral: d.points[k + level + "L"],
        }));
        return pairs.every(pair => pair.medial && pair.lateral) ? pairs : null;
      })(),
      // Coronal targets seed a new plan only, and only when a depth was chosen there.
      ...(!current && cut && target.depth !== null
        ? { angle: cut.guideSigned, depth: target.depth, ref: target.reference === "medial" ? "m" : "l" } : {}),
    };
  }
  return next;
}
export const anatomyLocked = (plan) => !!plan && bones.some((n) => plan[n].layers?.Axis?.locked || plan[n].layers?.Joint?.locked);

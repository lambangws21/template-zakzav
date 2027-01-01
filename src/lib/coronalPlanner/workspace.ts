import {
  anatomyColors,
  resectionColors,
  measureBone,
  measureHka,
  mid,
  boneRelations,
  shaftSource,
  SHAFT_PAIRS,
  ALL_SHAFT_PAIRS,
  threeCortexAxis,
  mechanicalJointAngle,
  planCut,
  scaleMm,
  type Bone,
  type Key,
  type Landmarks,
  type Mode,
  type ReferenceSide,
  type Side,
} from "./geometry.ts";
import {
  personaTechnique,
  alignmentLiterature,
  estimateVCA,
} from "../hka/alignmentBounds.ts";
import { fromCanvas, type CanvasSeed } from "./seed.ts";
import {
  ANATOMY_KEYS,
  CORTEX_KEYS,
  CORTEX3_KEYS,
  LONG_KEYS,
  CAL_KEYS,
  type Frame,
} from "./demo.ts";

export type Target = {
  kind: "anatomical" | "mechanical";
  angle: number;
  depth: number | null;
  reference: ReferenceSide;
};
export type WorkspaceSeed = CanvasSeed & {
  imageId: string;
  cropId: string;
  imageName: string;
};
/** Cortex: four shaft edge points per bone. Midpoint: the original two manual centres. */
export type ShaftMethod = "cortex" | "cortex3" | "midpoint";
export const CORONAL_TABS = ["Titik", "Hasil", "Simulasi", "Tampilan"] as const;
export type CoronalTab = typeof CORONAL_TABS[number];
export type CoronalReview = {
  tab: CoronalTab;
  active: Key;
  display: import("./overlay.ts").DisplayMode;
  show: import("./overlay.ts").Visibility;
  lineWidth: number;
  showExisting: boolean;
  placing: boolean;
  previewing: import("./preview.ts").PreviewMode;
};
export type CoronalCase = {
  review?: CoronalReview;
  shaftMethod?: ShaftMethod;
  frame: Frame;
  imageId: string;
  cropId: string;
  imageName: string;
  mode: Mode;
  side: Side;
  medialLeft: boolean;
  points: Landmarks;
  knownMm: number | null;
  inheritedScale: number | null;
  scaleSource: "canvas" | "manual" | "verified-crop" | "none";
  fOffset: number | null;
  tOffset: number | null;
  fTarget: Target;
  tTarget: Target;
  orientationConfirmed: boolean;
};
export type Cases = Partial<Record<Mode, CoronalCase>>;
export const keysFor = (mode: Mode, method: ShaftMethod = "midpoint") => [
  ...(method === "cortex3"
    ? CORTEX3_KEYS
    : method === "cortex"
      ? CORTEX_KEYS
      : ANATOMY_KEYS),
  ...(mode === "long" ? LONG_KEYS : []),
  ...CAL_KEYS,
];
export function newCase(seed: WorkspaceSeed): CoronalCase | null {
  const copied = fromCanvas(seed);
  if (!copied) return null;
  return {
    ...copied,
    // Inherited centres stay in use as they are; only an empty case starts with cortex points.
    shaftMethod: SHAFT_PAIRS.some((s) => copied.points[s.mid])
      ? "midpoint"
      : "cortex",
    imageId: seed.imageId,
    cropId: seed.cropId,
    imageName: seed.imageName,
    mode: seed.mode,
    side: seed.side,
    knownMm: null,
    scaleSource: copied.inheritedScale === null ? "none" : "canvas",
    fOffset: null,
    tOffset: null,
    orientationConfirmed: false,
    fTarget: {
      kind: "anatomical",
      angle: 90,
      depth: null,
      reference: "medial",
    },
    tTarget: {
      kind: "anatomical",
      angle: 90,
      depth: null,
      reference: "lateral",
    },
  };
}
/** Rebuild a case saved with the project. It is reused only on the same side, mode, crop and image size. */
export function restoreCase(
  saved: Partial<CoronalCase> | null | undefined,
  seed: WorkspaceSeed,
): CoronalCase | null {
  const fresh = newCase(seed);
  if (
    !fresh ||
    !saved?.points ||
    saved.mode !== seed.mode ||
    saved.side !== seed.side ||
    saved.cropId !== seed.cropId ||
    saved.frame?.width !== seed.width ||
    saved.frame?.height !== seed.height ||
    (saved.imageName && seed.imageName && saved.imageName !== seed.imageName)
  )
    return null;
  const points: Landmarks = {};
  for (const k of [
    ...keysFor(seed.mode, "cortex3"),
    ...keysFor(seed.mode),
    "fMid",
    "tMid",
  ] as Key[]) {
    const p = saved.points[k];
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y))
      points[k] = { x: p.x, y: p.y };
  }
  // The scale is never restored; it always comes from the canvas calibration.
  return {
    ...fresh,
    ...saved,
    points,
    imageId: seed.imageId,
    imageName: seed.imageName,
    frame: fresh.frame,
    fTarget: { ...fresh.fTarget, ...saved.fTarget },
    tTarget: { ...fresh.tTarget, ...saved.tTarget },
    scaleSource: fresh.scaleSource,
    inheritedScale: fresh.inheritedScale,
  } as CoronalCase;
}
export function matches(d: CoronalCase | undefined, s: WorkspaceSeed) {
  return (
    !!d &&
    d.imageId === s.imageId &&
    d.mode === s.mode &&
    d.cropId === s.cropId &&
    d.side === s.side &&
    d.frame.width === s.width &&
    d.frame.height === s.height
  );
}
/** Existing plans without review metadata reopen at results when landmarks are complete. */
export function coronalReviewTab(d: CoronalCase, requested?: unknown): CoronalTab {
  if (CORONAL_TABS.includes(requested as CoronalTab)) return requested as CoronalTab;
  if (CORONAL_TABS.includes(d.review?.tab as CoronalTab)) return d.review!.tab;
  return coronalLandmarkProgress(d, d.mode).complete ? "Hasil" : "Titik";
}
/** Measurement-only landmarks: preserve all raw cortex clicks when fitting the axis. */
export function measurementLandmarks(d: CoronalCase): Landmarks {
  if (d.shaftMethod !== "cortex3") return d.points;
  const points = { ...d.points };
  for (const bone of ["femur", "tibia"] as const) {
    const fit = threeCortexAxis(d.points, bone);
    const prox = bone === "femur" ? "fProx" : "tProx";
    const dist = bone === "femur" ? "fDist" : "tDist";
    if (fit) {
      points[prox] = fit.prox;
      points[dist] = fit.dist;
    } else {
      delete points[prox];
      delete points[dist];
    }
  }
  return points;
}
export function coronalLandmarkProgress(
  d: CoronalCase | null | undefined,
  mode: Mode,
  method: ShaftMethod = "cortex",
) {
  const keys = keysFor(mode, d?.shaftMethod ?? method).filter(
    (key) => !isCalibrationKey(key),
  );
  const current = keys.filter((key) => d?.points[key]).length;
  const measured = d?.orientationConfirmed ? results(d) : null;
  return {
    keys,
    current,
    total: keys.length,
    complete:
      current === keys.length &&
      Boolean(measured?.f && measured?.t && (mode === "ap" || measured.hka)),
  };
}
// Several canvas overlays and panels read the same case in a single render.
// Include the numeric inputs so a caller editing a case in place also invalidates it.
const resultCache = new WeakMap<
  CoronalCase,
  { key: string; value: ReturnType<typeof computeResults> }
>();
export function results(d: CoronalCase) {
  const key = JSON.stringify([
    d.points,
    d.mode,
    d.orientationConfirmed,
    d.medialLeft,
    d.shaftMethod,
    d.scaleSource,
    d.knownMm,
    d.inheritedScale,
    d.fTarget,
    d.tTarget,
    d.fOffset,
    d.tOffset,
  ]);
  const cached = resultCache.get(d);
  if (cached?.key === key) return cached.value;
  const value = computeResults(d);
  resultCache.set(d, { key, value });
  return value;
}

function computeResults(d: CoronalCase) {
  const points = measurementLandmarks(d);
  const f = d.orientationConfirmed
    ? measureBone(points, d.mode, "femur", d.medialLeft)
    : null;
  const t = d.orientationConfirmed
    ? measureBone(points, d.mode, "tibia", d.medialLeft)
    : null;
  const mm =
    d.scaleSource === "manual"
      ? scaleMm(d.points, d.knownMm)
      : d.inheritedScale;
  const options = (target: Target, offset: number | null) => ({
    targetKind: target.kind,
    targetAngle: target.angle,
    assumedOffset: d.mode === "ap" ? offset : null,
    mmPerPixel: mm,
    reference: target.reference,
    depthMm: target.depth,
  });
  const fp = f
    ? planCut(f, "femur", d.medialLeft, options(d.fTarget, d.fOffset))
    : null;
  const tp = t
    ? planCut(t, "tibia", d.medialLeft, options(d.tTarget, d.tOffset))
    : null;
  const amF =
    d.mode === "long" && d.orientationConfirmed
      ? mechanicalJointAngle(d.points, d.mode, "femur", d.medialLeft)
      : f && d.fOffset !== null
        ? f.anatomicalAngle + d.fOffset
        : null;
  const amT =
    d.mode === "long" && d.orientationConfirmed
      ? mechanicalJointAngle(d.points, d.mode, "tibia", d.medialLeft)
      : t && d.tOffset !== null
        ? t.anatomicalAngle + d.tOffset
        : null;
  return {
    f,
    t,
    fp,
    tp,
    mm,
    amF,
    amT,
    ...(d.orientationConfirmed
      ? boneRelations(points, d.medialLeft)
      : { atfa: null, jlca: null }),
    femurShaft:
      d.shaftMethod === "cortex3"
        ? points.fProx && points.fDist
          ? "cortex3"
          : "none"
        : shaftSource(d.points, "femur"),
    tibiaShaft:
      d.shaftMethod === "cortex3"
        ? points.tProx && points.tDist
          ? "cortex3"
          : "none"
        : shaftSource(d.points, "tibia"),
    hka:
      d.mode === "long" && d.orientationConfirmed
        ? measureHka(d.points, d.medialLeft)
        : null,
  };
}
/** Core values used by the primary TKA workflow and Planning Log. */
export function coronalWorkflowMetrics(d: CoronalCase | null | undefined) {
  if (!d) return [];
  const r = results(d);
  const rows = [
    {
      metric: "aLDFA",
      label: "Anatomical femur",
      value: r.f?.anatomicalAngle,
      unit: "deg",
      color: anatomyColors.femur.joint,
    },
    {
      metric: "aMPTA",
      label: "Anatomical tibia",
      value: r.t?.anatomicalAngle,
      unit: "deg",
      color: anatomyColors.tibia.joint,
    },
    {
      metric: "aTFA",
      label: "Anatomical TFA",
      value: r.atfa,
      unit: "deg",
      color: anatomyColors.femur.axis,
    },
    {
      metric: "JLCA",
      label: "Konvergensi sendi",
      value: r.jlca,
      unit: "deg",
      color: "#e879f9",
    },
    {
      metric: "VCA",
      label: d.mode === "ap" ? "VCA perkiraan" : "VCA terukur",
      value:
        d.mode === "ap"
          ? estimateVCA(r.f?.anatomicalAngle ?? null)?.deg
          : r.f?.vca,
      unit: "deg",
      color: "#facc15",
      estimated: d.mode === "ap",
      highlight: d.mode === "ap",
      note: d.mode === "ap" ? "Perkiraan" : undefined,
    },
    ...(d.mode === "long"
      ? [
          {
            metric: "HKA",
            label: "HKA terukur",
            value: r.hka?.included,
            unit: "deg",
            color: "#2DD4BF",
          },
          {
            metric: "mLDFA",
            label: "Mechanical femur",
            value: r.f?.mechanicalAngle,
            unit: "deg",
            color: anatomyColors.femur.mechanical,
          },
          {
            metric: "mMPTA",
            label: "Mechanical tibia",
            value: r.t?.mechanicalAngle,
            unit: "deg",
            color: anatomyColors.tibia.mechanical,
          },
        ]
      : []),
    {
      metric: "mFCL",
      label: "Femur medial",
      value: r.fp?.medialMm,
      unit: "mm",
      color: resectionColors.femur,
    },
    {
      metric: "lFCL",
      label: "Femur lateral",
      value: r.fp?.lateralMm,
      unit: "mm",
      color: resectionColors.femur,
    },
    {
      metric: "mTCL",
      label: "Tibia medial",
      value: r.tp?.medialMm,
      unit: "mm",
      color: resectionColors.tibia,
    },
    {
      metric: "lTCL",
      label: "Tibia lateral",
      value: r.tp?.lateralMm,
      unit: "mm",
      color: resectionColors.tibia,
    },
  ];
  return rows.filter((row) => Number.isFinite(row.value));
}
export function pairAvailable(cases: Cases) {
  const { ap, long } = cases;
  return (
    !!ap &&
    !!long &&
    ap.side === long.side &&
    ap.imageId !== long.imageId &&
    !(
      ap.imageName &&
      ap.imageName === long.imageName &&
      ap.frame.width === long.frame.width &&
      ap.frame.height === long.frame.height
    ) &&
    ap.orientationConfirmed &&
    long.orientationConfirmed
  );
}
export const isCalibrationKey = (k: Key) => CAL_KEYS.includes(k);
/** Next empty landmark after `from`. Calibration is never entered automatically. */
export function nextMissing(
  d: CoronalCase,
  from?: Key,
  keys = keysFor(d.mode, d.shaftMethod),
): Key | undefined {
  const calibrating = !!from && isCalibrationKey(from);
  const open = keys.filter(
    (k) => isCalibrationKey(k) === calibrating && k !== from && !d.points[k],
  );
  const start = from ? keys.indexOf(from) : -1;
  return open.find((k) => keys.indexOf(k) > start) ?? open[0];
}
export const firstKey = (
  d: CoronalCase,
  keys = keysFor(d.mode, d.shaftMethod),
): Key =>
  nextMissing(d, undefined, keys) ??
  keys[0] ??
  keysFor(d.mode, d.shaftMethod)[0];
/** Keep each shaft centre equal to the midpoint of its complete cortex pair. */
function syncShaft(points: Landmarks, k: Key): Landmarks {
  const next = { ...points };
  for (const s of ALL_SHAFT_PAIRS) {
    if (k === s.mid) {
      delete next[s.medial];
      delete next[s.lateral];
    } else if (k === s.medial || k === s.lateral) {
      const a = next[s.medial],
        b = next[s.lateral];
      if (a && b) next[s.mid] = mid(a, b);
    }
  }
  return next;
}
export function removePoints(d: CoronalCase, keys: Key[]): CoronalCase {
  const points = { ...d.points };
  for (const k of keys) {
    const pair = ALL_SHAFT_PAIRS.find((s) => k === s.medial || k === s.lateral);
    // A centre derived from this pair is no longer measured once an edge is gone.
    if (pair && points[pair.medial] && points[pair.lateral])
      delete points[pair.mid];
    delete points[k];
  }
  return {
    ...d,
    points,
    ...(keys.some(isCalibrationKey)
      ? { scaleSource: "manual" as const, inheritedScale: null }
      : {}),
  };
}
export const resetBone = (d: CoronalCase, bone: "femur" | "tibia") =>
  removePoints(
    d,
    (Object.keys(d.points) as Key[]).filter(
      (k) =>
        k.startsWith(bone === "femur" ? "f" : "t") ||
        k === (bone === "femur" ? "hip" : "ankle"),
    ),
  );

export function copyPoint(
  d: CoronalCase,
  k: Key,
  p: { x: number; y: number },
): CoronalCase {
  const point = {
    x: Math.max(0, Math.min(d.frame.width, p.x)),
    y: Math.max(0, Math.min(d.frame.height, p.y)),
  };
  return {
    ...d,
    points: syncShaft({ ...d.points, [k]: point }, k),
    ...(CAL_KEYS.includes(k)
      ? { scaleSource: "manual", inheritedScale: null }
      : {}),
  };
}
export function exportCase(d: CoronalCase) {
  const { imageId, cropId, imageName, ...rest } = d;
  return {
    ...rest,
    imageReference: {
      mode: d.mode,
      source: "active workspace",
      cropActive: cropId !== "full",
    },
    techniqueReference: {
      id: personaTechnique.id,
      source: personaTechnique.source,
      url: personaTechnique.url,
    },
    alignmentReferences: alignmentLiterature,
    results: results(d),
  };
}

export type Point = { x: number; y: number };
export type Mode = "ap" | "long";
export type Side = "L" | "R";
export type Key =
  | "fMidM"
  | "fMidL"
  | "tMidM"
  | "tMidL"
  | "fMid"
  | "tMid"
  | "fProxM"
  | "fProxL"
  | "fDistM"
  | "fDistL"
  | "tProxM"
  | "tProxL"
  | "tDistM"
  | "tDistL"
  | "fProx"
  | "fDist"
  | "tProx"
  | "tDist"
  | "fMed"
  | "fLat"
  | "tMed"
  | "tLat"
  | "hip"
  | "knee"
  | "ankle"
  | "calA"
  | "calB";
export type Landmarks = Partial<Record<Key, Point>>;
export type Bone = "femur" | "tibia";
export const anatomyColors = {
  femur: {
    axis: "#22D3EE",
    reference: "#67E8F9",
    joint: "#A3E635",
    guide: "#2DD4BF",
    mechanical: "#2DD4BF",
  },
  tibia: {
    axis: "#FBBF24",
    reference: "#FDE68A",
    joint: "#FB7185",
    guide: "#FDBA74",
    mechanical: "#F59E0B",
  },
} as const;
export const resectionColors = { femur: "#22C55E", tibia: "#F97316" } as const;
export type ReferenceSide = "medial" | "lateral";
export const RAD = Math.PI / 180;
export const add = (a: Point, b: Point): Point => ({
  x: a.x + b.x,
  y: a.y + b.y,
});
export const sub = (a: Point, b: Point): Point => ({
  x: a.x - b.x,
  y: a.y - b.y,
});
export const mul = (a: Point, s: number): Point => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
export const norm = (a: Point) => Math.hypot(a.x, a.y);
export const mid = (a: Point, b: Point) => mul(add(a, b), 0.5);
export function unit(a: Point): Point | null {
  const n = norm(a);
  return Number.isFinite(n) && n > 1e-6 ? mul(a, 1 / n) : null;
}
export function rotate(a: Point, degrees: number): Point {
  const c = Math.cos(degrees * RAD),
    s = Math.sin(degrees * RAD);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}
export function angle(a: Point, b: Point): number | null {
  const u = unit(a),
    v = unit(b);
  if (!u || !v) return null;
  return Math.atan2(Math.abs(cross(u, v)), dot(u, v)) / RAD;
}
export function signedAngle(a: Point, b: Point): number | null {
  const u = unit(a),
    v = unit(b);
  if (!u || !v) return null;
  return Math.atan2(cross(u, v), dot(u, v)) / RAD;
}
export function axis(a?: Point, b?: Point): Point | null {
  return a && b ? unit(sub(b, a)) : null;
}
export function scaleMm(p: Landmarks, knownMm: number | null): number | null {
  if (
    !p.calA ||
    !p.calB ||
    knownMm === null ||
    !Number.isFinite(knownMm) ||
    knownMm <= 0
  )
    return null;
  const d = norm(sub(p.calB, p.calA));
  return d > 1e-6 ? knownMm / d : null;
}
/**
 * Infinite anatomical shaft and actual joint intersection, in image pixels.
 * The reference is deliberately undefined for missing or parallel lines.
 */
export function jointReference(
  prox?: Point,
  dist?: Point,
  med?: Point,
  lat?: Point,
) {
  if (
    !prox ||
    !dist ||
    !med ||
    !lat ||
    ![prox, dist, med, lat].every(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
    )
  )
    return null;
  const shaft = axis(prox, dist),
    joint = axis(med, lat);
  if (!shaft || !joint) return null;
  const denominator = cross(shaft, joint);
  if (Math.abs(denominator) < 1e-6) return null;
  const travel = cross(sub(med, prox), joint) / denominator;
  const pivot = add(prox, mul(shaft, travel));
  const length = norm(sub(lat, med)) * 0.8;
  let reference = rotate(shaft, 90);
  if (dot(reference, joint) < 0) reference = mul(reference, -1);
  const shaftLength = norm(sub(dist, prox));
  const shaftStart = add(prox, mul(shaft, Math.min(0, travel)));
  const shaftEnd = add(prox, mul(shaft, Math.max(shaftLength, travel)));
  const towardShaft =
    dot(sub(mid(prox, dist), pivot), shaft) >= 0 ? shaft : mul(shaft, -1);
  const markerSize = length * 0.12;
  const markerA = add(pivot, mul(towardShaft, markerSize));
  const markerC = add(pivot, mul(reference, markerSize));
  const markerB = add(markerA, mul(reference, markerSize));
  return {
    pivot,
    shaft,
    joint,
    reference,
    shaftStart,
    shaftEnd,
    referenceStart: add(pivot, mul(reference, -length)),
    referenceEnd: add(pivot, mul(reference, length)),
    marker: [markerA, markerB, markerC] as const,
  };
}

export type BoneMeasurement = {
  axis: Point;
  joint: Point;
  med: Point;
  lat: Point;
  anatomicalAngle: number;
  mechanicalAngle: number | null;
  mechanicalAxis: Point | null;
  mechanicalOffset: number | null;
  inclination: number;
  mechanicalInclination: number | null;
  /** Femur only, signed: how far the mechanical axis sits from the anatomical
   *  one. Negative means the anatomical axis lies medial to the mechanical —
   *  rare anatomically, but what a hip landmark on the wrong side produces. */
  vca: number | null;
};
export function measureBone(
  p: Landmarks,
  mode: Mode,
  bone: Bone,
  medialLeft: boolean,
): BoneMeasurement | null {
  const f = bone === "femur";
  const prox = f ? p.fProx : p.tProx,
    dist = f ? p.fDist : p.tDist;
  const med = f ? p.fMed : p.tMed,
    lat = f ? p.fLat : p.tLat;
  if (!prox || !dist || !med || !lat) return null;
  // Use the labelled proximal-to-distal shaft ray, not the raster Y axis.
  const descending = axis(prox, dist);
  if (
    !descending ||
    dot(sub(lat, med), rotate(descending, medialLeft ? -90 : 90)) <= 0
  )
    return null;
  // Femur: proximal ray + lateral joint ray. Tibia: distal ray + medial joint ray.
  const a = f ? axis(dist, prox) : axis(prox, dist);
  const j = f ? axis(med, lat) : axis(lat, med);
  if (!a || !j) return null;
  const anatomicalAngle = angle(a, j);
  if (anatomicalAngle === null) return null;
  let m: Point | null = null;
  if (mode === "long" && p.knee) {
    if (f && p.hip) {
      const candidate = axis(p.knee, p.hip);
      if (candidate && dot(candidate, a) > 0) m = candidate;
    }
    if (!f && p.ankle) {
      const candidate = axis(p.knee, p.ankle);
      if (candidate && dot(candidate, a) > 0) m = candidate;
    }
  }
  const mechanicalAngle = m ? angle(m, j) : null;
  const mechanicalOffset =
    mechanicalAngle === null ? null : mechanicalAngle - anatomicalAngle;
  return {
    axis: a,
    joint: j,
    med,
    lat,
    anatomicalAngle,
    mechanicalAngle,
    mechanicalAxis: m,
    mechanicalOffset,
    inclination: 90 - anatomicalAngle,
    mechanicalInclination:
      mechanicalAngle === null ? null : 90 - mechanicalAngle,
    // Derived from mechanicalOffset rather than measured a second way: an
    // unsigned angle(a, m) agrees only while the offset happens to be positive.
    vca: f ? mechanicalOffset : null,
  };
}
export function mechanicalJointAngle(
  p: Landmarks,
  mode: Mode,
  bone: Bone,
  medialLeft: boolean,
) {
  if (mode !== "long" || !p.knee) return null;
  const f = bone === "femur",
    ray = f ? axis(p.knee, p.hip) : axis(p.knee, p.ankle);
  const med = f ? p.fMed : p.tMed,
    lat = f ? p.fLat : p.tLat;
  if (!ray || !med || !lat) return null;
  const j = axis(f ? med : lat, f ? lat : med);
  if (!j || dot(j, rotate(ray, medialLeft ? 90 : -90)) <= 0) return null;
  return angle(ray, j);
}
export function measureHka(p: Landmarks, medialLeft: boolean) {
  if (!p.hip || !p.knee || !p.ankle) return null;
  const f = axis(p.hip, p.knee),
    t = axis(p.knee, p.ankle);
  if (!f || !t || dot(f, t) <= 0) return null;
  const rotation = signedAngle(f, t);
  if (rotation === null) return null;
  // Positive = varus in the configured image orientation. Negative = valgus.
  const varus = rotation * (medialLeft ? 1 : -1);
  return { included: 180 - Math.abs(varus), varus };
}
/** Cortex pairs. Each shaft centre is the midpoint of one medial/lateral pair. */
export const SHAFT_PAIRS = [
  { bone: "femur", mid: "fProx", medial: "fProxM", lateral: "fProxL" },
  { bone: "femur", mid: "fDist", medial: "fDistM", lateral: "fDistL" },
  { bone: "tibia", mid: "tProx", medial: "tProxM", lateral: "tProxL" },
  { bone: "tibia", mid: "tDist", medial: "tDistM", lateral: "tDistL" },
] as const satisfies readonly {
  bone: Bone;
  mid: Key;
  medial: Key;
  lateral: Key;
}[];
export const ALL_SHAFT_PAIRS = [
  ...SHAFT_PAIRS,
  { bone: "femur", mid: "fMid", medial: "fMidM", lateral: "fMidL" },
  { bone: "tibia", mid: "tMid", medial: "tMidM", lateral: "tMidL" },
] as const satisfies readonly {
  bone: Bone;
  mid: Key;
  medial: Key;
  lateral: Key;
}[];

/** Orthogonal least-squares axis through three measured cortex midpoints. */
export function threeCortexAxis(
  p: Landmarks,
  bone: Bone,
): { prox: Point; dist: Point } | null {
  const pairs = ALL_SHAFT_PAIRS.filter((pair) => pair.bone === bone);
  if (!pairs.every((pair) => p[pair.medial] && p[pair.lateral])) return null;
  const [prox, dist, middle] = pairs.map((pair) =>
    mid(p[pair.medial]!, p[pair.lateral]!),
  );
  return fitThreeShaftCenters(prox, middle, dist);
}

export function fitThreeShaftCenters(
  prox: Point,
  middle: Point,
  dist: Point,
): { prox: Point; dist: Point } | null {
  if (
    ![prox, middle, dist].every(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
    )
  )
    return null;
  const forward = axis(prox, dist);
  if (!forward) return null;
  const position = dot(sub(middle, prox), forward);
  if (position <= 1e-6 || position >= norm(sub(dist, prox)) - 1e-6) return null;
  const center = mul(add(add(prox, dist), middle), 1 / 3);
  const offsets = [prox, dist, middle].map((point) => sub(point, center));
  const xx = offsets.reduce((sum, p) => sum + p.x * p.x, 0);
  const yy = offsets.reduce((sum, p) => sum + p.y * p.y, 0);
  const xy = offsets.reduce((sum, p) => sum + p.x * p.y, 0);
  if (Math.hypot(xx - yy, 2 * xy) < 1e-6) return null;
  const theta = Math.atan2(2 * xy, xx - yy) / 2;
  let direction = { x: Math.cos(theta), y: Math.sin(theta) };
  if (dot(direction, forward) < 0) direction = mul(direction, -1);
  const project = (point: Point) =>
    add(center, mul(direction, dot(sub(point, center), direction)));
  return { prox: project(prox), dist: project(dist) };
}

export type ShaftSource = "cortex" | "mixed" | "manual" | "none";
/** Where the anatomical axis came from. Cortex points are never invented from saved midpoints. */
export function shaftSource(p: Landmarks, bone: Bone): ShaftSource {
  const pairs = SHAFT_PAIRS.filter((s) => s.bone === bone);
  if (!pairs.every((s) => p[s.mid])) return "none";
  const measured = pairs.filter((s) => p[s.medial] && p[s.lateral]).length;
  return measured === 2 ? "cortex" : measured === 1 ? "mixed" : "manual";
}
export type ShaftIssue =
  | "too-close"
  | "short"
  | "oblique"
  | "swapped"
  | "middle-level";
/** Quality checks on the cortex pairs; they warn and never move a landmark. */
export function shaftIssues(
  p: Landmarks,
  bone: Bone,
  medialLeft: boolean,
  threeLevels = false,
): ShaftIssue[] {
  const pairs = (threeLevels ? ALL_SHAFT_PAIRS : SHAFT_PAIRS).filter(
    (s) => s.bone === bone && p[s.medial] && p[s.lateral],
  );
  const [prox, dist] = SHAFT_PAIRS.filter((s) => s.bone === bone).map(
    (s) => p[s.mid],
  );
  if (!pairs.length || !prox || !dist) return [];
  const widths = pairs.map((s) => norm(sub(p[s.lateral]!, p[s.medial]!)));
  const width = widths.reduce((a, b) => a + b, 0) / widths.length;
  const length = norm(sub(dist, prox)),
    shaft = axis(prox, dist);
  if (!shaft || length < width * 0.25) return ["too-close"];
  const issues: ShaftIssue[] = length < width ? ["short"] : [];
  if (threeLevels && pairs.length === 3 && !threeCortexAxis(p, bone))
    issues.push("middle-level");
  const lateral = rotate(shaft, medialLeft ? -90 : 90);
  const spans = pairs.map((s) => sub(p[s.lateral]!, p[s.medial]!));
  if (spans.some((v) => dot(v, lateral) <= 0)) issues.push("swapped");
  else if (spans.some((v) => (angle(v, lateral) ?? 90) > 15))
    issues.push("oblique");
  return issues;
}
/** Local relations that a short AP can support. aTFA + = valgus; JLCA + = opens laterally. */
export function boneRelations(p: Landmarks, medialLeft: boolean) {
  const sign = medialLeft ? -1 : 1;
  const f = axis(p.fProx, p.fDist),
    t = axis(p.tProx, p.tDist);
  const fj = axis(p.fMed, p.fLat),
    tj = axis(p.tMed, p.tLat);
  const atfa = f && t ? signedAngle(f, t) : null,
    jlca = fj && tj ? signedAngle(tj, fj) : null;
  return {
    atfa: atfa === null ? null : atfa * sign,
    jlca: jlca === null ? null : jlca * sign,
  };
}
/** Region between the observed joint segment and the inward cutting plane.
 * Negative depth is outside that region; clip at the plane intersection.
 * This is a 2D projected strip, not segmented bone volume.
 */
export function resectionRegion(
  med: Point,
  lat: Point,
  through: Point,
  normal: Point,
): Point[] {
  const n = unit(normal);
  if (
    !n ||
    ![med, lat, through].every(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
    )
  )
    return [];
  const m = dot(sub(through, med), n),
    l = dot(sub(through, lat), n);
  if (m <= 0 && l <= 0) return [];
  let start = med,
    end = lat;
  if (m < 0 || l < 0) {
    const crossing = add(med, mul(sub(lat, med), m / (m - l)));
    if (m < 0) start = crossing;
    else end = crossing;
  }
  const project = (p: Point) =>
    add(p, mul(n, Math.max(0, dot(sub(through, p), n))));
  const polygon = [start, end, project(end), project(start)];
  const area = polygon.reduce(
    (sum, p, i) =>
      sum + cross(sub(p, start), sub(polygon[(i + 1) % polygon.length], start)),
    0,
  );
  return Math.abs(area) > 1e-6 ? polygon : [];
}

export type CutPlan = {
  targetAnatomical: number;
  targetMechanical: number | null;
  guideSigned: number;
  change: number;
  direction: Point;
  normal: Point;
  through: Point | null;
  medialMm: number | null;
  lateralMm: number | null;
  differenceMm: number | null;
  widthMm: number | null;
  medProjection: Point | null;
  latProjection: Point | null;
  offsetSource: "measured" | "assumed" | "none";
};
/**
 * Pure 2D projection, not a clinically validated cutting prescription.
 * offset = mechanical angle minus anatomical angle, signed.
 * A target mechanical angle may be converted only when the offset exists.
 * When mm/pixel is absent, line represents direction only (no depth).
 */
export function planCut(
  m: BoneMeasurement,
  bone: Bone,
  medialLeft: boolean,
  options: {
    targetKind: "anatomical" | "mechanical";
    targetAngle: number;
    assumedOffset: number | null;
    mmPerPixel: number | null;
    reference: ReferenceSide;
    depthMm: number | null;
  },
): CutPlan | null {
  const {
    targetKind,
    targetAngle,
    assumedOffset,
    mmPerPixel,
    reference,
    depthMm,
  } = options;
  if (!Number.isFinite(targetAngle) || targetAngle < 45 || targetAngle > 135)
    return null;
  const offset = m.mechanicalOffset ?? assumedOffset;
  const offsetSource =
    m.mechanicalOffset !== null
      ? "measured"
      : assumedOffset !== null
        ? "assumed"
        : "none";
  if (targetKind === "mechanical" && offset === null) return null;
  const targetAnatomical =
    targetKind === "mechanical" ? targetAngle - offset! : targetAngle;
  if (targetAnatomical < 45 || targetAnatomical > 135) return null;
  const targetMechanical = offset === null ? null : targetAnatomical + offset;
  const lateralSign = medialLeft ? 1 : -1;
  // Rotation of proximal femoral or distal tibial ray toward its angle-defining side.
  const jointDir = rotate(m.axis, lateralSign * targetAnatomical);
  // Inward normal points toward proximal femur or distal tibial shaft.
  let normal = rotate(jointDir, 90);
  if (dot(normal, m.axis) < 0) normal = mul(normal, -1);
  const direction = bone === "femur" ? jointDir : mul(jointDir, -1);
  const validScale =
    mmPerPixel !== null && Number.isFinite(mmPerPixel) && mmPerPixel > 0;
  const referencePoint = reference === "medial" ? m.med : m.lat;
  const through =
    validScale && depthMm !== null && Number.isFinite(depthMm) && depthMm >= 0
      ? add(referencePoint, mul(normal, depthMm / mmPerPixel!))
      : null;
  const signedDistance = (point: Point) =>
    through ? dot(sub(through, point), normal) : null;
  const dm = signedDistance(m.med),
    dl = signedDistance(m.lat);
  const medialMm = dm === null ? null : dm * mmPerPixel!;
  const lateralMm = dl === null ? null : dl * mmPerPixel!;
  return {
    targetAnatomical,
    targetMechanical,
    guideSigned: 90 - targetAnatomical,
    change: targetAnatomical - m.anatomicalAngle,
    direction,
    normal,
    through,
    medialMm,
    lateralMm,
    differenceMm:
      medialMm !== null && lateralMm !== null ? lateralMm - medialMm : null,
    widthMm: validScale ? norm(sub(m.lat, m.med)) * mmPerPixel! : null,
    medProjection: dm === null ? null : add(m.med, mul(normal, dm)),
    latProjection: dl === null ? null : add(m.lat, mul(normal, dl)),
    offsetSource,
  };
}

import { anatomyColors, resectionColors, fitThreeShaftCenters } from "../coronalPlanner/geometry.ts";
import { redistribute } from "./angularRedistribution.ts";
import { advise, personaTechnique, alignmentLiterature } from "./alignmentBounds.ts";
export const profile = personaTechnique;

export function withResectionReference(plan) {
  if (!plan || plan.profile === profile.id) return plan;
  // Existing plans retain selected angles, depths, landmarks and scenarios.
  // Replace the old reference and its preset list only.
  return { ...plan, profile: profile.id, instrument: profile.instrument };
}
export function withResectionDisplay(plan) {
  if (!plan) return plan;
  const needsDisplay = typeof plan.showResectionBand !== "boolean";
  const needsColor = (plan.resectionColorVersion ?? 0) < 2;
  if (!needsDisplay && !needsColor) return plan;
  const next = { ...plan, showResectionBand: plan.showResectionBand ?? true, resectionColorVersion: 2 };
  for (const name of bones) {
    const bone=plan[name];
    if(!bone?.layers)continue;
    const layers={...bone.layers};
    if(needsDisplay && layers.Distances)layers.Distances={...layers.Distances,visible:true};
    if (needsColor) {
      const palette = anatomyColors[name];
      const defaults = {
        Axis: ["#38bdf8", palette.axis],
        Reference: ["#38bdf8", palette.reference],
        Joint: ["#ef4444", palette.joint],
        Guide: ["#eab308", palette.guide],
      };
      for (const [key, [oldColor, color]] of Object.entries(defaults)) {
        if (layers[key]?.color?.toLowerCase() === oldColor)
          layers[key] = { ...layers[key], color };
      }
      if (!plan.resectionColorVersion && layers.Cut && ["#22c55e", "#4ade80"].includes(layers.Cut.color.toLowerCase()))
        layers.Cut = { ...layers.Cut, color: resectionColors[name] };
    }
    next[name]={...bone,layers};
  }
  return next;
}
export const bones = ["femur", "tibia"];
export const add = (a, b, k = 1) => ({ x: a.x + k * b.x, y: a.y + k * b.y });
export const sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const mid = (a, b) => add(a, sub(b, a), 0.5);
export function unit(v) {
  const n = Math.hypot(v.x, v.y);
  return Number.isFinite(n) && n > 1e-7 ? { x: v.x / n, y: v.y / n } : null;
}
const rad = Math.PI / 180;
export function rotate(v, degrees) {
  const a = degrees * rad;
  return {
    x: v.x * Math.cos(a) - v.y * Math.sin(a),
    y: v.y * Math.cos(a) + v.x * Math.sin(a),
  };
}
/** Editable cortex diameters placed around the existing axis.
 * Initially these are placement guides and require anatomical confirmation. */
export function startCortexAxis(b, left, levels = 3) {
  if (![2,3].includes(levels) || b.axisCortex?.length === levels) return b;
  if ([2,3].includes(b.axisCortex?.length)) {
    const first = b.axisCortex[0], last = b.axisCortex.at(-1);
    const pair = {medial:mid(first.medial,last.medial),lateral:mid(first.lateral,last.lateral)};
    return updateCortexAxis(b,levels === 2 ? [first,last] : [first,pair,last]);
  }
  const axis = unit(sub(b.b,b.a));
  if (!axis) return b;
  const transverse = rotate(axis,left ? -90 : 90);
  const halfWidth = Math.max(4, Math.min(Math.hypot(b.l.x-b.m.x,b.l.y-b.m.y)*0.25,Math.hypot(b.b.x-b.a.x,b.b.y-b.a.y)*0.23));
  const centers = levels === 2 ? [b.a,b.b] : [b.a,mid(b.a,b.b),b.b];
  const axisCortex = centers.map(center => ({
    medial:add(center,transverse,-halfWidth),
    lateral:add(center,transverse,halfWidth),
  }));
  return { ...b, axisCortex };
}

function updateCortexAxis(b, pairs) {
  if (![2,3].includes(pairs.length) || pairs.some(pair => !unit(sub(pair.lateral,pair.medial)))) return b;
  const centers = pairs.map(pair => mid(pair.medial,pair.lateral));
  const fitted = pairs.length === 3
    ? fitThreeShaftCenters(centers[0],centers[1],centers[2])
    : unit(sub(centers[1],centers[0])) && {prox:centers[0],dist:centers[1]};
  if (!fitted) return b;
  return { ...b, axisCortex:pairs, a:fitted.prox, b:fitted.dist };
}

export function initialPlan(w, h, left, long) {
  const x = w / 2,
    r = Math.min(w, h) * (long ? 0.105 : 0.22) * (left ? 1 : -1);
  const plan = {
    left,
    long,
    confirmed: false,
    compare: false,
    showResectionBand: true,
    resectionColorVersion: 2,
    angularRedistribution: { mode: "off" },
    scenarios: {},
    profile: profile.id,
    instrument: profile.instrument,
  };
  for (const name of bones) {
    const f = name === "femur",
      y = h * (f ? 0.465 : 0.535);
    plan[name] = {
      a: { x, y: h * (f ? 0.18 : 0.61) },
      b: { x, y: h * (f ? 0.39 : 0.82) },
      m: { x: x - r, y },
      l: { x: x + r, y },
      angle: f ? 5 : 0,
      depth: profile.defaultDepth,
      ref: f ? "m" : "l",
      shift: 0,
      offset: 0,
      follow: true,
      fixed: null,
      // Reading label offset, in image coordinates so it rides zoom and pan.
      tag: { x: 0, y: 0 },
      entry: { x, y },
      tip: { x, y: h * (f ? 0.22 : 0.78) },
      layers: Object.fromEntries(
        Object.entries({
          Axis: anatomyColors[name].axis,
          Reference: anatomyColors[name].reference,
          Joint: anatomyColors[name].joint,
          Guide: anatomyColors[name].guide,
          Cut: resectionColors[name],
          Distances: "#A855F7",
        }).map(([k, color]) => [
          k,
          { color, visible: true, locked: false },
        ]),
      ),
    };
  }
  return plan;
}
export function translate(b, pixels) {
  const d = unit(sub(b.b, b.a));
  if (!d) return b;
  return {
    ...b,
    m: add(b.m, d, pixels),
    l: add(b.l, d, pixels),
    shift: b.shift + pixels,
  };
}
export function reshape(b, degrees, factor = 1) {
  const c = mid(b.m, b.l),
    v = rotate(sub(b.l, c), degrees);
  return { ...b, m: add(c, v, -factor), l: add(c, v, factor) };
}
export function solve(b, f, left, scale) {
  if (
    !b ||
    ![b.a, b.b, b.m, b.l, ...(b.follow ? [] : [b.entry, b.tip])].every(
      (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y),
    ) ||
    !["m", "l"].includes(b.ref) ||
    ![b.depth, b.offset].every(Number.isFinite)
  )
    return null;
  const d = unit(sub(b.b, b.a)),
    j = unit(sub(b.l, b.m)),
    g = b.follow ? d : unit(f ? sub(b.entry, b.tip) : sub(b.tip, b.entry));
  if (!d || !j || !g || !Number.isFinite(b.angle)) return null;
  // In image coordinates Y increases distally. Handedness changes the transverse ray only.
  const s = left ? 1 : -1,
    t = { x: s * d.y, y: -s * d.x };
  const angle = (v) => 90 + Math.atan2(dot(v, d), dot(v, t)) / rad;
  const cut = b.frozen
    ? unit(b.frozen.cut)
    : rotate({ x: s * g.y, y: -s * g.x }, -s * b.angle);
  if (!cut) return null;
  // Positive depth points proximally for the femur, distally for the tibia.
  const normal = rotate(cut, s * (f ? -90 : 90));
  if (dot(t, j) <= 1e-7 || dot(t, cut) <= 1e-7) return null;
  const actual = angle(j),
    target = angle(cut);
  const calibrated = Number.isFinite(scale) && scale > 0;
  const origin =
    b.frozen?.origin ||
    add(
      b.fixed || add(b[b.ref], normal, calibrated ? b.depth / scale : 0),
      (b.fixed && b.offsetDirection) || normal,
      b.offset,
    );
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return null;
  const discrepancy = Math.atan2(dot(g, t), dot(g, d)) / rad;
  const result = {
    guide: b.frozen ? 90 - target - discrepancy : b.angle,
    width: calibrated ? dot(sub(b.l, b.m), t) * scale : null,
    status: calibrated ? "valid" : "uncalibrated",
    d,
    t,
    g,
    cut,
    normal,
    origin,
    actual,
    target,
    change: target - actual,
    discrepancy,
    m: null,
    l: null,
    diff: null,
  };
  if (calibrated) {
    for (const k of ["m", "l"])
      result[k] = dot(sub(origin, b[k]), normal) * scale;
    result.diff = result.m - result.l;
    if (result.m < 0 || result.l < 0) result.status = "plane-misses-landmark";
  }
  return result;
}
export function moveHandle(b, key, delta, normal, handle) {
  if (b.frozen && ["plane", "plane-angle", "tip", "entry", "guide-center"].includes(key)) return b;
  if (key === "axis") {
    if (b.layers?.Axis?.locked) return b;
    if ([2,3].includes(b.axisCortex?.length))
      return updateCortexAxis(b,b.axisCortex.map(pair => ({medial:add(pair.medial,delta),lateral:add(pair.lateral,delta)})));
    return { ...b, a: add(b.a, delta), b: add(b.b, delta) };
  }
  if (key.startsWith("cortex-")) {
    if (b.layers?.Axis?.locked || ![2,3].includes(b.axisCortex?.length)) return b;
    const [,index,part] = key.split("-");
    if (!["medial","lateral","center"].includes(part)) return b;
    const pairs = b.axisCortex.map((pair,i) => i !== Number(index) ? pair : {
      medial:part === "lateral" ? pair.medial : add(pair.medial,delta),
      lateral:part === "medial" ? pair.lateral : add(pair.lateral,delta),
    });
    return updateCortexAxis(b,pairs);
  }
  if ([2,3].includes(b.axisCortex?.length) && ["a","b"].includes(key)) return b;
  if(key==="plane-angle"){
    if(!handle?.pivot||!handle.imagePoint||b.layers?.Cut?.locked||b.layers?.Guide?.locked)return b;
    const ray=sub(handle.imagePoint,handle.pivot), moved=add(ray,delta);
    if(!unit(ray)||!unit(moved))return b;
    const rotation=Math.atan2(ray.x*moved.y-ray.y*moved.x,dot(ray,moved))/rad;
    const discrepancy=Number.isFinite(handle.discrepancy)?handle.discrepancy:0;
    const low=Math.max(-89,-89-discrepancy),high=Math.min(89,89-discrepancy);
    return {...b,angle:Math.max(low,Math.min(high,b.angle-(handle.left?1:-1)*rotation))};
  }
  if (key === "plane") {
    // A plane drag changes the offset, never a landmark named "plane".
    const direction = b.offsetDirection || normal;
    if (!Number.isFinite(direction?.x) || !Number.isFinite(direction?.y))
      return b;
    return { ...b, offset: b.offset + dot(delta, direction) };
  }
  if (key === "center") {
    const d = unit(sub(b.b, b.a));
    return d ? translate(b, dot(d, delta)) : b;
  }
  if (key === "entry" || key === "guide-center")
    return { ...b, entry: add(b.entry, delta), tip: add(b.tip, delta) };
  // Moving the reading never moves the anatomy it describes.
  if (key === "tag") return { ...b, tag: add(b.tag || { x: 0, y: 0 }, delta) };
  if (!["a", "b", "m", "l", "tip"].includes(key) || !b[key]) return b;
  return { ...b, [key]: add(b[key], delta) };
}
export const fmt = (n, signed = false) =>
  Number.isFinite(n)
    ? Math.abs(n) < 1e-9
      ? "0.0"
      : (signed && n > 0 ? "+" : "") + n.toFixed(1)
    : "—";
// Positive femoral deviation means valgus but positive tibial deviation means
// varus, so a bare sign is ambiguous across bones. Spell the direction out.
export const deviationWord = (n, f) =>
  Math.abs(n) < 1e-8 ? "netral" : n > 0 === f ? "valgus" : "varus";
export const deviationText = (n, f) =>
  Number.isFinite(n) ? fmt(Math.abs(n)) + "° " + deviationWord(n, f) : "—";
export function summary(name, r) {
  return (
    (name === "femur" ? "aLDFA " : "aMPTA ") +
    (r
      ? fmt(r.actual) +
        "° → " +
        fmt(r.target) +
        "° (" +
        fmt(r.change, true) +
        "°)" +
        (r.m == null ? "" : " • M " + fmt(r.m) + " / L " + fmt(r.l) + " mm")
      : "Periksa titik anatomi")
  );
}
export function scenario(plan, slot) {
  const saved = plan.scenarios[slot];
  if (saved?.snapshot) return { ...plan, ...saved.snapshot };
  const p = { ...plan };
  for (const name of bones)
    p[name] = { ...plan[name], ...plan.scenarios[slot]?.[name] };
  return p;
}
export function settings(b) {
  const { angle, depth, ref, follow, tip, entry, fixed, offset } = b;
  return {
    angle,
    depth,
    ref,
    follow,
    tip,
    entry,
    fixed,
    offset,
    frozen: b.frozen || null,
    offsetDirection: b.offsetDirection || null,
  };
}

export function positionMode(b) {
  return b.frozen ? "plane" : b.fixed ? "fixed" : "anchor";
}
export function position(b, r, mode) {
  const reset = {
    ...b,
    offset: 0,
    fixed: null,
    frozen: null,
    offsetDirection: null,
  };
  if (mode === "anchor" || !r) return reset;
  // Capture the projection of the joint midpoint, not the reference endpoint.
  const c = mid(b.m, b.l);
  const pivot = add(c, r.normal, dot(sub(r.origin, c), r.normal));
  return {
    ...reset,
    fixed: pivot,
    offsetDirection: r.normal,
    frozen: mode === "plane" ? { origin: pivot, cut: r.cut } : null,
  };
}
export function projectLandmark(point, plane) {
  return add(point, plane.normal, dot(sub(plane.origin, point), plane.normal));
}
export function startMode(mode, manual) {
  if (mode === "fixed-transfer") return { mode, deltaDeg: 0 };
  if (mode === "residual-tibial-target" && manual.femur && manual.tibia)
    return {
      mode,
      targetTibialVarusDeg: 90 - manual.tibia.actual,
      independentFemoralDeg: 90 - manual.femur.target,
      transferToFemur: false,
    };
  return { mode: "off" };
}
export function calculate(plan, scale) {
  const manual = {},
    candidate = {},
    inputs = {};
  for (const name of bones)
    manual[name] = solve(
      plan[name],
      name === "femur",
      plan.left,
      plan.needsReview ? null : scale,
    );
  const config = (!plan.needsReview && plan.angularRedistribution) || {
    mode: "off",
  };
  const angles =
    manual.femur && manual.tibia
      ? redistribute(90 - manual.femur.actual, 90 - manual.tibia.actual, config)
      : null;
  const errors = [];
  if (!manual.femur || !manual.tibia)
    errors.push("Periksa titik anatomi dan sumbu pemandu.");
  else if (config.mode !== "off" && !angles)
    errors.push("Sudut kandidat tidak valid. Periksa nilai masukan.");
  if (angles)
    for (const name of bones) {
      const b = plan[name],
        r = manual[name],
        f = name === "femur";
      const angle = angles[name] - r.discrepancy;
      if (b.frozen && Math.abs(90 - r.target - angles[name]) > 1e-7) {
        errors.push(
          (f ? "Femur" : "Tibia") +
            " terkunci. Pilih kunci titik putar untuk membandingkan sudut.",
        );
        continue;
      }
      // A translated level is shared by both planes even when their normals differ.
      inputs[name] = {
        ...b,
        angle,
        ...(b.fixed ? { fixed: r.origin, offset: 0 } : {}),
      };
      candidate[name] = solve(inputs[name], f, plan.left, scale);
      if (!candidate[name])
        errors.push("Bidang kandidat tidak dapat dibentuk.");
    }
  return { manual, candidate, angles, inputs, errors, config };
}
export function saveComparison(plan, scale, useCandidate) {
  const { manual, candidate, config } = calculate(plan, scale);
  const selected = useCandidate ? candidate : manual;
  if (plan.needsReview || !selected.femur || !selected.tibia) return null;
  const snapshot = { left: plan.left, long: plan.long };
  for (const n of bones) snapshot[n] = { ...plan[n] };
  return {
    snapshot,
    config: useCandidate ? config : { mode: "off" },
    kind: useCandidate ? "candidate" : "manual",
    frame: "local-anatomical",
    scale: scale || null,
  };
}
export function comparison(plan, slot, scale) {
  const saved = plan.scenarios[slot],
    p = scenario(plan, slot);
  const result = calculate(
    { ...p, angularRedistribution: saved.config || { mode: "off" } },
    saved.snapshot ? saved.scale : scale,
  );
  return saved.kind === "candidate" ? result.candidate : result.manual;
}

export const modes = {
  off: "Manual",
  "fixed-transfer": "Transfer tetap",
  "residual-tibial-target": "Target sisa tibia",
};
export const positions = {
  anchor: "Ikuti acuan",
  fixed: "Kunci titik putar",
  plane: "Kunci seluruh bidang",
};
export const notice =
  "Simulasi edukasi eksperimental, tanpa rekomendasi klinis. Target 3° berbeda dari koreksi 3°. AP lutut tidak menentukan VCA aktual atau HKA mekanis.";
export function guideStatus(p, n, r) {
  if (!r) return "Tidak tersedia";
  // Only the femoral valgus block has angle presets. The tibial profile lists
  // stylus depths, so a tibial angle is never "outside" a preset that exists.
  if (n !== "femur") return "Tibia tidak punya preset sudut";
  const preset = (withResectionReference(p).instrument?.valgus || profile.instrument.valgus)
    .find((a) => Math.abs(a - r.guide) < 0.05);
  return preset === undefined
    ? "Setelan manual " + fmt(r.guide) + "° · di luar preset simulasi"
    : "Sesuai preset simulasi " + fmt(preset) + "°";
}
export function report(plan, scale, side, flip) {
  plan = withResectionReference(plan);
  const { manual, candidate, config, angles, errors } = calculate(plan, scale);
  const warnings = [...errors];
  const cut = (set, name) => (set[name] ? 90 - set[name].target : null);
  const advice = advise({
    long: plan.long === true,
    measuredTibia: manual.tibia ? 90 - manual.tibia.actual : null,
    manual: { femur: cut(manual, "femur"), tibia: cut(manual, "tibia") },
    candidate: {
      femur: cut(candidate, "femur"),
      tibia: cut(candidate, "tibia"),
    },
    transferDelta: angles ? angles.delta : null,
  });
  if (plan.needsReview)
    warnings.push("Konfirmasi titik anatomi sebelum simulasi.");
  const lines = [
    "Zakzav · Reseksi tulang v4 · " +
      side +
      " · " +
      (plan.long ? "AP tungkai penuh" : "AP lutut"),
    "Anatomi lokal · " +
      modes[config.mode] +
      " · " +
      (scale > 0 && Number.isFinite(scale)
        ? "Terkalibrasi"
        : "Belum dikalibrasi"),
    notice,
  ];
  for (const name of bones) {
    const b = plan[name],
      r = manual[name];
    lines.push(
      name +
        " · " +
        (name === "femur" ? "aLDFA" : "aMPTA") +
        " awal " +
        fmt(r?.actual) +
        "° · " +
        positions[positionMode(b)] +
        " · " +
        b.ref.toUpperCase() +
        (b.fixed ? "" : " · asumsi " + fmt(b.depth) + " mm"),
    );
    for (const [label, q] of [
      ["Manual", r],
      ["Kandidat", candidate[name]],
    ]) {
      if (!q) continue;
      lines.push(
        label +
          " · " +
          fmt(q.target) +
          "° · pemandu " +
          fmt(q.guide, true) +
          "° (" +
          guideStatus(plan, name, q) +
          ")" +
          (q.m == null ? "" : " · M " + fmt(q.m) + " / L " + fmt(q.l) + " mm"),
      );
      for (const k of ["m", "l"])
        if (q[k] < 0)
          warnings.push(
            label +
              " " +
              name +
              " " +
              k.toUpperCase() +
              " negatif, bidang belum mencapai titik.",
          );
    }
  }
  if (angles)
    lines.push(
      "Koreksi " +
        fmt(angles.delta, true) +
        "° · Sisa T " +
        fmt(angles.tibia, true) +
        "°",
    );
  return {
    schema: "zakzav.bone-resection/4",
    frame: "local-anatomical",
    provenance: "image-geometry",
    techniqueReference: { id: profile.id, source: profile.source, url: profile.url },
    alignmentReferences: alignmentLiterature,
    side,
    flip,
    mmPerPixel: Number.isFinite(scale) && scale > 0 ? scale : null,
    inputs: plan,
    comparisons: Object.fromEntries(
      Object.keys(plan.scenarios).map((slot) => [
        slot,
        comparison(plan, slot, scale),
      ]),
    ),
    manual,
    candidate,
    angles,
    config,
    warnings,
    advice,
    notice,
    summary: [
      ...lines,
      ...warnings,
      ...advice.map((a) => a.text + " (" + a.source + (a.sourceUrl ? " · " + a.sourceUrl : "") + ")"),
    ].join("\n"),
  };
}

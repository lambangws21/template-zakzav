import { loadModel, renderCup, transformPoint } from "./projection.js";

export const tka3DItemId = "zakzav-tka-model-set";
export const tkaFemurSizes = [1, 2, 3, 4, 5, 6];
export const tkaTibiaSizes = [1, 2, 3, 4, 5];
export const tkaInsertThicknesses = [9, 11, 13, 15];
export const normmedTrayThicknessMm = 3;
export const normmedReferencePoses = [
  { id: "extension", label: "Extension", gapMm: 19 },
  { id: "mid-flexion", label: "Mid-flexion", gapMm: 18 },
  { id: "flexion", label: "Flexion", gapMm: 19 },
];
export const normmedResectionReference = [
  ["Distal cut", 9],
  ["Posterior condyle", 9],
  ["Anterior chamfer", 8],
  ["Posterior chamfer", 8],
];

export const tkaModelOrientationAxes = [
  { key: "axial", label: "Rotasi aksial", min: -60, max: 60, offset: -60, inset: 0 },
  { key: "tilt", label: "Kemiringan", min: -30, max: 30, offset: 135, inset: 20 },
];

export const tkaComponentOrientationAxes = [
  { label: "Femoral", axes: [
    { key: "femurAxial", label: "Rotasi aksial Femoral", min: -45, max: 45 },
    { key: "femurTilt", label: "Kemiringan sagital Femoral", min: -30, max: 30 },
    { key: "femurCoronalTilt", label: "Kemiringan koronal Femoral", min: -30, max: 30 },
  ] },
  { label: "Tibia + Insert", axes: [
    { key: "tibiaAxial", label: "Rotasi aksial Tibia", min: -45, max: 45 },
    { key: "tibiaTilt", label: "Kemiringan sagital Tibia", min: -30, max: 30 },
    { key: "tibiaCoronalTilt", label: "Kemiringan koronal Tibia", min: -30, max: 30 },
  ] },
];

export const tkaModelSpacingAxes = [
  { key: "insertLiftMm", label: "Jarak Insert–Tibia", min: 0, max: 8 },
  { key: "femurOffsetMm", label: "Offset Femur–Insert", min: -8, max: 12 },
];

function normalizeSliderValue(config, axis) {
  const value = config[axis.key];
  return Number.isFinite(value) ? Math.min(axis.max, Math.max(axis.min, Math.round(value))) : 0;
}

export function normalizeTkaModelConfig(config = {}) {
  return {
    side: config.side === "right" ? "right" : "left",
    femur: tkaFemurSizes.includes(config.femur) ? config.femur : 3,
    tibia: tkaTibiaSizes.includes(config.tibia) ? config.tibia : 3,
    insert: tkaInsertThicknesses.includes(config.insert) ? config.insert : 9,
    view: config.view === "lateral" ? "lateral" : "ap",
    referencePose: normmedReferencePoses.find(({ id }) => id === config.referencePose)?.id ?? "manual",
    axial: normalizeSliderValue(config, tkaModelOrientationAxes[0]),
    tilt: normalizeSliderValue(config, tkaModelOrientationAxes[1]),
    insertLiftMm: normalizeSliderValue(config, tkaModelSpacingAxes[0]),
    femurOffsetMm: normalizeSliderValue(config, tkaModelSpacingAxes[1]),
    ...Object.fromEntries(tkaComponentOrientationAxes.flatMap(({ axes }) =>
      axes.map((axis) => [axis.key, normalizeSliderValue(config, axis)]))),
  };
}

export function getNormmedPlacement(config) {
  const pose = normmedReferencePoses.find(({ id }) => id === config.referencePose);
  const stackMm = normmedTrayThicknessMm + config.insert;
  return {
    stackMm,
    gapMm: pose?.gapMm,
    adjustedGapMm: pose ? pose.gapMm + config.insertLiftMm + config.femurOffsetMm : null,
  };
}

export function tkaModelName(config) {
  return `TKA 3D · ${config.side === "right" ? "Kanan" : "Kiri"} · Femur F${config.femur} · Tibia/Insert T${config.tibia} · ${config.insert} mm`;
}

const upperEdgeCache = new WeakMap();
function upperEdge(model) {
  if (upperEdgeCache.has(model)) return upperEdgeCache.get(model);
  let top = -Infinity;
  for (const part of model) {
    for (let i = 1; i < part.pos.length; i += 3) top = Math.max(top, part.pos[i]);
  }
  upperEdgeCache.set(model, top * 1000);
  return top * 1000;
}

function orientationMatrix(axial, tilt) {
  const yaw = axial * Math.PI / 180;
  const pitch = tilt * Math.PI / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [cy, sy * sp, -sy * cp, 0, cp, sp, sy, -cy * sp, cy * cp];
}

function composeRotation(parent, child) {
  return [0, 3, 6].flatMap((column) => transformPoint(parent, child.slice(column, column + 3)));
}

function componentRotation(axial, sagittalTilt, coronalTilt) {
  const angle = coronalTilt * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const coronal = [cosine, sine, 0, -sine, cosine, 0, 0, 0, 1];
  return composeRotation(coronal, orientationMatrix(axial, sagittalTilt));
}

export async function projectTkaModelAssembly(canvas, values, pixelsPerMm) {
  const config = normalizeTkaModelConfig(values);
  const side = config.side === "left" ? "L" : "R";
  const stem = "/models/tka-models";
  const pad = (value) => String(value).padStart(2, "0");
  const [femur, tibia, insert] = await Promise.all([
    loadModel(`${stem}/femur-PS-${side}-${pad(config.femur)}.glb`),
    loadModel(`${stem}/tibia-${side}-T${config.tibia}.glb`),
    loadModel(`${stem}/insert-PS-${side}-T${config.tibia}-${pad(config.insert)}mm.glb`),
  ]);
  const flexion = Number.isFinite(values.motionFlexion) ? Math.min(120, Math.max(0, values.motionFlexion)) : 0;
  const viewAxial = values.motionFlexion != null || config.view === "lateral" ? 90 : 0;
  const rotation = orientationMatrix(viewAxial + config.axial, config.tilt);
  const tibiaRotation = composeRotation(rotation,
    componentRotation(config.tibiaAxial, config.tibiaTilt, config.tibiaCoronalTilt));
  const flexionRotation = orientationMatrix(0, -flexion);
  const femurRotation = composeRotation(rotation, composeRotation(flexionRotation,
    componentRotation(config.femurAxial, config.femurTilt, config.femurCoronalTilt)));
  const insertLift = config.insertLiftMm;
  const reference = getNormmedPlacement(config);
  // The GLBs share the tray seating datum at y=0. The nominal tray underside is 3 mm below it.
  const femurDatum = reference.gapMm == null ? upperEdge(insert) : reference.gapMm - normmedTrayThicknessMm;
  const femurHeight = femurDatum + insertLift + config.femurOffsetMm;
  // The visual hinge is estimated from the femoral model height.
  const hingeHeight = upperEdge(femur) * 0.4;
  const hingeOffset = transformPoint(flexionRotation, [0, -hingeHeight, 0]);
  const femurOffset = transformPoint(rotation, [hingeOffset[0], femurHeight + hingeHeight + hingeOffset[1], hingeOffset[2]]);
  const scene = [
    { model: tibia, rotation: tibiaRotation, offset: [0, 0, 0] },
    { model: insert, rotation: tibiaRotation, offset: transformPoint(tibiaRotation, [0, insertLift, 0]) },
    { model: femur, rotation: femurRotation, offset: femurOffset },
  ];
  const footprintMm = 180 + 2 * (insertLift + Math.max(0, config.femurOffsetMm));
  const edge = footprintMm * pixelsPerMm;
  renderCup(canvas, [], { mode: "3D", opacity: 1, inclination: 0, anteversion: 0 },
    { x: edge / 2, y: edge / 2 }, pixelsPerMm, edge, edge, null, [], scene);
  return footprintMm;
}

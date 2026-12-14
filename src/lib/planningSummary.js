import { formatPlanningValue, resolvePlanningRows } from "./planningWorkspace";
import { getCatalogComponentSizes, normalizeSizeValue } from "./preOpSizing.mjs";


export function buildPlanningSummary({ procedure, session, measurements, layers, implantItems, mmPerPixel, calibrationLabel }) {
  if ((procedure !== "hip" && procedure !== "tka") ||
      !["left", "right"].includes(session.side) || !Number.isFinite(mmPerPixel) || mmPerPixel <= 0) return null;

  const plan = (procedure === "hip" ? session.hipPlan : session.kneePlan) || {};
  const reference = plan.reference;
  const activeLayer = reference && layers.find((layer) => layer.id === reference.id);
  const coordinates = [activeLayer?.centerX, activeLayer?.centerY, reference?.x, reference?.y];
  const displacement = reference?.scale === mmPerPixel && coordinates.every(Number.isFinite)
    ? {
      name: activeLayer.name || "",
      horizontal: (activeLayer.centerX - reference.x) * mmPerPixel,
      vertical: (activeLayer.centerY - reference.y) * mmPerPixel,
    }
    : null;

  const procType = procedure === "hip" ? "tha" : "tka";
  const sizes = getCatalogComponentSizes(implantItems, procType);
  const sizeKeys = procType === "tha" ? ["cup", "stem"] : ["femoral", "tibial", "insert"];
  sizeKeys.forEach((key) => {
    if (plan[key] != null) sizes[key] = normalizeSizeValue(plan[key]);
  });

  return {
    side: session.side,
    sizes: Object.fromEntries(Object.entries(sizes).filter(([, value]) => value)),
    calibrationLabel,
    mmPerPixel,
    backup: String(plan.backup || "").trim(),
    displacement,
    measurements: resolvePlanningRows(procedure, session, measurements)
      .filter(({ value, initial }) => Number.isFinite(value) || Number.isFinite(initial))
      .map(({ key, unit, initial, value }) => ({ key, unit, initial, value })),
  };
}


export const PLANNING_COMPONENT_LABELS = {
  cup: "Cup", stem: "Stem", head: "Head", nativeHead: "Diameter kepala femur",
  femoral: "Femoral", tibial: "Tibial", insert: "Insert PE (mm)", patella: "Patella",
  primary: "Komponen", augment: "Augment",
};

export function planningSummaryLines(summary) {
  const { side, calibrationLabel, mmPerPixel, sizes, backup, displacement } = summary;
  const lines = [`Sisi ${side === "left" ? "kiri" : "kanan"} | ${calibrationLabel} | ${mmPerPixel.toFixed(3)} mm/px`];
  for (const [key, value] of Object.entries(sizes || {})) {
    lines.push(`${PLANNING_COMPONENT_LABELS[key] || key}: ${value}`);
  }
  if (backup) lines.push(`Ukuran cadangan: ${backup}`);
  if (displacement) {
    lines.push(`${displacement.name || "Layer implan"}: horizontal ${formatPlanningValue(displacement.horizontal, "mm")}, vertikal ${formatPlanningValue(displacement.vertical, "mm")} (kanan/bawah positif)`);
  }
  return lines;
}

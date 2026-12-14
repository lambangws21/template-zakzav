import type { CupConfig } from "./cupProjection";
import { screwLengths } from "../../public/tha-demo/projection.js";

// Historical radiographic reference: Lewinnek et al. (1978), PMID 641088.
export const cupApReference = { inclination: 40, anteversion: 15 };

export const leftCupPreset: CupConfig = {
  id: "zakzav-cup-v2-left-ha-50",
  mode: "3D",
  side: "left",
  size: 50,
  coating: "ha",
  liner: 20,
  ...cupApReference,
  lipRotation: 141,
  opacity: 1,
  screwLengthsMm: [0, 0, 0],
  screwPosition: "original",
  position: { x: 0, y: 0 },
  showLiner: true,
  explodedMm: 0,
};

export const leftCupPresetItem = {
  id: leftCupPreset.id,
  label: "Cup 3D kiri · Ø50 mm · HA · liner 20°",
  type: "cup",
  size: leftCupPreset.size,
};

export function normalizeLeftCupConfig(input?: Partial<CupConfig>): CupConfig {
  const values = input || {};
  const clamp = (value: number | undefined, fallback: number, min: number, max: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  return {
    ...leftCupPreset,
    mode: values.mode === "2D" || values.mode === "Hybrid" ? values.mode : leftCupPreset.mode,
    size: [46, 48, 50, 52, 54, 56, 58, 60, 62].includes(values.size) ? values.size : leftCupPreset.size,
    coating: values.coating === "porous" ? "porous" : leftCupPreset.coating,
    liner: [0, 10, 15, 20].includes(values.liner) ? values.liner : leftCupPreset.liner,
    inclination: clamp(values.inclination, leftCupPreset.inclination, 0, 90),
    anteversion: clamp(values.anteversion, leftCupPreset.anteversion, -45, 60),
    lipRotation: clamp(values.lipRotation, leftCupPreset.lipRotation, 0, 360),
    opacity: clamp(values.opacity, leftCupPreset.opacity, 0.1, 1),
    screwPosition: values.screwPosition === "superior" ? "superior" : "original",
    screwLengthsMm: [0, 1, 2].map((index) => {
      const length = Array.isArray(values.screwLengthsMm) ? values.screwLengthsMm[index] : 0;
      return screwLengths.includes(length) ? length : 0;
    }),
    showLiner: values.showLiner !== false,
    explodedMm: clamp(values.explodedMm, 0, 0, 35),
  };
}

export function getLeftCupImplant(config = leftCupPreset) {
  const coating = config.coating === "ha" ? "HA" : "Porous Ti";
  const liner = config.showLiner ? ` · liner ${config.liner}°` : "";
  const screws = config.screwLengthsMm?.filter(Boolean) ?? [];
  const screwLabel = screws.length ? ` · screw ${screws.join("/")} mm` : "";
  return {
    ...leftCupPresetItem,
    label: `Cup 3D kiri · Ø${config.size} mm · ${coating}${liner}${screwLabel}`,
    size: config.size,
  };
}

export async function renderLeftCupPreset(config = leftCupPreset, linerOnly = false) {
  if (!linerOnly && config.screwLengthsMm?.some(Boolean)) {
    const { loadModel, paths, renderCup, loadCupScrews } = await import("../../public/tha-demo/projection.js");
    const [shellPath, linerPath] = paths({ ...config, size: Math.min(config.size, 60) }, "/models/zakzav-cup");
    const [shell, liner, screws] = await Promise.all([
      loadModel(shellPath),
      loadModel(linerPath),
      loadCupScrews(config),
    ]);
    const footprintMm = Math.max(80 + 2 * config.explodedMm,
      config.size + 2 * (Math.max(...config.screwLengthsMm) + 4));
    const edge = footprintMm * 4;
    const canvas = document.createElement("canvas");
    renderCup(canvas, [shell, liner], config, { x: edge / 2, y: edge / 2 }, 4, edge, edge, null, screws);
    return { imageSrc: canvas.toDataURL("image/png"), footprintMm };
  }
  const { loadModel, paths, renderCup } = await import(
    "./cupProjection"
  );
  const [shell, liner] = await Promise.all(
    paths(config, "/models/zakzav-cup").map(loadModel),
  );
  const footprintMm = 80 + 2 * config.explodedMm;
  const pixelsPerMm = 4;
  const edge = Math.ceil(footprintMm * pixelsPerMm);
  const center = { x: edge / 2, y: edge / 2 };
  const canvas = document.createElement("canvas");
  renderCup(canvas, [linerOnly ? [] : shell, liner], config, center, edge / footprintMm, edge, edge);
  return { imageSrc: canvas.toDataURL("image/png"), footprintMm };
}

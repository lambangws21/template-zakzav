export function normalizeSizeValue(value) {
  return String(value ?? "").trim().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s*-\s*/g, "-");
}

export function parseSizeSelection(value) {
  const normalized = normalizeSizeValue(value).replace(/^size\s*/i, "");
  const range = normalized.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
  if (range) {
    const first = Number(range[1]);
    const second = Number(range[2]);
    if (second < first) return null;
    return { kind: "range", min: first, max: second, label: normalized };
  }
  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const number = Number(normalized);
    return { kind: "single", min: number, max: number, value: number, label: normalized };
  }
  return null;
}

export function getPrimarySizeSelection(caseData) {
  const proc = String(caseData?.procedure || "").toLowerCase();
  const key = proc.includes("knee") || proc.includes("tka") || proc.includes("tkr") || proc.includes("uka")
    ? "femoral"
    : proc.includes("hemi") ? "head"
      : proc.includes("tha") || proc.includes("thr") || proc.includes("hip") ? "cup"
        : "femoral";
  const structured = caseData?.preOpComponents?.[key];
  const direct = parseSizeSelection(structured);
  if (direct) return direct;

  const labels = key === "head" ? ["Bipolar Head"] : key === "cup" ? ["Acetabular Cup", "Cup"] : ["Femoral Component", "Femoral", "Femoral UKA"];
  const parts = String(caseData?.implantLabel || "").split("·");
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().toLowerCase();
    if (!labels.some((label) => label.toLowerCase() === name)) continue;
    const parsed = parseSizeSelection(part.slice(colon + 1).trim().replace(/\s*(mm|size)$/i, ""));
    if (parsed) return parsed;
  }

  return parseSizeSelection(caseData?.preOpSizeNum);
}

const COMPONENTS_BY_PROCEDURE = {
  tka: [
    ["femoral", "Femoral"], ["tibial", "Tibial"], ["insert", "Insert PE"],
    ["stem", "Stem"], ["patella", "Patella"],
  ],
  uka: [["femoral", "Femoral"], ["tibial", "Tibial"], ["stem", "Stem"]],
  tha: [["cup", "Acetabular Cup"], ["head", "Femoral Head"], ["stem", "Stem"]],
  hemi: [["head", "Bipolar Head"], ["stem", "Stem"]],
  revision: [["primary", "Komponen"], ["augment", "Augment"]],
};

function procedureKey(procedure) {
  const value = String(procedure || "").toLowerCase();
  if (value.includes("uka") || value.includes("unicompartmental")) return "uka";
  if (value.includes("revision")) return "revision";
  if (value.includes("hemi")) return "hemi";
  if (value.includes("tka") || value.includes("tkr") || value.includes("knee")) return "tka";
  if (value.includes("tha") || value.includes("thr") || value.includes("hip")) return "tha";
  return null;
}

function readLabeledValues(label) {
  const values = {};
  for (const part of String(label || "").split("·")) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const key = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).trim().replace(/\s*(mm|size)$/i, "");
    values[key] = value;
  }
  return values;
}

function findComponentValue(values, key, label, isActual = false) {
  const aliases = {
    femoral: ["femoral", "femoral component", "femoral uka"],
    tibial: ["tibial", "tibial component", "tibial uka"],
    insert: ["insert", "insert pe"],
    cup: ["cup", "acetabular cup"],
    head: isActual ? ["bipolar head", "femoral head", "femoral head (implant)", "head"] : ["bipolar head", "femoral head (implant)", "femoral head", "head"],
    stem: ["stem", "femoral stem"],
    patella: ["patella", "patella component"],
    primary: ["komponen", "komponen primer", "ukuran implan"],
    augment: ["augment", "augment/sleeve"],
  };
  for (const alias of aliases[key] || [label.toLowerCase()]) {
    if (values[alias] != null && values[alias] !== "") return values[alias];
  }
  return null;
}

export function getCaseSizeComparisons(caseData) {
  const key = procedureKey(caseData?.procedure);
  const config = COMPONENTS_BY_PROCEDURE[key] || [];
  const preLabels = readLabeledValues(caseData?.implantLabel);
  const actualLabels = readLabeledValues(caseData?.actualImplantLabel);
  const preComponents = caseData?.preOpComponents || {};

  return config.flatMap(([componentKey, label]) => {
    const preRaw = preComponents[componentKey] ?? findComponentValue(preLabels, componentKey, label);
    let actualRaw = findComponentValue(actualLabels, componentKey, label, true);
    const primaryKey = key === "tha" ? "cup" : key === "hemi" ? "head" : key === "revision" ? "primary" : "femoral";
    if (componentKey === primaryKey && actualRaw == null && caseData?.actualSizeNum != null) {
      actualRaw = String(caseData.actualSizeNum);
    }
    const selection = parseSizeSelection(preRaw);
    const actual = parseSizeSelection(actualRaw);
    if (!selection || !actual || actual.kind !== "single") return [];
    const comparison = compareActualToSelection(selection, actual.value);
    const matched = selection.kind === "range"
      ? actual.value >= selection.min && actual.value <= selection.max
      : actual.value === selection.value;
    return [{
      key: componentKey,
      label,
      planned: selection.label,
      actual: actual.label,
      matched,
      diff: comparison?.diff ?? 0,
    }];
  });
}

export function getCaseSizeMatch(caseData) {
  const comparisons = getCaseSizeComparisons(caseData);
  if (!comparisons.length) return null;
  const matchedCount = comparisons.filter((item) => item.matched).length;
  return {
    comparisons,
    matchedCount,
    total: comparisons.length,
    matched: matchedCount === comparisons.length,
  };
}

export function compareActualToSelection(selection, actualValue) {
  if (!selection || actualValue == null || actualValue === "") return null;
  const actual = Number(actualValue);
  if (!Number.isFinite(actual)) return null;
  if (selection.kind === "range") {
    if (actual >= selection.min && actual <= selection.max) {
      return { inRange: true, diff: 0, label: "Dalam rentang" };
    }
    const diff = actual < selection.min ? actual - selection.min : actual - selection.max;
    return { inRange: false, diff, label: `Di luar rentang (${diff > 0 ? "+" : ""}${diff.toFixed(1)})` };
  }
  const diff = actual - selection.value;
  return { inRange: false, diff, label: null };
}

export function getCatalogComponentSizes(items, procType) {
  const sizes = {};
  items.forEach((item) => {
    if (item.type && !["knee", "cup", "stem", "hip"].includes(item.type)) return;
    const description = `${item.label || ""} ${item.component || ""} ${item.role || ""} ${item.type || ""}`.toLowerCase();
    const rawSize = item.size;
    const exactSize = Number.isFinite(rawSize) || /^[a-z0-9]+(?:[ .\-–—][a-z0-9]+)*$/i.test(normalizeSizeValue(rawSize));
    const labelSize = String(item.label || "").match(/\bsize\s*(\d+(?:\.\d+)?(?:\s*[-–—]\s*\d+(?:\.\d+)?)?)\b/i)?.[1];
    const size = exactSize ? normalizeSizeValue(rawSize) : labelSize ? normalizeSizeValue(labelSize) : "";
    if (!size || /\bruler\b/i.test(size) || parseSizeSelection(size)?.kind === "range") return;

    if (procType === "tka") {
      if (/\b(insert|polyethylene|liner)\b/.test(description)) sizes.insert = size;
      else if (/\bfemoral\b/.test(description)) sizes.femoral = size;
      else if (/\b(tibial|tibia|baseplate|tray)\b/.test(description)) sizes.tibial = size;
      return;
    }

    if (procType === "tha" || procType === "hemi") {
      if (/\bstem\b/.test(description)) sizes.stem = size;
      else if (/\b(bipolar|head)\b/.test(description) && procType === "hemi") sizes.head = size;
      else if (/\b(cup|acetabular)\b/.test(description) && procType === "tha") sizes.cup = size;
      else if (/\bfemoral head\b/.test(description) && procType === "tha") sizes.head = size;
    }
  });

  return sizes;
}

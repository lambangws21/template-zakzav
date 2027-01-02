// Licensed radiographs for the practice canvas; no assumed patient calibration.
export const PRACTICE_IMAGES = [
  {
    id: "ap-left",
    name: "Contoh X-ray AP Lutut Kiri",
    label: "AP Knee · Kiri",
    src: "/images/guides/coronal/knee-ap-left.jpg",
    side: "left",
    mode: "ap",
    credit: "Stefan de Konink",
    source: "https://commons.wikimedia.org/wiki/File:Knee_Front_X-ray.jpg",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  {
    id: "ap-right",
    name: "Contoh X-ray AP Lutut Kanan",
    label: "AP Knee · Kanan",
    src: "/images/guides/coronal/knee-ap-right.jpg",
    side: "right",
    mode: "ap",
    credit: "Mikael Häggström",
    source: "https://commons.wikimedia.org/wiki/File:X-ray_of_a_normal_knee_by_anteroposterior_projection.jpg",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  {
    id: "long-leg",
    name: "Contoh X-ray Long Leg Bilateral",
    label: "Long Leg · Bilateral",
    src: "/images/guides/coronal/long-leg.jpg",
    side: "left",
    mode: "long-leg",
    credit: "Bini et al. (2021), Fig. S1",
    source: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8079331/",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  },
];

export function isLegacyPracticeImage(name, src) {
  return String(name || "").trim() === "Latihan AP Lutut Kiri" ||
    /(?:^|\/)tka\/ap-view-(?:kiri|kanan)\.svg(?:[?#].*)?$/i.test(String(src || ""));
}

export function getLegacyPracticeReplacement(name, src, session = {}) {
  if (!isLegacyPracticeImage(name, src)) return null;
  const id = session.tkaImageMode === "long-leg" ? "long-leg"
    : session.side === "right" || /ap-view-kanan\.svg/i.test(String(src)) ? "ap-right" : "ap-left";
  return PRACTICE_IMAGES.find((image) => image.id === id);
}

/** Only empty illustration practice stories can be upgraded without losing work. */
export function upgradeEmptyLegacyPracticeStory(payload) {
  const sample = getLegacyPracticeReplacement(payload?.imageName, payload?.mainImageSrc, payload?.planningSessions?.tka);
  if (!sample) return payload;
  const hasWork = ["lines", "angles", "circles", "hkaSets", "cutLayers", "planningGuides",
    "annotations", "pelvicLandmarks", "planSteps"].some((key) => payload[key]?.length) ||
    Number.isFinite(payload.mmPerPixel) || Boolean(payload.compareImageSrc) ||
    Boolean(payload.planNote) || Boolean(payload.rotation || payload.flipX || payload.flipY) ||
    Object.values(payload.planningSessions || {}).some((session) =>
      Boolean(session?.initial || Object.keys(session?.bindings || {}).length ||
        Object.keys(session?.coronalCases || {}).length || Object.keys(session?.bonePlans || {}).length ||
        Object.keys(session?.kneePlan || {}).length || Object.keys(session?.hipPlan || {}).length));
  if (hasWork) return payload;
  return {
    ...payload,
    mainImageSrc: sample.src,
    mainImageCached: false,
    imageName: sample.name,
    cropRect: null,
    view: null,
    planningProcedure: "tka",
    planningSessions: {
      ...payload.planningSessions,
      tka: { ...payload.planningSessions?.tka, side: sample.side, tkaImageMode: sample.mode },
    },
    mmPerPixel: null,
  };
}

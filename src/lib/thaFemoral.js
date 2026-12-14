import { leftCupPreset } from "./leftCupPreset";

export function getThaFemoralItem(id) {
  const stem = /^tha-v5-stem-(10|[0-9])$/.exec(id);
  if (stem) return { id, type: "stem", label: `Stem 3D NMHSS${stem[1]}`, size: Number(stem[1]) };
  const head = /^tha-v5-head-(28|32|36)-(ceramic|metal)$/.exec(id);
  if (!head) return null;
  const material = head[2] === "ceramic" ? "keramik" : "metal";
  return { id, type: "hip", label: `Femoral Head 3D Ø${head[1]} mm · ${material}`, size: Number(head[1]) };
}

function cropProjection(canvas, center, pixelsPerMm) {
  const context = canvas.getContext("2d");
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (!pixels[(y * canvas.width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw Error("Proyeksi komponen kosong.");
  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  cropped.getContext("2d").drawImage(canvas, -left, -top);
  return {
    imageSrc: cropped.toDataURL("image/png"),
    widthMm: cropped.width / pixelsPerMm,
    heightMm: cropped.height / pixelsPerMm,
    offsetX: (left + cropped.width / 2 - center.x) / pixelsPerMm,
    offsetY: (top + cropped.height / 2 - center.y) / pixelsPerMm,
  };
}

export async function renderThaFemoralPair({ side, stemSize, headSize, material, neckMm, angle, version, cup }) {
  const stemItem = getThaFemoralItem(`tha-v5-stem-${stemSize}`);
  const headItem = getThaFemoralItem(`tha-v5-head-${headSize}-${material}`);
  if (!stemItem || !headItem) throw Error("Ukuran komponen tidak tersedia.");
  const { loadModel, renderCup } = await import("../../public/tha-demo/projection.js");
  const base = "/models/zakzav-femoral";
  const [stem, head] = await Promise.all([
    loadModel(`${base}/stem-NMHSS${stemSize}.glb`),
    loadModel(`${base}/head-${headSize}-${material}.glb`),
  ]);
  const projection = { ...leftCupPreset, ...cup, side, opacity: 1 };
  const options = { stem, head, angle, version, neckMm, scale: 1, offset: [0, 0, 0], seated: Boolean(cup), showCup: false };
  const pixelsPerMm = 2;
  const center = { x: 410, y: 330 };
  const canvas = document.createElement("canvas");
  const parts = [stemItem, headItem].map((item, index) => {
    renderCup(canvas, [], projection, center, pixelsPerMm, 820, 820, {
      ...options, showStem: index === 0, showHead: index === 1,
    });
    return { ...cropProjection(canvas, center, pixelsPerMm), item };
  });
  return parts;
}


export function getThaAssemblySettings(liner, layers) {
  const members = layers.filter((layer) => layer.groupId && layer.groupId === liner.groupId);
  const stem = members.find((layer) => layer.implantLibraryItemId?.startsWith("tha-v5-stem-"));
  const head = members.find((layer) => layer.implantLibraryItemId?.startsWith("tha-v5-head-"));
  if (!stem || !head) return null;
  const stemSize = getThaFemoralItem(stem.implantLibraryItemId)?.size;
  const headSize = getThaFemoralItem(head.implantLibraryItemId)?.size;
  if (stemSize == null || headSize == null) return null;
  const settings = liner.thaSettings || {};
  const angleValue = (value, fallback, min, max) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const linerAngle = Number(liner.name?.match(/· (0|10|15|20)°$/)?.[1] ?? 20);
  return {
    stemSize, headSize,
    material: head.implantLibraryItemId.endsWith("-metal") ? "metal" : "ceramic",
    liner: [0, 10, 15, 20].includes(settings.liner) ? settings.liner : linerAngle,
    lipRotation: angleValue(settings.lipRotation, 141, 0, 360),
    angle: angleValue(settings.angle, 0, -30, 30),
    version: angleValue(settings.version, 0, -60, 60),
    neckMm: [-3, 0, 4, 8, 12].includes(settings.neckMm) ? settings.neckMm : 0,
  };
}

export async function renderSeatedThaAssembly(cup, settings) {
  const { loadModel, renderCup, paths, loadCupScrews } = await import("../../public/tha-demo/projection.js");
  const projection = { ...cup, liner: settings.liner, lipRotation: settings.lipRotation, showLiner: true, opacity: 1, explodedMm: 0 };
  const cupPaths = paths({ ...projection, size: Math.min(projection.size, 60) }, "/models/zakzav-cup");
  const femoralBase = "/models/zakzav-femoral";
  const [shell, liner, stem, head, screws] = await Promise.all([
    ...cupPaths.map(loadModel),
    loadModel(`${femoralBase}/stem-NMHSS${settings.stemSize}.glb`),
    loadModel(`${femoralBase}/head-${settings.headSize}-${settings.material}.glb`),
    loadCupScrews(projection),
  ]);
  const canvas = document.createElement("canvas");
  const center = { x: 410, y: 330 };
  const pixelsPerMm = 2;
  renderCup(canvas, [shell, liner], projection, center, pixelsPerMm, 820, 820, {
    stem, head, angle: settings.angle, version: settings.version, neckMm: settings.neckMm,
    offset: [0, 0, 0], seated: true, scale: 1, showCup: true, showStem: true, showHead: true,
  }, screws);
  return cropProjection(canvas, center, pixelsPerMm);
}

export function getSeatedThaAssemblies(layers) {
  const assemblies = [];
  for (const liner of layers) {
    if (liner.implantLibraryItemId !== "tha-v5-liner" || !liner.groupId || liner.hidden) continue;
    const cup = layers.find((layer) => layer.id === liner.thaCupId && layer.cupLinerSeparate && !layer.hidden);
    if (!cup || assemblies.some((item) => item.cup.id === cup.id)) continue;
    const cupConfig = cup.cupConfig || leftCupPreset;
    if (Math.hypot(liner.centerX - cup.centerX, liner.centerY - cup.centerY) > 0.5 ||
        Math.abs((liner.rotation || 0) - (cup.rotation || 0)) > 0.01 ||
        Boolean(liner.flipX) !== Boolean(cup.flipX) || Boolean(liner.flipY) !== Boolean(cup.flipY)) continue;

    const members = layers.filter((layer) => layer.groupId === liner.groupId &&
      (layer.id === liner.id || getThaFemoralItem(layer.implantLibraryItemId)));
    if (members.length !== 3 || members.some((layer) => layer.hidden ||
      Math.abs((layer.rotation || 0) - (liner.rotation || 0)) > 0.01 ||
      Boolean(layer.flipX) !== Boolean(liner.flipX) || Boolean(layer.flipY) !== Boolean(liner.flipY))) continue;
    const settings = getThaAssemblySettings(liner, members);
    if (!settings) continue;
    const linerDiameter = Number(liner.name?.match(/Ø(\d+) mm/)?.[1]);
    if (Number.isFinite(linerDiameter) && linerDiameter !== cupConfig.size) continue;
    assemblies.push({
      cup, cupConfig, liner, members, settings,
      key: JSON.stringify([liner.id, cup.id, cupConfig, settings]),
    });
  }
  return assemblies;
}

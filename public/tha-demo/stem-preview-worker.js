import { loadCupScrews, loadModel, paths, renderCup } from "./projection.js";

const edge = 410;
const center = { x: 205, y: 165 };
const canvas = new OffscreenCanvas(edge, edge);

self.onmessage = async ({ data: { id, seated, cup, settings } }) => {
  try {
    const projection = { ...cup, liner: settings.liner, lipRotation: settings.lipRotation, showLiner: true, opacity: 1, explodedMm: 0 };
    const cupPaths = paths({ ...projection, size: Math.min(projection.size, 60) }, "/models/zakzav-cup");
    const base = "/models/zakzav-femoral";
    const [stem, head, ...cupModels] = await Promise.all([
      loadModel(`${base}/stem-NMHSS${settings.stemSize}.glb`),
      loadModel(`${base}/head-${settings.headSize}-${settings.material}.glb`),
      ...(seated ? cupPaths.map(loadModel) : []),
    ]);
    const screws = seated ? await loadCupScrews(projection) : [];
    renderCup(canvas, cupModels, projection, center, 1, edge, edge, {
      stem, head, angle: settings.angle, version: settings.version, neckMm: settings.neckMm,
      offset: [0, 0, 0], seated: true, scale: 1, showCup: seated, showStem: true, showHead: true,
    }, screws);
    const image = canvas.transferToImageBitmap();
    self.postMessage({ id, seated, image, widthMm: edge, heightMm: edge, offsetX: 0, offsetY: edge / 2 - center.y }, [image]);
  } catch {
    self.postMessage({ id, seated });
  }
};

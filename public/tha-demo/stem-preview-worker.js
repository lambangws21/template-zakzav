import { loadCupScrews, loadModel, paths, renderCup } from "./projection.js";

import { projectTkaModelAssembly } from "./tka-model-assembly.js";

const edge = 410;
const center = { x: 205, y: 165 };
const canvas = new OffscreenCanvas(edge, edge);

self.onmessage = async ({ data: { id, seated, cup, settings, tka, final } }) => {
  try {
    if (tka) {
      const footprintMm = await projectTkaModelAssembly(canvas, tka, final ? 3 : 1.5);
      if (final) {
        const blob = await canvas.convertToBlob({ type: "image/png" });
        self.postMessage({ id, seated, blob, footprintMm });
        return;
      }
      const image = canvas.transferToImageBitmap();
      self.postMessage({ id, seated, image, widthMm: footprintMm, heightMm: footprintMm }, [image]);
      return;
    }

    const cupOnly = !settings;
    const projection = cupOnly ? cup : { ...cup, liner: settings.liner, lipRotation: settings.lipRotation, showLiner: true, opacity: 1, explodedMm: 0 };
    const cupPaths = paths({ ...projection, size: Math.min(projection.size, 60) }, "/models/zakzav-cup");
    const base = "/models/zakzav-femoral";
    const showCup = seated || cupOnly;
    const [[stem, head], cupModels, screws] = await Promise.all([
      settings ? Promise.all([
        loadModel(`${base}/stem-NMHSS${settings.stemSize}.glb`),
        loadModel(`${base}/head-${settings.headSize}-${settings.material}.glb`),
      ]) : [],
      showCup ? Promise.all(cupPaths.map(loadModel)) : [],
      showCup ? loadCupScrews(projection) : [],
    ]);
    const origin = cupOnly ? { x: edge / 2, y: edge / 2 } : center;
    renderCup(canvas, cupModels, projection, origin, 1, edge, edge, cupOnly ? null : {
      stem, head, angle: settings.angle, version: settings.version, neckMm: settings.neckMm,
      offset: [0, 0, 0], seated: true, scale: 1, showCup: seated, showStem: true, showHead: true,
    }, screws);
    const image = canvas.transferToImageBitmap();
    self.postMessage({ id, seated, image, widthMm: edge, heightMm: edge, offsetX: 0, offsetY: edge / 2 - origin.y }, [image]);
  } catch {
    self.postMessage({ id, seated });
  }
};

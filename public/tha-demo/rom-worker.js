import { getFemoralPose, loadModel, orientation, paths, renderCup, transformPoint } from "./projection.js";
import { findSurfaceProximity, indexLinerSurface } from "./rom-contact.js";

const width = 370;
const height = 420;
const center = { x: 185, y: 175 };
const pixelsPerMm = 1;
const canvas = new OffscreenCanvas(width, height);
const linerIndexes = new WeakMap();

self.onmessage = async ({ data: { poseKey, cup, settings, motion } }) => {
  try {
    const projection = { ...cup, mode: "3D", liner: settings.liner, lipRotation: settings.lipRotation, showLiner: true, opacity: 1, explodedMm: 0 };
    const [shellPath, linerPath] = paths({ ...projection, size: Math.min(cup.size, 60) }, "/models/zakzav-cup");
    const base = "/models/zakzav-femoral";
    const [shell, liner, stem, head] = await Promise.all([
      loadModel(shellPath), loadModel(linerPath),
      loadModel(`${base}/stem-NMHSS${settings.stemSize}.glb`),
      loadModel(`${base}/head-${settings.headSize}-${settings.material}.glb`),
    ]);
    const femoral = {
      stem, head, motion, angle: settings.angle, version: settings.version, neckMm: settings.neckMm,
      offset: [0, 0, 0], seated: true, scale: 1, showCup: true, showStem: true, showHead: true,
    };
    renderCup(canvas, [shell, liner], projection, center, pixelsPerMm, width, height, femoral);

    const { rotation, stemCenter, headCenter } = getFemoralPose(projection, femoral);
    const cupMatrix = orientation(projection);
    const lip = (projection.side === "right" ? projection.lipRotation : 180 - projection.lipRotation) * Math.PI / 180;
    const scale = cup.size / Math.min(cup.size, 60);
    const cosine = Math.cos(lip), sine = Math.sin(lip);
    const toLinerSpace = (point) => {
      const [x, y, z] = [0, 3, 6].map((i) =>
        (cupMatrix[i] * point[0] + cupMatrix[i + 1] * point[1] + cupMatrix[i + 2] * point[2]) / scale);
      return [cosine * x - sine * z, y, sine * x + cosine * z];
    };
    if (!linerIndexes.has(liner)) linerIndexes.set(liner, indexLinerSurface(liner));
    const contact = findSurfaceProximity(stem, linerIndexes.get(liner), toLinerSpace,
      (point) => transformPoint(rotation, point).map((value, i) => value + stemCenter[i]), headCenter, settings.headSize);
    if (contact) {
      const ctx = canvas.getContext("2d");
      ctx.beginPath();
      ctx.arc(center.x + contact[0] * pixelsPerMm, center.y - contact[1] * pixelsPerMm, 4, 0, 2 * Math.PI);
      ctx.fillStyle = "#ff694d";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    }
    const image = canvas.transferToImageBitmap();
    self.postMessage({ poseKey, image, contact: Boolean(contact) }, [image]);
  } catch {
    self.postMessage({ poseKey, error: true });
  }
};

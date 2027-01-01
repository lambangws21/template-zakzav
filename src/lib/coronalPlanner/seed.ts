import {
  axis,
  dot,
  rotate,
  sub,
  type Key,
  type Landmarks,
  type Mode,
  type Point,
  type Side,
} from "./geometry.ts";
import type { Frame } from "./demo.ts";

export type RawHka = {
  mode?: string;
  side?: string;
  femoralProximal?: Point;
  femoralDistal?: Point;
  tibialProximal?: Point;
  tibialDistal?: Point;
  femCondyleMedial?: Point;
  femCondyleLateral?: Point;
  tibPlateauMedial?: Point;
  tibPlateauLateral?: Point;
  hip?: Point;
  knee?: Point;
  ankle?: Point;
  axisReference?: string;
  anatomicalAxes?: {
    femoral?: { start?: Point; end?: Point };
    tibial?: { start?: Point; end?: Point };
  };
};
export type CanvasSeed = {
  mode: Mode;
  side: Side;
  src: string | null;
  width: number;
  height: number;
  rawLandmarks?: RawHka | null;
  mmPerPixel?: number | null;
  cropped?: boolean;
};
export function fromCanvas(
  seed: CanvasSeed,
): {
  frame: Frame;
  points: Landmarks;
  medialLeft: boolean;
  inheritedScale: number | null;
} | null {
  if (
    !seed.src ||
    !Number.isFinite(seed.width) ||
    !Number.isFinite(seed.height) ||
    seed.width <= 0 ||
    seed.height <= 0
  )
    return null;
  const frame = { width: seed.width, height: seed.height };
  const points: Landmarks = {};
  const raw = seed.rawLandmarks;
  const side = raw?.side?.toLowerCase();
  const validSide =
    side === (seed.side === "L" ? "left" : "right") ||
    side === seed.side.toLowerCase();
  const expected = seed.mode === "ap" ? ["knee-ap"] : ["jla", "full"];
  const valid = (p: Point | undefined): p is Point =>
    !!p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= 0 &&
    p.x <= frame.width &&
    p.y >= 0 &&
    p.y <= frame.height;
  const put = (key: Key, p: Point | undefined) => {
    if (valid(p)) points[key] = { x: p.x, y: p.y };
  };
  // Cropping changes canvas coordinates; never silently shift inherited points.
  if (!seed.cropped && raw && expected.includes(raw.mode ?? "") && validSide) {
    put("fMed", raw.femCondyleMedial);
    put("fLat", raw.femCondyleLateral);
    put("tMed", raw.tibPlateauMedial);
    put("tLat", raw.tibPlateauLateral);
    put("fProx", raw.anatomicalAxes?.femoral?.start ?? raw.femoralProximal);
    put("fDist", raw.anatomicalAxes?.femoral?.end ?? raw.femoralDistal);
    put("tProx", raw.anatomicalAxes?.tibial?.start ?? raw.tibialProximal);
    put("tDist", raw.anatomicalAxes?.tibial?.end ?? raw.tibialDistal);
    // AP references may contain synthetic hip/ankle points. Never import them.
    if (seed.mode === "long" && raw.axisReference !== "estimated-ap") {
      put("hip", raw.hip);
      put("knee", raw.knee);
      put("ankle", raw.ankle);
    }
  }
  const orientation = (
    med?: Point,
    lat?: Point,
    prox?: Point,
    dist?: Point,
  ) => {
    if (!med || !lat) return null;
    const shaft = axis(prox, dist);
    return shaft ? dot(sub(lat, med), rotate(shaft, -90)) > 0 : med.x < lat.x;
  };
  const femOrientation = orientation(
    points.fMed,
    points.fLat,
    points.fProx,
    points.fDist,
  );
  const tibOrientation = orientation(
    points.tMed,
    points.tLat,
    points.tProx,
    points.tDist,
  );
  const medialLeft = femOrientation ?? tibOrientation ?? seed.side === "L";
  // Contradictory medial/lateral assignments require manual re-entry.
  if (
    femOrientation !== null &&
    tibOrientation !== null &&
    femOrientation !== tibOrientation
  ) {
    delete points.fMed;
    delete points.fLat;
    delete points.tMed;
    delete points.tLat;
  }
  const inheritedScale =
    !seed.cropped &&
    typeof seed.mmPerPixel === "number" &&
    Number.isFinite(seed.mmPerPixel) &&
    seed.mmPerPixel > 0
      ? seed.mmPerPixel
      : null;
  return { frame, points, medialLeft, inheritedScale };
}

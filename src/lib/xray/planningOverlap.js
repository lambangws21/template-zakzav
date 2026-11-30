import { distancePointToSegment } from "./geometryUtils.js";

export const PLANNING_TAP_SLOP = 8;

function segmentBetween(first, last) {
  return { x1: first.x, y1: first.y, x2: last.x, y2: last.y };
}

export function collectPlanningOverlapHits(
  collections,
  point,
  {
    scale,
    tolerance = 14,
    hiddenLineId,
    distanceToGuide,
    containsLayer,
    labelHits = {},
  },
) {
  const hits = [];
  const add = (kind, item, distance) => {
    if (item.hidden) return;
    const screenDistance = labelHits[kind] === item.id ? 0 : distance * scale;
    if (screenDistance <= tolerance)
      hits.push({ kind, item, distance: screenDistance });
  };

  for (const angle of collections.angle) {
    add(
      "angle",
      angle,
      Math.min(
        distancePointToSegment(point, segmentBetween(angle.p1, angle.p2)),
        distancePointToSegment(point, segmentBetween(angle.p2, angle.p3)),
      ),
    );
  }
  for (const line of collections.line) {
    if (line.id !== hiddenLineId)
      add("line", line, distancePointToSegment(point, line));
  }
  for (const circle of collections.circle) {
    const radius = Math.hypot(point.x - circle.cx, point.y - circle.cy);
    add("circle", circle, Math.min(radius, Math.abs(radius - circle.radius)));
  }
  for (const guide of collections.guide) {
    add("guide", guide, distanceToGuide(point, guide));
  }
  hits.sort((first, second) => first.distance - second.distance);

  // Layers are hit by their area. Keep the top of the stack first among layers.
  for (const layer of [...collections.layer].reverse()) {
    if (!layer.hidden && containsLayer(point, layer))
      hits.push({ kind: "layer", item: layer });
  }
  return hits;
}

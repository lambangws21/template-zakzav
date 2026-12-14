// Sample model surfaces in millimeters. This detects proximity, not joint stability.
const toleranceMm = 1;
const cellSizeMm = 2;
const cell = (coordinate) => Math.floor(coordinate / cellSizeMm);
const key = (x, y, z) => `${x},${y},${z}`;

export function indexLinerSurface(parts) {
  const buckets = new Map();
  for (const { pos } of parts) {
    for (let i = 0; i < pos.length; i += 3) {
      const point = [pos[i] * 1000, pos[i + 1] * 1000, pos[i + 2] * 1000];
      const id = key(...point.map(cell));
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id).push(point);
    }
  }
  return buckets;
}

export function findSurfaceProximity(stem, liner, toLinerSpace, toWorldSpace, headCenter, headSize) {
  const neckRadius = headSize / 2 + 22;
  for (const { pos } of stem) {
    for (let i = 0; i < pos.length; i += 3) {
      const world = toWorldSpace([pos[i] * 1000, pos[i + 1] * 1000, pos[i + 2] * 1000]);
      if (Math.hypot(world[0] - headCenter[0], world[1] - headCenter[1], world[2] - headCenter[2]) > neckRadius) continue;
      const point = toLinerSpace(world);
      const [x, y, z] = point.map(cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const neighbors = liner.get(key(x + dx, y + dy, z + dz));
            if (neighbors?.some((near) =>
              Math.hypot(near[0] - point[0], near[1] - point[1], near[2] - point[2]) <= toleranceMm)) return world;
          }
        }
      }
    }
  }
  return null;
}

const assert = require("node:assert/strict");
const { test } = require("node:test");

test("overlap includes separate nearby strokes and stacked layers in display order", async () => {
  const { collectPlanningOverlapHits } = await import(
    "../src/lib/xray/planningOverlap.js"
  );
  const line = { id: 1, x1: 0, y1: 20, x2: 50, y2: 20 };
  const angles = [
    { id: 1, p1: { x: 0, y: 20 }, p2: { x: 35, y: 20 }, p3: { x: 44, y: 40 } },
  ];
  const collections = {
    line: [
      line,
      { ...line, id: 2, y1: 22, y2: 22 },
      { ...line, id: 3, hidden: true },
    ],
    angle: angles,
    circle: [],
    guide: [],
    layer: [{ id: 1 }, { id: 2 }, { id: 3, hidden: true }],
  };
  const hits = collectPlanningOverlapHits(
    collections,
    { x: 10, y: 20 },
    {
      scale: 2,
      containsLayer: () => true,
      distanceToGuide: () => Infinity,
    },
  );
  assert.deepEqual(
    hits.map(({ kind, item }) => [kind, item.id]),
    [
      ["angle", 1],
      ["line", 1],
      ["line", 2],
      ["layer", 2],
      ["layer", 1],
    ],
  );
});

test("overlap uses screen tolerance and skips the hidden calibration line", async () => {
  const { collectPlanningOverlapHits } = await import(
    "../src/lib/xray/planningOverlap.js"
  );
  const line = { id: 1, x1: 0, y1: 10, x2: 50, y2: 10 };
  const collections = {
    line: [line, { ...line, id: 2 }],
    angle: [],
    circle: [],
    guide: [],
    layer: [],
  };
  const point = { x: 20, y: 20 };
  const options = {
    scale: 2,
    containsLayer: () => false,
    distanceToGuide: () => Infinity,
    hiddenLineId: 1,
  };
  assert.equal(
    collectPlanningOverlapHits(collections, point, options).length,
    0,
  );
  const hits = collectPlanningOverlapHits(collections, point, {
    ...options,
    scale: 1,
  });
  assert.deepEqual(
    hits.map(({ item }) => item.id),
    [2],
  );
});

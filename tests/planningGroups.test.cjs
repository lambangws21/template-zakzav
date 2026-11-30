const assert = require("node:assert/strict");
const { test } = require("node:test");

test("mixed group membership treats matching IDs as distinct canvas objects", async () => {
  const { resolvePlanningGroup } = await import(
    "../src/lib/xray/planningGroups.js"
  );
  const collections = {
    line: [{ id: 1, groupId: "existing" }],
    angle: [{ id: 1 }],
    layer: [{ id: 1, groupId: "different" }],
  };
  const result = resolvePlanningGroup(collections, [
    "line:1",
    "angle:1",
    "circle:999",
  ]);
  assert.equal(result.count, 2);
  assert.deepEqual([...result.groupIds], ["existing"]);
});

test("a mixed drag preserves relative positions and leaves locked members alone", async () => {
  const {
    boundPlanningGroupDelta,
    capturePlanningGroup,
    translatePlanningGroupItem,
  } = await import("../src/lib/xray/planningGroups.js");
  const line = { id: 1, groupId: "g", x1: 10, y1: 20, x2: 80, y2: 40 };
  const angle = {
    id: 2,
    groupId: "g",
    p1: { x: 20, y: 30 },
    p2: { x: 70, y: 40 },
    p3: { x: 95, y: 60 },
  };
  const layer = { id: 1, groupId: "g", centerX: 30, centerY: 50 };
  const lockedLine = { ...line, id: 3 };
  const guide = { id: 1, groupId: "g", locked: true };
  const collections = {
    line: [line, lockedLine],
    angle: [angle],
    layer: [layer],
    guide: [guide],
    circle: [],
  };
  const origins = capturePlanningGroup(
    collections,
    new Set(["g"]),
    new Set([3]),
  );
  const { dx, dy } = boundPlanningGroupDelta(origins, 20, -30, 100, 100);
  assert.deepEqual({ dx, dy }, { dx: 5, dy: -20 });
  assert.equal(
    translatePlanningGroupItem("line", line, origins.line.get(1), dx, dy).x2,
    85,
  );
  assert.deepEqual(
    translatePlanningGroupItem("angle", angle, origins.angle.get(2), dx, dy).p3,
    { x: 100, y: 40 },
  );
  assert.equal(
    translatePlanningGroupItem("layer", layer, origins.layer.get(1), dx, dy)
      .centerY,
    30,
  );
  assert.equal(origins.line.has(3), false);
  assert.equal(origins.guide.has(1), false);
});

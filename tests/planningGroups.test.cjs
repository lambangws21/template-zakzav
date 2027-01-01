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

test("the log lists mixed groups once and keeps names from project metadata", async () => {
  const { listPlanningGroups, normalizePlanningGroupNames } = await import(
    "../src/lib/xray/planningGroups.js"
  );
  const collections = {
    line: [{ id: 1, groupId: "first", hidden: true }, { id: 2 }],
    angle: [{ id: 1, groupId: "first" }],
    layer: [{ id: 1, groupId: "legacy" }],
  };
  const names = normalizePlanningGroupNames({
    first: "  Koreksi femur  ",
    legacy: "",
  });
  const groups = listPlanningGroups(collections, names);
  assert.deepEqual(
    groups.map(({ name, visibleCount }) => [name, visibleCount]),
    [
      ["Koreksi femur", 1],
      ["Grup 1", 1],
    ],
  );
  assert.deepEqual(
    groups[0].members.map(({ key }) => key),
    ["line:1", "angle:1"],
  );
  const savedNames = JSON.parse(
    JSON.stringify(
      Object.fromEntries(groups.map(({ id, name }) => [id, name])),
    ),
  );
  assert.equal(
    listPlanningGroups(collections, savedNames)[0].name,
    "Koreksi femur",
  );
  assert.deepEqual(normalizePlanningGroupNames(undefined), {});
});

test("a resection fragment and its saved cutting lines can be pulled beyond the X-ray", async () => {
  const {capturePlanningGroup,boundPlanningGroupDelta,translatePlanningGroupItem}=await import("../src/lib/xray/planningGroups.js");
  const layer={id:1,groupId:"cut",centerX:60,centerY:50};
  const line={id:2,groupId:"cut",resectionGuide:"left-ap:femur:cut",x1:45,y1:50,x2:75,y2:50};
  const origins=capturePlanningGroup({layer:[layer],line:[line],angle:[],circle:[],guide:[]},new Set(["cut"]),new Set());
  const delta=boundPlanningGroupDelta(origins,100,-70,100,100);
  assert.deepEqual(delta,{dx:100,dy:-70});
  assert.equal(translatePlanningGroupItem("layer",layer,layer,delta.dx,delta.dy).centerX,160);
  assert.equal(translatePlanningGroupItem("line",line,line,delta.dx,delta.dy).x2,175);
});

test("rigid group rotation turns bone, hatch and cutting line around one shared pivot",async()=>{
  const {capturePlanningGroupRotation,rotatePlanningGroupItem}=await import("../src/lib/xray/planningGroups.js");
  const femur={id:1,groupId:"g",centerX:10,centerY:20,rotation:5};
  const tibia={id:2,groupId:"g",centerX:30,centerY:20,rotation:10};
  const line={id:3,groupId:"g",x1:10,y1:20,x2:30,y2:20,resectionGuide:"left-ap:femur:cut"};
  const collections={layer:[femur,tibia],line:[line],angle:[],circle:[],guide:[]};
  const plan=capturePlanningGroupRotation(collections,"g",new Set());
  assert.deepEqual(plan.pivot,{x:20,y:20});
  const a=rotatePlanningGroupItem("layer",femur,femur,plan.pivot,90);
  const b=rotatePlanningGroupItem("layer",tibia,tibia,plan.pivot,90);
  assert.equal(a.centerX,20);
  assert.equal(a.centerY,10);
  assert.equal(b.centerX,20);
  assert.equal(b.centerY,30);
  assert.equal(a.rotation,95);
  assert.equal(b.rotation,100);
  const turned=rotatePlanningGroupItem("line",line,line,plan.pivot,90);
  assert.equal(turned.x1,20);
  assert.equal(turned.y2,30);
  assert.equal(capturePlanningGroupRotation(collections,"g",new Set([3])).blocked,true);
  assert.equal(capturePlanningGroupRotation({...collections,layer:[femur,{...tibia,lockRotation:true}]},"g",new Set()).blocked,true);
});

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function loadXrayModule(name, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../src/lib/xray", name + ".js"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: (id) => dependencies[id] });
  return exports;
}

const { resizeLayerByFactor } = loadXrayModule("layerUtils", {
  "./geometryUtils": loadXrayModule("geometryUtils"),
});

test("manual scaling uses source dimensions and preserves the override on recalibration", () => {
  const layer = { sourceWidth: 100, sourceHeight: 80, autoScaleFromCalibration: true };
  const resized = resizeLayerByFactor(layer, 1.03, 500, 500);
  assert.equal(resized.displayWidth, 103);
  assert.equal(resized.displayHeight, 82.4);
  assert.equal(resized.autoScaleFromCalibration, false);
});

test("scale limits preserve the layer aspect ratio in both directions", () => {
  const small = resizeLayerByFactor({ displayWidth: 34, displayHeight: 17 }, 0.5, 300, 300);
  assert.equal(small.displayWidth, 32);
  assert.equal(small.displayHeight, 16);

  const large = resizeLayerByFactor({ displayWidth: 360, displayHeight: 180 }, 2, 200, 200);
  assert.equal(large.displayWidth, 400);
  assert.equal(large.displayHeight, 200);
});

test("locked layers, invalid factors and a step blocked by a limit preserve the layer", () => {
  const layer = { displayWidth: 32, displayHeight: 16, autoScaleFromCalibration: true };
  assert.equal(resizeLayerByFactor(layer, 0.97, 300, 300), layer);
  assert.equal(resizeLayerByFactor(layer, NaN, 300, 300), layer);
  const locked = { ...layer, lockScale: true };
  assert.equal(resizeLayerByFactor(locked, 1.03, 300, 300), locked);
});

test("an existing layer outside scale limits can move toward the allowed range", () => {
  const layer = { displayWidth: 450, displayHeight: 20 };
  assert.equal(resizeLayerByFactor(layer, 1.03, 200, 200), layer);
  const resized = resizeLayerByFactor(layer, 0.97, 200, 200);
  assert.equal(resized.displayWidth, 436.5);
  assert.equal(resized.displayHeight, 19.4);
});

test("thin rotated hatch is easy to grab at low zoom without expanding a bone to its entire bounding box",()=>{
  const {isLayerMoveTarget,getLayerControlPoints}=loadXrayModule("layerUtils",{"./geometryUtils":loadXrayModule("geometryUtils")});
  const layer={centerX:0,centerY:50,rotation:90,displayWidth:160,displayHeight:4};
  assert.equal(isLayerMoveTarget({x:16,y:90},layer,.5,{thin:true}),true);
  assert.equal(isLayerMoveTarget({x:16,y:90},layer,.5),false);
  assert.equal(isLayerMoveTarget({x:80,y:50},layer,.5,{thin:true}),false);
  const rotate=getLayerControlPoints(layer,80).find(point=>point.key==="rotate");
  assert.ok(Math.hypot(rotate.x-layer.centerX,rotate.y-layer.centerY)>=80);
});

test("repeated coordinate-only layer updates preserve group selection references", () => {
  const {reconcileLayerSelection}=loadXrayModule("layerUtils",{"./geometryUtils":loadXrayModule("geometryUtils")});
  const extras=[2,3];
  for(let frame=0;frame<200;frame++){
    const layers=[{id:1,centerX:frame,rotation:frame},{id:2,centerX:frame+10},{id:3,centerY:frame}];
    const selection=reconcileLayerSelection(new Set(layers.map(layer=>layer.id)),1,extras);
    assert.equal(selection.primaryId,1);
    assert.equal(selection.extraIds,extras);
  }
  const removed=reconcileLayerSelection(new Set([1,3]),1,extras);
  assert.equal(removed.primaryId,1);
  assert.equal(removed.extraIds.length,1);
  assert.equal(removed.extraIds[0],3);
  const removedPrimary=reconcileLayerSelection(new Set([2,3]),1,extras);
  assert.equal(removedPrimary.primaryId,null);
  assert.equal(removedPrimary.extraIds.length,0);
});

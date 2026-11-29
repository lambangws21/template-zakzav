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

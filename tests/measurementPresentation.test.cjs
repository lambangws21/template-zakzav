const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const exported = {};
const source = fs.readFileSync(path.join(__dirname, "../src/lib/planningWorkspace.js"), "utf8");
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exported });
const { measurementPresentation, resolvePlanningRows, capturePlanningInitial } = exported;

test("only explicit landmark provenance enters a landmark group", () => {
  for (const group of ["tka", "hip", "foot"]) {
    assert.equal(measurementPresentation({ id: "line:1", landmarkGroup: group }).landmarkGroup, group);
  }
  assert.equal(measurementPresentation({ id: "line:2", name: "HVA", metric: "HVA" }).landmarkGroup, null);
  assert.equal(measurementPresentation({ id: "angle:3", metric: "mLDFA" }).landmarkGroup, null);
});
test("independent measurements retain distinct visual categories", () => {
  for (const [id, type, expected] of [
    ["line:1", "normal", "line"], ["line:2", "ruler", "ruler"],
    ["angle:1", null, "angle"], ["intersection:1", null, "interline"],
    ["circle:1", null, "circle"], ["guide:1", null, "guide"],
    ["tka-plan:mFCL", null, "guide"],
  ]) {
    const result = measurementPresentation({ id, type });
    assert.equal(result.measurementKind, expected);
    assert.equal(result.landmarkGroup, null);
  }
});

test("Hip baseline includes the bilateral LLD from the selected side workflow", () => {
  const rows = resolvePlanningRows("hip", { side: "left" }, [
    { id: "line:1", metric: "LLD", unit: "mm", side: "bilateral", value: 7.4 },
  ]);
  assert.equal(capturePlanningInitial(rows).values.LLD, 7.4);
});

test("TKA prefers same-side measured values, with support for intentional estimate bindings", () => {
  const entries = [
    { id: "ap", metric: "mLDFA", unit: "deg", side: "left", value: 88, estimated: true },
    { id: "right", metric: "mLDFA", unit: "deg", side: "right", value: 86 },
    { id: "long", metric: "mLDFA", unit: "deg", side: "left", value: 84 },
  ];
  const resolve = (binding) => resolvePlanningRows("tka", {
    side: "left", bindings: { mLDFA: binding },
  }, entries).find((row) => row.key === "mLDFA");
  assert.equal(resolve().sourceId, "long");
  assert.equal(resolve("deleted").sourceId, "long");
  assert.equal(resolve("ap").sourceId, "ap");
});

test("Planning Log prioritizes measured coronal values and keeps selected supplemental rows accessible", () => {
  const rows = ["aLDFA", "aMPTA", "aTFA", "VCA", "JLCA", "AMA", "mFCL"].map((key) => ({ key, value: 5, sourceId: key }));
  const summary = exported.selectPlanningLogRows(rows, "tka");
  assert.equal(Array.from(summary, (row) => row.key).join(","), "aLDFA,aMPTA,aTFA,VCA,JLCA");
  const long = [...rows, ...["HKA", "mLDFA", "mMPTA"].map((key) => ({ key, value: 85 }))];
  assert.equal(Array.from(exported.selectPlanningLogRows(long, "tka", "AMA"), (row) => row.key).join(","), "mLDFA,mMPTA,HKA,VCA,JLCA,AMA");
  assert.equal(rows.length, 7);
});

test("Planning Log shows available manual measurements when core values are unavailable", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({ key: String(index), value: index, sourceId: String(index) }));
  assert.equal(exported.selectPlanningLogRows(rows, "hip").length, 4);
  assert.equal(exported.selectPlanningLogRows(rows, "foot", "6").length, 5);
});

test("summary preserves both the edited and selected measurement and avoids estimated mechanical substitutions", () => {
  const rows = [
    { key: "aLDFA", value: 82 },
    { key: "aMPTA", value: 81 },
    { key: "aTFA", value: 169 },
    { key: "mLDFA", value: 88, estimated: true },
    { key: "mMPTA", value: 83 },
    { key: "MAD", value: 12, sourceId: "hka:12:MAD" },
    { key: "mFCL", value: 9 },
  ];
  const visible = exported.selectPlanningLogRows(rows, "tka", "hka:12", "mFCL");
  assert.equal(Array.from(visible, (row) => row.key).join(","), "aLDFA,mMPTA,aTFA,mFCL,MAD");
  assert.equal(exported.isPlanningMeasurementSelected(rows[5], "hka:1"), false);
});

test("search includes displayed cutting labels and estimates", () => {
  assert.equal(exported.matchesPlanningMeasurement({ key: "mFCL" }, "medial femur"), true);
  assert.equal(exported.matchesPlanningMeasurement({ key: "VCA", estimated: true }, "vca perkiraan"), true);
  assert.equal(exported.matchesPlanningMeasurement({ key: "VCA" }, "perkiraan"), false);
});

const test = require("node:test");
const assert = require("node:assert/strict");

const sizing = import("../src/lib/preOpSizing.mjs");

test("maps catalog sizes to their components, including an insert with a tibial label", async () => {
  const { getCatalogComponentSizes } = await sizing;
  const items = [
    { type: "knee", label: "Femoral AP", size: 5 },
    { type: "knee", label: "Tibial baseplate", size: "B" },
    { type: "knee", label: "Tibial PE Insert", size: 11 },
    { type: "stem", label: "Avenir AP", size: 4 },
    { type: "cup", label: "Cup AP Size 54" },
    { type: "cup", label: "Acetabular Cup Template Sheet", size: "46-60" },
  ];
  assert.deepEqual(getCatalogComponentSizes(items, "tka"), { femoral: "5", tibial: "B", insert: "11" });
  assert.deepEqual(getCatalogComponentSizes(items, "tha"), { stem: "4", cup: "54" });
});

test("normalizes hyphen variants and parses inclusive size ranges", async () => {
  const { normalizeSizeValue, parseSizeSelection } = await sizing;
  assert.equal(normalizeSizeValue(" 2 – 3 "), "2-3");
  assert.deepEqual(parseSizeSelection("2-3"), {
    kind: "range", min: 2, max: 3, label: "2-3",
  });
  assert.equal(parseSizeSelection("3-2"), null);
});

test("compares actual values against range boundaries inclusively", async () => {
  const { compareActualToSelection, parseSizeSelection } = await sizing;
  const range = parseSizeSelection("2-3");
  assert.equal(compareActualToSelection(range, 2).inRange, true);
  assert.equal(compareActualToSelection(range, 3).inRange, true);
  assert.equal(compareActualToSelection(range, 4).diff, 1);
  assert.equal(compareActualToSelection(range, 1).diff, -1);
});

test("reads structured range and legacy implant-label selections", async () => {
  const { getPrimarySizeSelection } = await sizing;
  assert.deepEqual(getPrimarySizeSelection({
    procedure: "Total Knee Arthroplasty (TKA)",
    preOpComponents: { femoral: "2-3" },
  }), { kind: "range", min: 2, max: 3, label: "2-3" });
  assert.deepEqual(getPrimarySizeSelection({
    procedure: "Total Knee Arthroplasty (TKA)",
    implantLabel: "Femoral Component: 3-4 · Tibial Component: 2",
  }), { kind: "range", min: 3, max: 4, label: "3-4" });
});

test("compares actual TKA components against planned values including ranges", async () => {
  const { getCaseSizeMatch } = await sizing;
  const result = getCaseSizeMatch({
    procedure: "Total Knee Arthroplasty (TKA)",
    preOpComponents: { femoral: "2-3", tibial: "3-4", insert: "10" },
    actualImplantLabel: "Femoral Component: 3 · Tibial Component: 5 · Insert PE: 10 mm",
  });
  assert.deepEqual(result.comparisons.map(({ key, planned, actual, matched }) => ({ key, planned, actual, matched })), [
    { key: "femoral", planned: "2-3", actual: "3", matched: true },
    { key: "tibial", planned: "3-4", actual: "5", matched: false },
    { key: "insert", planned: "10", actual: "10", matched: true },
  ]);
  assert.equal(result.matched, false);
  assert.equal(result.matchedCount, 2);
});

test("uses procedure-specific primary actual size for THA and hemi cases", async () => {
  const { getCaseSizeMatch } = await sizing;
  const tha = getCaseSizeMatch({
    procedure: "Total Hip Arthroplasty (THA)",
    preOpComponents: { cup: "52", stem: "4-5" },
    actualSizeNum: 52,
    actualImplantLabel: "Femoral Stem: 5",
  });
  assert.equal(tha.matched, true);
  assert.deepEqual(tha.comparisons.map((item) => item.key), ["cup", "stem"]);

  const hemi = getCaseSizeMatch({
    procedure: "Hemiarthroplasty Hip",
    preOpComponents: { head: "46-48" },
    actualSizeNum: 48,
  });
  assert.equal(hemi.matched, true);
});

test("does not report a match until both planned and actual sizes exist", async () => {
  const { getCaseSizeMatch } = await sizing;
  assert.equal(getCaseSizeMatch({
    procedure: "TKA",
    preOpComponents: { femoral: "2-3" },
  }), null);
});

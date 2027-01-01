// Test modules using the native TS loader on recent Node, or TypeScript on Node 20.
const fs = require("node:fs");
const path = require("node:path");
function loadModule(name) {
  const filename = path.join(
    __dirname,
    "../src/lib/coronalPlanner",
    name + ".ts",
  );
  if (process.features?.typescript) return require(filename);
  const ts = require("typescript");
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  Function(
    "exports",
    "require",
    outputText,
  )(exports, (id) =>
    id.startsWith("./")
      ? loadModule(id.replace(/^\.\//, "").replace(/\.ts$/, ""))
      : require(id),
  );
  return exports;
}
const assert = require("node:assert/strict");
const test = require("node:test");
const { angle, sub, dot, rotate, measureBone, measureHka, planCut, scaleMm } =
  loadModule("geometry");
const { demo } = loadModule("demo");
const close = (a, b, tol = 1e-8) => {
  assert.notEqual(a, null);
  assert.notEqual(a, undefined);
  assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
};
const d = demo("ap");
const f = measureBone(d.points, "ap", "femur", true);
const t = measureBone(d.points, "ap", "tibia", true);
const mm = scaleMm(d.points, d.knownMm);
test("AP measures aLDFA and aMPTA; does not fabricate mechanical axes", () => {
  close(f.anatomicalAngle, 83.9);
  close(t.anatomicalAngle, 83.2);
  close(f.inclination, 6.1);
  close(t.inclination, 6.8);
  assert.equal(f.mechanicalAngle, null);
  assert.equal(t.mechanicalAngle, null);
  assert.equal(f.vca, null);
});
test("mirroring produces identical anatomical angles", () => {
  const p = demo("ap", false).points;
  close(measureBone(p, "ap", "femur", false).anatomicalAngle, 83.9);
  close(measureBone(p, "ap", "tibia", false).anatomicalAngle, 83.2);
  assert.equal(measureBone(p, "ap", "femur", true), null);
});
test("AP mechanical target requires explicit offset", () => {
  const opts = {
    targetKind: "mechanical",
    targetAngle: 90,
    assumedOffset: null,
    mmPerPixel: mm,
    reference: "medial",
    depthMm: 9,
  };
  assert.equal(planCut(f, "femur", true, opts), null);
  const p = planCut(f, "femur", true, {
    ...opts,
    assumedOffset: 6,
  });
  close(p.targetAnatomical, 84);
  close(p.guideSigned, 6);
  close(p.medialMm, 9);
  close(p.change, 0.1);
  assert.equal(p.offsetSource, "assumed");
});
test("tibial cut horizontal: lateral is deeper for medial low plateau", () => {
  const p = planCut(t, "tibia", true, {
    targetKind: "anatomical",
    targetAngle: 90,
    assumedOffset: null,
    mmPerPixel: mm,
    reference: "lateral",
    depthMm: 9,
  });
  close(p.lateralMm, 9);
  close(p.medialMm, 9 - 116 * mm * Math.tan((6.8 * Math.PI) / 180));
  close(p.differenceMm, 116 * mm * Math.tan((6.8 * Math.PI) / 180));
  close(dot(sub(p.latProjection, p.medProjection), p.normal), 0);
});
test("femoral cut reference and mirror preserve signed distances", () => {
  const opt = {
    targetKind: "anatomical",
    targetAngle: 84,
    assumedOffset: null,
    mmPerPixel: mm,
    reference: "medial",
    depthMm: 9,
  };
  const p = planCut(f, "femur", true, opt);
  const q = planCut(
    measureBone(demo("ap", false).points, "ap", "femur", false),
    "femur",
    false,
    opt,
  );
  close(p.medialMm, 9);
  close(q.medialMm, 9);
  close(p.lateralMm, q.lateralMm);
  close(angle(p.direction, f.axis), 84);
  close(dot(sub(p.medProjection, f.med), p.direction), 0);
});
test("no calibration means no mm measurements or cut location", () => {
  const p = planCut(t, "tibia", true, {
    targetKind: "anatomical",
    targetAngle: 90,
    assumedOffset: null,
    mmPerPixel: null,
    reference: "lateral",
    depthMm: 9,
  });
  assert.equal(p.through, null);
  assert.equal(p.medialMm, null);
  assert.equal(p.widthMm, null);
  assert.equal(scaleMm({}, 50), null);
  assert.equal(
    scaleMm(
      {
        calA: {
          x: 1,
          y: 1,
        },
        calB: {
          x: 1,
          y: 1,
        },
      },
      50,
    ),
    null,
  );
});
test("negative depth result is preserved as outside-bone warning", () => {
  const p = planCut(t, "tibia", true, {
    targetKind: "anatomical",
    targetAngle: 90,
    assumedOffset: null,
    mmPerPixel: mm,
    reference: "lateral",
    depthMm: 0,
  });
  assert.ok(p.medialMm < 0);
  close(p.lateralMm, 0);
});
test("long-leg VCA and target alignment from exact landmarks", () => {
  const p = {
    ...d.points,
    knee: {
      x: 210,
      y: 285,
    },
    hip: {
      x: 210 - 400 * Math.tan((6 * Math.PI) / 180),
      y: -115,
    },
    ankle: {
      x: 210,
      y: 685,
    },
  };
  const m = measureBone(p, "long", "femur", true);
  close(m.vca, 6);
  close(m.mechanicalOffset, 6);
  close(m.mechanicalAngle, 89.9);
  // VCA is the offset, not a second measurement of it.
  close(m.anatomicalAngle + m.vca, m.mechanicalAngle);
  const cut = planCut(m, "femur", true, {
    targetKind: "mechanical",
    targetAngle: 90,
    assumedOffset: 99,
    mmPerPixel: mm,
    reference: "medial",
    depthMm: 9,
  });
  close(cut.guideSigned, 6);
  close(cut.targetMechanical, 90);
  close(angle(m.mechanicalAxis, cut.direction), 90);
  assert.equal(cut.offsetSource, "measured");
});
test("HKA internal and signed deformity; mirror and neutral", () => {
  const p = {
    hip: {
      x: 100,
      y: 0,
    },
    knee: {
      x: 120,
      y: 200,
    },
    ankle: {
      x: 100,
      y: 400,
    },
  };
  const h = measureHka(p, true);
  assert.ok(h.varus > 0);
  close(h.included, 180 - h.varus);
  const mirror = {
    hip: {
      x: 200,
      y: 0,
    },
    knee: {
      x: 180,
      y: 200,
    },
    ankle: {
      x: 200,
      y: 400,
    },
  };
  close(measureHka(mirror, false).varus, h.varus);
  close(
    measureHka(
      {
        hip: {
          x: 100,
          y: 0,
        },
        knee: {
          x: 100,
          y: 200,
        },
        ankle: {
          x: 100,
          y: 400,
        },
      },
      true,
    ).included,
    180,
  );
  assert.equal(measureHka({}, true), null);
});
test("missing or reversed landmarks not silently accepted", () => {
  assert.equal(measureBone({}, "ap", "femur", true), null);
  assert.equal(
    measureBone(
      {
        ...d.points,
        fProx: d.points.fDist,
        fDist: d.points.fProx,
      },
      "ap",
      "femur",
      true,
    ),
    null,
  );
});
test("rotations maintain length and orthogonal normals", () => {
  close(
    dot(
      rotate(
        {
          x: 0,
          y: 1,
        },
        90,
      ),
      {
        x: 0,
        y: 1,
      },
    ),
    0,
  );
});

const { fromCanvas } = loadModule("seed");
const raw = {
  mode: "knee-ap",
  side: "left",
  femoralProximal: { x: 210, y: 85 },
  femoralDistal: { x: 210, y: 205 },
  tibialProximal: { x: 210, y: 340 },
  tibialDistal: { x: 210, y: 475 },
  femCondyleMedial: { x: 150, y: 275 },
  femCondyleLateral: { x: 270, y: 265 },
  tibPlateauMedial: { x: 150, y: 305 },
  tibPlateauLateral: { x: 270, y: 295 },
  hip: { x: 200, y: 10 },
  knee: { x: 210, y: 285 },
  ankle: { x: 210, y: 530 },
  axisReference: "estimated-ap",
};
const seed = {
  mode: "ap",
  side: "L",
  src: "blob:example",
  width: 420,
  height: 540,
  mmPerPixel: 0.5,
  rawLandmarks: raw,
};
test("canvas AP imports real local landmarks and calibration, not simulated hip/ankle", () => {
  const snap = fromCanvas(seed);
  assert.equal(Object.keys(snap.points).length, 8);
  assert.equal(snap.points.hip, undefined);
  assert.equal(snap.points.ankle, undefined);
  assert.equal(snap.inheritedScale, 0.5);
  assert.equal(snap.medialLeft, true);
  assert.notEqual(snap.points.fMed, raw.femCondyleMedial);
});
test("crop, wrong side or mode cannot silently import old coordinates", () => {
  assert.deepEqual(fromCanvas({ ...seed, cropped: true }).points, {});
  assert.equal(fromCanvas({ ...seed, cropped: true }).inheritedScale, null);
  assert.deepEqual(fromCanvas({ ...seed, side: "R" }).points, {});
  assert.deepEqual(fromCanvas({ ...seed, mode: "long" }).points, {});
});
test("long-leg raw centers are imported, out-of-bounds coordinates are excluded", () => {
  const snap = fromCanvas({
    ...seed,
    mode: "long",
    rawLandmarks: {
      ...raw,
      mode: "jla",
      axisReference: "actual",
      ankle: { x: 210, y: 550 },
    },
  });
  assert.deepEqual(snap.points.hip, raw.hip);
  assert.deepEqual(snap.points.knee, raw.knee);
  assert.equal(snap.points.ankle, undefined);
});
test("reject invalid image or invalid calibration", () => {
  assert.equal(fromCanvas({ ...seed, src: null }), null);
  assert.equal(fromCanvas({ ...seed, width: 0 }), null);
  assert.equal(fromCanvas({ ...seed, mmPerPixel: -1 }).inheritedScale, null);
});

const { newCase, matches, copyPoint, pairAvailable, results, exportCase } =
  loadModule("workspace");
const { hitCoronalPoint, drawCoronalOverlay } = loadModule("overlay");
const workspaceSeed = {
  ...seed,
  imageId: "image-1",
  cropId: "full",
  imageName: "AP-synthetic.png",
};
test("workspace captures independent data on the active canvas; requires explicit orientation confirmation", () => {
  const data = newCase(workspaceSeed);
  assert.equal(results(data).f, null);
  data.orientationConfirmed = true;
  close(
    results(data).f.anatomicalAngle,
    measureBone(data.points, "ap", "femur", true).anatomicalAngle,
  );
  const next = copyPoint(data, "fMed", { x: 120, y: 300 });
  assert.notDeepEqual(next.points.fMed, data.points.fMed);
  assert.deepEqual(raw.femCondyleMedial, { x: 150, y: 275 });
  assert.ok(matches(data, workspaceSeed));
  assert.equal(
    matches(data, { ...workspaceSeed, cropId: "10:10:200:200" }),
    false,
  );
  assert.equal(matches(data, { ...workspaceSeed, imageId: "image-2" }), false);
  assert.equal(matches(data, { ...workspaceSeed, side: "R" }), false);
  const exported = exportCase(next);
  assert.equal(exported.imageId, undefined);
  assert.equal(exported.imageName, undefined);
  assert.equal(exported.src, undefined);
});
test("comparison requires distinct images of same confirmed side; AP assumptions remain labeled", () => {
  const ap = {
    ...newCase(workspaceSeed),
    orientationConfirmed: true,
    fOffset: 6,
  };
  const longSeed = {
    ...workspaceSeed,
    mode: "long",
    imageId: "image-2",
    imageName: "long-synthetic.png",
    height: 940,
    rawLandmarks: {
      ...raw,
      mode: "jla",
      axisReference: "actual",
      ankle: { x: 210, y: 880 },
    },
  };
  const long = { ...newCase(longSeed), orientationConfirmed: true };
  assert.equal(pairAvailable({ ap, long }), true);
  assert.equal(
    pairAvailable({ ap, long: { ...long, imageId: ap.imageId } }),
    false,
  );
  assert.equal(pairAvailable({ ap, long: { ...long, side: "R" } }), false);
  assert.equal(
    pairAvailable({ ap, long: { ...long, orientationConfirmed: false } }),
    false,
  );
  assert.equal(results(ap).f.vca, null);
  assert.equal(results(ap).hka, null);
  close(results(ap).amF, results(ap).f.anatomicalAngle + 6);
  assert.ok(results(long).hka);
});
test("rotation of original raster preserves measurements and projected hit testing", () => {
  const points = Object.fromEntries(
    Object.entries(d.points).map(([k, p]) => [k, rotate(p, 90)]),
  );
  close(
    measureBone(points, "ap", "femur", true).anatomicalAngle,
    f.anatomicalAngle,
  );
  close(
    measureBone(points, "ap", "tibia", true).anatomicalAngle,
    t.anatomicalAngle,
  );
  const c = newCase(workspaceSeed),
    project = (x, y) => ({ x: 500 - 2 * y, y: 2 * x + 20 }),
    q = project(c.points.fMed.x, c.points.fMed.y);
  assert.equal(hitCoronalPoint(c, project, q, false), "fMed");
  assert.equal(
    hitCoronalPoint(c, project, { x: -999, y: -999 }, true),
    undefined,
  );
});
test("crop never copies potentially stale coordinates or scale; verified scale is explicit", () => {
  const c = newCase({
    ...workspaceSeed,
    cropped: true,
    cropId: "30:40:300:400",
    width: 300,
    height: 400,
  });
  assert.deepEqual(c.points, {});
  assert.equal(results(c).mm, null);
  const next = copyPoint(c, "calA", { x: -10, y: 500 });
  assert.deepEqual(next.points.calA, { x: 0, y: 400 });
  assert.equal(next.scaleSource, "manual");
  assert.equal(results(next).mm, null);
});
test("overlay paints the exact primary-canvas projected points, with no second canvas", () => {
  const c = {
    ...newCase(workspaceSeed),
    orientationConfirmed: true,
    fTarget: { kind: "anatomical", angle: 84, depth: 9, reference: "medial" },
  };
  const strokes = [],
    widths = [],
    labels = [],
    bands = [],
    ctx = {
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      clip() {
        bands.push(true);
      },
      moveTo(x, y) {
        strokes.push([x, y]);
      },
      lineTo(x, y) {
        strokes.push([x, y]);
      },
      stroke() {
        widths.push(this.lineWidth);
      },
      fill() {},
      arc() {},
      setLineDash() {},
      measureText() {
        return { width: 30 };
      },
      fillRect() {
        assert.fail("measurement label must have no background");
      },
      fillText(text) {
        labels.push(text);
      },
    };
  drawCoronalOverlay(
    ctx,
    c,
    (x, y) => ({ x: x * 2 + 10, y: y * 2 + 20 }),
    { reference: true, mechanical: true, actual: true, cut: true },
    "fMed",
    "both",
    4.5,
  );
  assert.ok(widths.includes(4.5));
  assert.ok(bands.length > 0);
  assert.ok(labels.some((text) => /^M 9\.0 mm$/.test(text)));
  assert.ok(
    labels.some((text) => text.startsWith("VCA ≈") && text.includes("asumsi")),
  );
  assert.ok(
    strokes.some(
      ([x, y]) =>
        x === c.points.fProx.x * 2 + 10 && y === c.points.fProx.y * 2 + 20,
    ),
  );
  bands.length = 0;
  labels.length = 0;
  drawCoronalOverlay(
    ctx,
    { ...c, inheritedScale: null, scaleSource: "none" },
    (x, y) => ({ x, y }),
    { reference: true, mechanical: true, actual: true, cut: true },
    "fMed",
  );
  assert.equal(bands.length, 0);
  assert.ok(!labels.some((text) => text.endsWith(" mm")));
});

test("quiet mode drops landmark dots and labels while the cut is dragged, and only those", () => {
  const c = {
    ...newCase(workspaceSeed),
    orientationConfirmed: true,
    fTarget: { kind: "anatomical", angle: 84, depth: 9, reference: "medial" },
  };
  const show = { reference: true, mechanical: true, actual: true, cut: true };
  const run = (quiet) => {
    const arcs = [],
      labels = [],
      segments = [];
    let from = null;
    const ctx = {
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      clip() {},
      moveTo(x, y) {
        from = [x, y];
      },
      lineTo(x, y) {
        segments.push([from, [x, y]]);
      },
      stroke() {},
      fill() {},
      arc(x, y) {
        arcs.push([x, y]);
      },
      setLineDash() {},
      measureText() {
        return { width: 30 };
      },
      fillRect() {},
      fillText(text) {
        labels.push(text);
      },
    };
    drawCoronalOverlay(
      ctx,
      c,
      (x, y) => ({ x, y }),
      show,
      "fMed",
      "both",
      2,
      undefined,
      true,
      quiet,
    );
    return { arcs, labels, segments };
  };
  const loud = run(false),
    quiet = run(true);
  // Landmark dots go; the cut handles stay, because they are what is being
  // dragged. So quiet keeps strictly fewer circles, and none of the ones it
  // keeps sits on a landmark.
  const placed = Object.values(c.points);
  const onLandmark = ([x, y]) =>
    placed.some((q) => Math.hypot(q.x - x, q.y - y) < 1e-9);
  assert.ok(loud.arcs.some(onLandmark));
  assert.ok(quiet.arcs.length > 0, "cut handles survive");
  assert.ok(quiet.arcs.length < loud.arcs.length);
  assert.ok(!quiet.arcs.some(onLandmark));
  // The floating measurement readouts go with them. Handle glyphs are not
  // readouts, so they stay with the handles they belong to.
  const readout = (t) => /[°]|mm|VCA/.test(t);
  assert.ok(loud.labels.some(readout));
  assert.deepEqual(quiet.labels.filter(readout), []);
  assert.deepEqual([...new Set(quiet.labels)], ["↻"]);
  // Every line stays: the joint line is what the resection is read against.
  assert.deepEqual(quiet.segments, loud.segments);
});

test("anatomical reference uses the true line intersection and a square marker", () => {
  const { jointReference } = loadModule("geometry");
  const a = { x: 2, y: 0 },
    b = { x: 4, y: 10 },
    m = { x: 0, y: 15 },
    l = { x: 20, y: 19 };
  const g = jointReference(a, b, m, l);
  assert.ok(g);
  close(g.pivot.x, 5.208333333333333);
  close(g.pivot.y, 16.041666666666668);
  close(dot(g.shaft, g.reference), 0);
  close(dot(sub(g.marker[1], g.marker[0]), sub(g.marker[2], g.marker[1])), 0);
  assert.ok(
    Math.hypot(g.shaftEnd.x - a.x, g.shaftEnd.y - a.y) >
      Math.hypot(b.x - a.x, b.y - a.y),
  );
  assert.equal(jointReference(a, b, { x: 0, y: 0 }, { x: 2, y: 10 }), null);
  assert.equal(jointReference(undefined, b, m, l), null);
});

test("split viewport mapping round-trips the same image landmarks", () => {
  const { splitProject, splitUnproject } = loadModule("overlay");
  const project = (x, y) => ({ x: 400 - 2 * y, y: 10 + 2 * x });
  const unproject = (x, y) => ({ x: (y - 10) / 2, y: (400 - x) / 2 });
  for (const bone of ["femur", "tibia"]) {
    const q = splitProject(project, bone, 800, 600)(30, 50);
    assert.deepEqual(splitUnproject(unproject, bone, 800, 600)(q.x, q.y), {
      x: 30,
      y: 50,
    });
  }
});

test("resection strip clips away negative depths and remains correct when mirrored", () => {
  const { resectionRegion } = loadModule("geometry");
  const med = { x: 0, y: 0 },
    lat = { x: 10, y: 10 },
    normal = { x: 0, y: 1 },
    through = { x: 0, y: 4 };
  const region = resectionRegion(med, lat, through, normal);
  assert.equal(region.length, 4);
  close(region[1].x, 4);
  close(region[1].y, 4);
  assert.ok(region.every((p) => p.y <= 4 + 1e-8));
  assert.deepEqual(resectionRegion(med, lat, { x: 0, y: -1 }, normal), []);
  const mirror = (p) => ({ x: -p.x, y: p.y });
  const mirrored = resectionRegion(
    mirror(med),
    mirror(lat),
    mirror(through),
    mirror(normal),
  );
  for (let i = 0; i < region.length; i++) {
    close(mirrored[i].x, -region[i].x);
    close(mirrored[i].y, region[i].y);
  }
});

test("cutting handle drags depth and angle independently without moving landmarks", () => {
  const { coronalCutHandles, hitCoronalCutHandle, moveCoronalCutTarget } =
    loadModule("overlay");
  const { sub, rotate, add, mul } = loadModule("geometry");
  const d = {
    ...newCase(workspaceSeed),
    orientationConfirmed: true,
    fTarget: { kind: "anatomical", angle: 84, depth: 9, reference: "medial" },
  };
  const snapshot = JSON.stringify(d.points);
  const handles = coronalCutHandles(d, "femur");
  const depth = handles.find((h) => h.kind === "depth"),
    angle = handles.find((h) => h.kind === "angle");
  assert.ok(depth && angle);
  const screen = (x, y) => ({ x: 2 * x + 31, y: 2 * y - 8 });
  assert.equal(
    hitCoronalCutHandle(
      d,
      screen,
      screen(depth.point.x, depth.point.y),
      false,
      "femur",
    ).kind,
    "depth",
  );
  const moved = moveCoronalCutTarget(depth, mul(depth.normal, 2 / depth.mm));
  close(moved.depth, 11);
  close(moved.angle, 84);
  const ray = sub(angle.point, angle.pivot);
  const rotated = moveCoronalCutTarget(
    angle,
    sub(rotate(ray, 5 * (angle.medialLeft ? 1 : -1)), ray),
  );
  close(rotated.angle, 89);
  close(rotated.depth, 9);
  assert.equal(JSON.stringify(d.points), snapshot);
  const uncalibrated = { ...d, scaleSource: "none", inheritedScale: null };
  assert.ok(
    !coronalCutHandles(uncalibrated, "femur").some((h) => h.kind === "depth"),
  );
});

test("transparent cut layer snapshot is drawn from the same image-coordinate bands", () => {
  const { coronalResectionBands, drawResectionSnapshot } =
    loadModule("overlay");
  const d = {
    ...newCase(workspaceSeed),
    orientationConfirmed: true,
    fTarget: { kind: "anatomical", angle: 84, depth: 9, reference: "medial" },
    tTarget: { kind: "anatomical", angle: 90, depth: 10, reference: "lateral" },
  };
  const bands = coronalResectionBands(
    d,
    {
      reference: true,
      mechanical: true,
      actual: true,
      cut: true,
      hatchOpacity: 0.5,
    },
    2,
  );
  assert.equal(bands.length, 2);
  assert.notEqual(bands[0].color, bands[1].color);
  const fills = [],
    strokes = [],
    noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    clip: noop,
    setLineDash: noop,
    fill() {
      fills.push(this.fillStyle);
    },
    stroke() {
      strokes.push(this.strokeStyle);
    },
  };
  for (const band of bands)
    assert.equal(
      drawResectionSnapshot(ctx, (x, y) => ({ x, y }), band),
      true,
    );
  assert.deepEqual(
    fills,
    bands.map((b) => b.color),
  );
  for (const band of bands) assert.ok(strokes.includes(band.color));
  assert.deepEqual(
    coronalResectionBands(
      { ...d, scaleSource: "none", inheritedScale: null },
      { reference: true, mechanical: true, actual: true, cut: true },
    ),
    [],
  );
});

test("combined resection layer has tight registered bounds including both outlines", () => {
  const { resectionSnapshotBounds, drawResectionSnapshot } =
    loadModule("overlay");
  const bands = [
    {
      bone: "femur",
      med: { x: 150, y: 280 },
      lat: { x: 250, y: 280 },
      through: { x: 200, y: 266 },
      normal: { x: 0, y: -1 },
      color: "#22C55E",
      lineWidth: 4,
    },
    {
      bone: "tibia",
      med: { x: 155, y: 310 },
      lat: { x: 255, y: 310 },
      through: { x: 200, y: 322 },
      normal: { x: 0, y: 1 },
      color: "#F97316",
      lineWidth: 2,
    },
  ];
  const bounds = resectionSnapshotBounds(bands, 1000, 1600);
  assert.deepEqual(bounds, { x: 147, y: 263, width: 110, height: 61 });
  assert.deepEqual(resectionSnapshotBounds([bands[0]], 1000, 1600), {
    x: 147,
    y: 263,
    width: 106,
    height: 20,
  });
  assert.deepEqual(resectionSnapshotBounds(bands, 252, 320), {
    x: 147,
    y: 263,
    width: 105,
    height: 57,
  });
  assert.equal(resectionSnapshotBounds([], 1000, 1600), null);
  const points = [],
    noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    clip: noop,
    setLineDash: noop,
    fill: noop,
    stroke: noop,
    moveTo: (x, y) => points.push({ x, y }),
    lineTo: noop,
  };
  for (const band of bands)
    drawResectionSnapshot(
      ctx,
      (x, y) => ({ x: x - bounds.x, y: y - bounds.y }),
      band,
    );
  assert.ok(points.some((point) => point.x === 3 && point.y === 17));
  assert.ok(points.some((point) => point.x === 8 && point.y === 47));
});

// --- Cortex landmarks, guided placement and cut preview ---
const { shaftSource, shaftIssues, boneRelations } = loadModule("geometry");
const { CORTEX_KEYS, KEY_HINT } = loadModule("demo");
const { keysFor, nextMissing, firstKey, removePoints, resetBone } =
  loadModule("workspace");
const { alignCuts, screenMotion } = loadModule("preview");
const emptySeed = (mode = "ap") => ({
  mode,
  side: "L",
  src: "x",
  width: 780,
  height: 981,
  imageId: "i",
  cropId: "full",
  imageName: "x",
  rawLandmarks: null,
  mmPerPixel: 0.35,
});
const AP_POINTS = {
  fProxM: [351, 80],
  fProxL: [432, 80],
  fDistM: [346, 300],
  fDistL: [434, 300],
  fMed: [318, 634],
  fLat: [450, 616],
  tProxM: [337, 840],
  tProxL: [429, 840],
  tDistM: [331, 960],
  tDistL: [398, 960],
  tMed: [318, 638],
  tLat: [460, 638],
};
const fill = (points, seed = emptySeed(), mirror = false) =>
  Object.entries(points).reduce(
    (c, [k, [x, y]]) => copyPoint(c, k, { x: mirror ? 780 - x : x, y }),
    { ...newCase(seed), medialLeft: !mirror, orientationConfirmed: true },
  );

test("cortex pairs give shaft midpoints and the existing engine measures them", () => {
  const c = fill(AP_POINTS),
    r = results(c);
  assert.equal(c.shaftMethod, "cortex");
  assert.deepEqual(c.points.fProx, { x: 391.5, y: 80 });
  assert.deepEqual(c.points.tDist, { x: 364.5, y: 960 });
  close(r.f.anatomicalAngle, 81.8, 0.06);
  close(r.t.anatomicalAngle, 81.2, 0.06);
  assert.equal(r.femurShaft, "cortex");
  assert.equal(r.hka, null);
  close(r.atfa, r.f.inclination - r.t.inclination - r.jlca, 1e-8);
  assert.ok(r.atfa < 0 && r.jlca > 0);
});
test("mirrored cortex landmarks keep every signed value", () => {
  const a = results(fill(AP_POINTS)),
    b = results(fill(AP_POINTS, { ...emptySeed(), side: "R" }, true));
  for (const k of ["atfa", "jlca"]) close(a[k], b[k]);
  close(a.f.anatomicalAngle, b.f.anatomicalAngle);
  close(a.t.anatomicalAngle, b.t.anatomicalAngle);
});
test("moving one cortex point moves its midpoint; deleting it removes the derived centre", () => {
  const c = copyPoint(fill(AP_POINTS), "fProxL", { x: 442, y: 80 });
  assert.equal(c.points.fProx.x, 396.5);
  const gone = removePoints(c, ["fProxL"]);
  assert.equal(gone.points.fProx, undefined);
  assert.ok(gone.points.fProxM && gone.points.fDist);
  assert.equal(results(gone).f, null);
  assert.equal(removePoints(c, ["fMed"]).inheritedScale, 0.35);
});
test("saved manual midpoints stay usable and never create cortex points", () => {
  const c = newCase(workspaceSeed);
  assert.equal(c.shaftMethod, "midpoint");
  const switched = { ...c, shaftMethod: "cortex", orientationConfirmed: true };
  assert.equal(shaftSource(switched.points, "femur"), "manual");
  for (const k of ["fProxM", "fProxL", "tDistM", "tDistL"])
    assert.equal(switched.points[k], undefined);
  assert.deepEqual(
    results(switched).f,
    results({ ...c, orientationConfirmed: true }).f,
  );
  const manual = copyPoint(fill(AP_POINTS), "fProx", { x: 390, y: 90 });
  assert.equal(manual.points.fProxM, undefined);
  assert.equal(shaftSource(manual.points, "femur"), "mixed");
});
test("guide walks 12 AP or 15 Long Leg landmarks and never enters calibration by itself", () => {
  let c = newCase(emptySeed());
  const seen = [];
  for (let k = firstKey(c); k && !c.points[k]; k = nextMissing(c, k) ?? k) {
    seen.push(k);
    c = copyPoint(c, k, { x: AP_POINTS[k][0], y: AP_POINTS[k][1] });
  }
  assert.deepEqual(seen, CORTEX_KEYS);
  assert.equal(seen.length, 12);
  assert.equal(c.scaleSource, "canvas");
  assert.equal(nextMissing(c, "calA"), "calB");
  assert.equal(
    keysFor("long", "cortex").filter((k) => !k.startsWith("cal")).length,
    15,
  );
  for (const k of keysFor("long", "cortex")) assert.ok(KEY_HINT[k]);
});
test("bone reset leaves the other bone and the scale untouched", () => {
  const c = resetBone(fill(AP_POINTS), "femur");
  assert.ok(!Object.keys(c.points).some((k) => k.startsWith("f")));
  assert.equal(shaftSource(c.points, "tibia"), "cortex");
  assert.equal(c.inheritedScale, 0.35);
});
test("cortex quality warnings", () => {
  const p = fill(AP_POINTS).points;
  assert.deepEqual(shaftIssues(p, "femur", true), []);
  const edit = (k, x, y) => copyPoint(fill(AP_POINTS), k, { x, y }).points;
  assert.ok(
    shaftIssues(edit("fProxL", 432, 130), "femur", true).includes("oblique"),
  );
  assert.ok(shaftIssues(p, "femur", false).includes("swapped"));
  const near = fill({
    ...AP_POINTS,
    fDistM: [351, 85],
    fDistL: [432, 85],
  }).points;
  assert.deepEqual(shaftIssues(near, "femur", true), ["too-close"]);
  const short = fill({
    ...AP_POINTS,
    fDistM: [351, 140],
    fDistL: [432, 140],
  }).points;
  assert.deepEqual(shaftIssues(short, "femur", true), ["short"]);
  assert.deepEqual(boneRelations({}, true), { atfa: null, jlca: null });
});
const planned = (c, f = 84, t = 90) => ({
  ...c,
  fTarget: { kind: "anatomical", angle: f, depth: 9, reference: "medial" },
  tTarget: { kind: "anatomical", angle: t, depth: 9, reference: "lateral" },
});
test("cut preview makes both planes parallel and yields the planned aTFA, left and right", () => {
  for (const c of [
    fill(AP_POINTS),
    fill(AP_POINTS, { ...emptySeed(), side: "R" }, true),
  ]) {
    const g = alignCuts(planned(c)),
      p = c.points;
    close(g.atfa, 6);
    assert.equal(g.hka, null);
    const moved = { ...p, tProx: g.move(p.tProx), tDist: g.move(p.tDist) };
    close(boneRelations(moved, c.medialLeft).atfa, 6, 1e-6);
    const a = g.move(g.tibia.medProjection),
      b = g.move(g.tibia.latProjection);
    close(dot(sub(b, a), g.femur.normal), 0, 1e-6);
    close(dot(sub(g.femurCentre, a), g.femur.normal) * 0.35, 18, 1e-6);
  }
  const c = planned(fill(AP_POINTS));
  assert.equal(alignCuts({ ...c, inheritedScale: null }), null);
  assert.equal(
    alignCuts({ ...c, tTarget: { ...c.tTarget, depth: null } }),
    null,
  );
  assert.equal(alignCuts({ ...c, orientationConfirmed: false }), null);
});
test("simulated HKA appears only with measured Long Leg centres, never from an AP assumption", () => {
  assert.equal(
    alignCuts({ ...planned(fill(AP_POINTS)), fOffset: 6, tOffset: 0 }).hka,
    null,
  );
  const c = fill(
    { ...AP_POINTS, hip: [340, 5], knee: [388, 630], ankle: [350, 975] },
    emptySeed("long"),
  );
  const neutral = {
    kind: "mechanical",
    angle: 90,
    depth: 9,
    reference: "medial",
  };
  close(alignCuts({ ...c, fTarget: neutral, tTarget: neutral }).hka, 180);
});
test("preview screen motion equals the image motion under zoom, pan, rotation and flip", () => {
  const g = alignCuts(planned(fill(AP_POINTS)));
  const project = (x, y) => {
    const q = rotate({ x: -1.7 * x + 90, y: 1.7 * y - 40 }, 23);
    return { x: q.x + 12, y: q.y - 7 };
  };
  const [a, b, c, e, tx, ty] = screenMotion(project, g.move);
  for (const p of [
    { x: 10, y: 20 },
    { x: 400, y: 900 },
  ]) {
    const s = project(p.x, p.y),
      m = g.move(p),
      t = project(m.x, m.y);
    close(a * s.x + c * s.y + tx, t.x, 1e-6);
    close(b * s.x + e * s.y + ty, t.y, 1e-6);
  }
});

// --- Saved cases and handoff to Reseksi Tulang ---
const { restoreCase } = loadModule("workspace");
const {
  alignBonePlan,
  bonePlanFromCoronal,
  anatomyLocked,
} = require("../src/lib/hka/bonePreview.mjs");
const { solve, saveComparison } = require("../src/lib/hka/boneResection.mjs");
test("a saved case is restored after JSON round trip, only for the same image geometry", () => {
  const { imageId, ...saved } = JSON.parse(
    JSON.stringify(planned(fill(AP_POINTS))),
  );
  const seed = { ...emptySeed(), imageId: "after-reload" };
  const c = restoreCase(saved, seed);
  assert.equal(c.imageId, "after-reload");
  assert.ok(matches(c, seed));
  assert.deepEqual(c.points, fill(AP_POINTS).points);
  assert.equal(c.fTarget.depth, 9);
  for (const change of [
    { width: 781 },
    { side: "R" },
    { mode: "long" },
    { cropId: "1:2:3:4" },
  ])
    assert.equal(restoreCase(saved, { ...seed, ...change }), null);
  assert.equal(restoreCase(undefined, seed), null);
  assert.equal(
    restoreCase(saved, { ...seed, mmPerPixel: 0.5 }).inheritedScale,
    0.5,
  );
  assert.equal(
    restoreCase({ ...saved, points: { fMed: { x: null, y: 2 } } }, seed).points
      .fMed,
    undefined,
  );
});
test("handoff gives Reseksi Tulang the same angles, thickness and preview, left and right", () => {
  for (const c of [
    fill(AP_POINTS),
    fill(AP_POINTS, { ...emptySeed(), side: "R" }, true),
  ].map((c) => planned(c))) {
    const r = results(c),
      plan = bonePlanFromCoronal(c, undefined);
    assert.ok(plan.confirmed && !plan.needsReview);
    const f = solve(plan.femur, true, plan.left, 0.35),
      t = solve(plan.tibia, false, plan.left, 0.35);
    close(f.actual, r.f.anatomicalAngle);
    close(t.actual, r.t.anatomicalAngle);
    close(f.target, 84);
    close(t.target, 90);
    close(f.m, r.fp.medialMm);
    close(f.l, r.fp.lateralMm);
    close(t.m, r.tp.medialMm);
    close(t.l, r.tp.lateralMm);
    const a = alignCuts(c),
      b = alignBonePlan(plan, 0.35, null);
    close(b.atfa, a.atfa);
    close(b.rotation, a.rotation);
    const p = { x: 300, y: 900 };
    close(b.move(p).x, a.move(p).x);
    close(b.move(p).y, a.move(p).y);
    assert.equal(b.hka, null);
  }
});
test("handoff keeps instruments and scenarios of an existing plan and respects locks", () => {
  const c = planned(fill(AP_POINTS)),
    first = bonePlanFromCoronal(c, undefined);
  const existing = {
    ...first,
    femur: { ...first.femur, angle: 3, depth: 12, ref: "l" },
    scenarios: { A: saveComparison(first, 0.35, false) },
  };
  const next = bonePlanFromCoronal(
    copyPoint(c, "fMed", { x: 318, y: 620 }),
    existing,
  );
  assert.equal(next.femur.angle, 3);
  assert.equal(next.femur.depth, 12);
  assert.equal(next.femur.ref, "l");
  assert.deepEqual(next.scenarios, existing.scenarios);
  assert.deepEqual(next.femur.m, { x: 318, y: 620 });
  assert.equal(
    bonePlanFromCoronal({ ...c, orientationConfirmed: false }, undefined),
    null,
  );
  assert.equal(anatomyLocked(undefined), false);
  assert.equal(
    anatomyLocked({
      ...first,
      tibia: {
        ...first.tibia,
        layers: { ...first.tibia.layers, Axis: { locked: true } },
      },
    }),
    true,
  );
});
test("Reseksi preview needs calibration and reports HKA only from real Long Leg centres", () => {
  const plan = bonePlanFromCoronal(planned(fill(AP_POINTS)), undefined);
  assert.equal(alignBonePlan(plan, null, null), null);
  assert.equal(alignBonePlan({ ...plan, needsReview: true }, 0.35, null), null);
  const centres = {
    hip: { x: 340, y: 5 },
    knee: { x: 388, y: 630 },
    ankle: { x: 350, y: 975 },
  };
  assert.equal(alignBonePlan(plan, 0.35, centres).hka, null);
  assert.equal(
    alignBonePlan({ ...plan, long: true }, 0.35, {
      ...centres,
      axisReference: "estimated-ap",
    }).hka,
    null,
  );
  const c = planned(
    fill(
      { ...AP_POINTS, hip: [340, 5], knee: [388, 630], ankle: [350, 975] },
      emptySeed("long"),
    ),
  );
  close(
    alignBonePlan(bonePlanFromCoronal(c, undefined), 0.35, centres).hka,
    alignCuts(c).hka,
  );
});
test("compact overlay shows only angles and sides, and no target before a depth is chosen", () => {
  const texts = [],
    ctx = new Proxy(
      {
        canvas: { width: 780, height: 981 },
        measureText: () => ({ width: 40 }),
        fillText: (t) => texts.push(t),
      },
      {
        get: (o, k) => (k in o ? o[k] : () => {}),
        set: (o, k, v) => ((o[k] = v), true),
      },
    );
  const show = {
    reference: true,
    mechanical: true,
    actual: true,
    cut: true,
    thickness: true,
    compact: true,
  };
  loadModule("overlay").drawCoronalOverlay(
    ctx,
    fill(AP_POINTS),
    (x, y) => ({ x, y }),
    show,
    "fMed",
  );
  assert.deepEqual(texts.sort(), ["LAT", "M", "aLDFA 81.8°", "aMPTA 81.2°"]);
});

test("coronal centre handle translates the full shaft and its measured cortex points", () => {
  const {
    coronalLineCenters,
    hitCoronalLineCenter,
    moveCoronalLineCenter,
    setBoneLayerVisible,
    boneLayerVisible,
  } = loadModule("overlay");
  const c = fill(AP_POINTS);
  const show = { reference: true, actual: true, mechanical: true, cut: true };
  const centers = coronalLineCenters(c, "both", show);
  assert.equal(centers.length, 4);
  const shaft = centers.find((center) => center.points.fProx);
  assert.ok(shaft);
  const project = (x, y) => ({ x: 20 + 2 * y, y: 30 - 2 * x });
  assert.deepEqual(
    hitCoronalLineCenter(
      c,
      project,
      project(shaft.point.x, shaft.point.y),
      false,
      "femur",
      show,
    ),
    shaft,
  );
  const moved = moveCoronalLineCenter(shaft, { x: 12, y: 8 }, c);
  for (const [key, point] of Object.entries(shaft.points)) {
    assert.deepEqual(moved[key], { x: point.x + 12, y: point.y + 8 });
  }
  assert.deepEqual(moved.fMed, c.points.fMed);
  assert.deepEqual(moved.tDist, c.points.tDist);
  assert.equal(shaftSource(moved, "femur"), "cortex");
  close(
    results({ ...c, points: moved }).f.anatomicalAngle,
    results(c).f.anatomicalAngle,
  );
  const hidden = setBoneLayerVisible(show, "femur", "reference", false);
  assert.equal(boneLayerVisible(hidden, "tibia", "reference"), true);
  assert.equal(coronalLineCenters(c, "both", hidden).length, 3);
  assert.equal(
    hitCoronalLineCenter(
      c,
      project,
      project(shaft.point.x, shaft.point.y),
      false,
      "femur",
      hidden,
    ),
    undefined,
  );
});

test("three cortical levels fit an axis through all three centres and preserve original landmarks", () => {
  const { measurementLandmarks } = loadModule("workspace");
  const { threeCortexAxis } = loadModule("geometry");
  const { CORTEX3_KEYS } = loadModule("demo");
  const middle = {
    fMidM: [365, 170],
    fMidL: [455, 170],
    tMidM: [345, 900],
    tMidL: [415, 900],
  };
  const c = { ...fill({ ...AP_POINTS, ...middle }), shaftMethod: "cortex3" };
  assert.equal(CORTEX3_KEYS.length, 16);
  assert.deepEqual(c.points.fMid, { x: 410, y: 170 });
  assert.deepEqual(c.points.tMid, { x: 380, y: 900 });
  const measured = measurementLandmarks(c);
  const fit = threeCortexAxis(c.points, "femur");
  assert.deepEqual(measured.fProx, fit.prox);
  assert.notDeepEqual(measured.fProx, c.points.fProx);
  assert.equal(results(c).femurShaft, "cortex3");
  assert.notEqual(
    results(c).f.anatomicalAngle,
    results({ ...c, shaftMethod: "cortex" }).f.anatomicalAngle,
  );
  const missing = removePoints(c, ["fMidL"]);
  assert.equal(results(missing).f, null);
  assert.ok(results(missing).t);
  const mirrored = {
    ...fill({ ...AP_POINTS, ...middle }, { ...emptySeed(), side: "R" }, true),
    shaftMethod: "cortex3",
  };
  close(results(c).f.anatomicalAngle, results(mirrored).f.anatomicalAngle);
  close(results(c).t.anatomicalAngle, results(mirrored).t.anatomicalAngle);
  const restored = restoreCase(JSON.parse(JSON.stringify(c)), emptySeed());
  assert.deepEqual(restored.points, c.points);
  assert.equal(restored.shaftMethod, "cortex3");
  const transferred = bonePlanFromCoronal(planned(c), undefined);
  close(
    solve(transferred.femur, true, transferred.left, 0.35).actual,
    results(c).f.anatomicalAngle,
  );
});

test("cut result uses the planned planes unchanged while correction keeps the existing motion", () => {
  const { cutPreview } = loadModule("preview");
  const c = planned(fill(AP_POINTS));
  const aligned = alignCuts(c);
  const exact = cutPreview(aligned, "cut");
  assert.deepEqual(exact.femur, aligned.femur);
  assert.deepEqual(exact.tibia, aligned.tibia);
  assert.equal(exact.rotation, 0);
  assert.deepEqual(exact.move(exact.tibiaCentre), exact.tibiaCentre);
  assert.notDeepEqual(aligned.move(aligned.tibiaCentre), aligned.tibiaCentre);
  assert.equal(cutPreview(aligned, "aligned"), aligned);
  assert.equal(cutPreview(aligned, false), null);
  assert.equal(cutPreview(null, "cut"), null);
});

test("each cortex diameter has a gold solid bar and three corresponding markers", () => {
  const {
    drawCortexDiameter,
    coronalCortexCenters,
    hitCoronalLineCenter,
    moveCoronalLineCenter,
  } = loadModule("overlay");
  const c = fill(AP_POINTS);
  const show = { reference: true, actual: true, cut: true, mechanical: true };
  const centers = coronalCortexCenters(c, "both", show);
  assert.equal(centers.length, 4);
  const center = centers.find((x) => x.points.fProxM);
  const hit = hitCoronalLineCenter(
    c,
    (x, y) => ({ x, y }),
    center.point,
    false,
    "femur",
    show,
  );
  assert.deepEqual(hit, center);
  const moved = moveCoronalLineCenter(hit, { x: 5, y: 3 }, c);
  assert.deepEqual(moved.fDist, c.points.fDist);
  assert.deepEqual(moved.fProx, {
    x: c.points.fProx.x + 5,
    y: c.points.fProx.y + 3,
  });
  const strokes = [],
    dots = [],
    dashes = [],
    noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    fill: noop,
    stroke() {
      strokes.push(this.strokeStyle);
    },
    setLineDash(d) {
      dashes.push(d);
    },
    arc(x, y, r) {
      dots.push([x, y, r]);
    },
  };
  drawCortexDiameter(
    ctx,
    (x, y) => ({ x, y }),
    { x: 20, y: 50 },
    { x: 80, y: 50 },
    "#22D3EE",
    2,
  );
  assert.ok(strokes.includes("#D9B947"));
  assert.deepEqual(dashes, [[]]);
  assert.deepEqual(dots.slice(0, 3), [
    [20, 50, 5],
    [80, 50, 5],
    [50, 50, 4],
  ]);
});

test("real cut fragments keep the existing planes and remove the joint region in image coordinates", () => {
  const { alignPlanes, realCutPolygons, cutPreview } = loadModule("preview");
  const f = {
    direction: { x: 1, y: 0 },
    normal: { x: 0, y: -1 },
    medProjection: { x: 40, y: 140 },
    latProjection: { x: 260, y: 140 },
  };
  const t = {
    direction: { x: 1, y: 0 },
    normal: { x: 0, y: 1 },
    medProjection: { x: 40, y: 170 },
    latProjection: { x: 260, y: 170 },
  };
  const aligned = alignPlanes(
    f,
    t,
    0.5,
    { femur: {}, tibia: {} },
    { atfa: 0, hka: null },
  );
  const g = realCutPolygons(aligned, 300, 400);
  assert.deepEqual(g.rectangle, [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
    { x: 300, y: 400 },
    { x: 0, y: 400 },
  ]);
  close(Math.max(...g.femur.map((p) => p.y)), 140);
  close(Math.min(...g.tibia.map((p) => p.y)), 170);
  close(Math.min(...g.femur.map((p) => p.x)), 0);
  close(Math.max(...g.tibia.map((p) => p.x)), 300);
  assert.deepEqual(realCutPolygons(cutPreview(aligned, "cut"), 300, 400), g);
  assert.equal(realCutPolygons(null, 300, 400), null);
  const crossed = alignPlanes(
    f,
    {
      ...t,
      direction: { x: 1, y: -0.5 },
      normal: { x: 0.5, y: 1 },
      medProjection: { x: 40, y: 185 },
      latProjection: { x: 260, y: 75 },
    },
    0.5,
    { femur: {}, tibia: {} },
    { atfa: 0, hka: null },
  );
  const split = realCutPolygons(crossed, 300, 400);
  const d = (p, c, n) =>
    ((p.x - c.x) * n.x + (p.y - c.y) * n.y) / Math.hypot(n.x, n.y);
  for (const p of split.femur) {
    const fDistance = d(p, crossed.femurCentre, f.normal);
    assert.ok(fDistance >= -1e-7);
    assert.ok(
      fDistance >= d(p, crossed.tibiaCentre, crossed.tibia.normal) - 1e-7,
    );
  }
  for (const p of split.tibia) {
    const tDistance = d(p, crossed.tibiaCentre, crossed.tibia.normal);
    assert.ok(tDistance >= -1e-7);
    assert.ok(tDistance >= d(p, crossed.femurCentre, f.normal) - 1e-7);
  }
});

test("saved resection guides retain the original cut orientation and separately controlled visibility", () => {
  const {
    resectionGuideSpecs,
    coronalResectionBands,
    drawResectionSnapshot,
    drawCoronalOverlay,
  } = loadModule("overlay");
  const c = planned(fill(AP_POINTS));
  const show = {
    reference: true,
    actual: true,
    mechanical: true,
    cut: false,
    hatch: true,
    thickness: true,
  };
  const bands = coronalResectionBands(c, show, 2);
  const band = bands.find((b) => b.bone === "femur");
  const guides = resectionGuideSpecs(
    band,
    { prox: c.points.fProx, dist: c.points.fDist },
    { axis: "#22D3EE", reference: "#67E8F9", joint: "#A3E635" },
    { axis: true, joint: true, reference: true, cut: false },
  );
  assert.equal(guides.length, 4);
  const cut = guides.find((g) => g.resectionGuide === "femur:cut");
  assert.equal(cut.hidden, true);
  assert.equal(
    guides.find((g) => g.resectionGuide === "femur:reference").type,
    "perpendicularGuide",
  );
  for (const p of [
    { x: cut.x1, y: cut.y1 },
    { x: cut.x2, y: cut.y2 },
  ])
    close(dot(sub(p, band.through), band.normal), 0);
  const strokes = [],
    fills = [],
    noop = () => {};
  const ctx = new Proxy(
    {
      canvas: { width: 780, height: 981 },
      measureText: () => ({ width: 40 }),
      fill() {
        fills.push(this.fillStyle);
      },
      stroke() {
        strokes.push(this.strokeStyle);
      },
    },
    {
      get: (o, k) => (k in o ? o[k] : noop),
      set: (o, k, v) => ((o[k] = v), true),
    },
  );
  drawResectionSnapshot(ctx, (x, y) => ({ x, y }), band, false);
  assert.equal(
    strokes.length,
    2,
    "hatch stripes only, no separate cut outline",
  );
  assert.ok(fills.includes(band.color));
  fills.length = 0;
  drawCoronalOverlay(ctx, c, (x, y) => ({ x, y }), show, "fMed");
  assert.ok(
    fills.includes(band.color),
    "hatch stays visible even when cutting line is hidden",
  );
});

test("primary coronal wizard tracks cortical progress and active illustration points", () => {
  const { coronalLandmarkProgress, coronalWorkflowMetrics } =
    loadModule("workspace");
  const { coronalGuidePoint, coronalGuideImage } = loadModule("demo");
  for (const mode of ["ap", "long"]) {
    for (const method of ["cortex", "cortex3", "manual"]) {
      for (const key of coronalLandmarkProgress(null, mode, method).keys) {
        for (const side of ["L", "R"]) {
          const guide = coronalGuideImage(mode, side);
          const medialLeft = coronalGuidePoint(key, side, true, mode);
          const medialRight = coronalGuidePoint(key, side, false, mode);
          assert.ok(medialLeft && medialRight, key);
          assert.equal(medialLeft.x + medialRight.x, guide.width);
          assert.equal(medialLeft.y, medialRight.y);
          assert.ok(medialLeft.x >= 0 && medialLeft.x <= guide.width && medialLeft.y >= 0 && medialLeft.y <= guide.height, key);
          assert.match(guide.src, /\.jpg$/);
          assert.ok(guide.sourceUrl && guide.licenseUrl);
        }
      }
    }
  }
  assert.equal(coronalLandmarkProgress(null, "ap").complete, false);
  assert.equal(coronalLandmarkProgress(fill(AP_POINTS), "ap").complete, true);
  const metrics = coronalWorkflowMetrics(fill(AP_POINTS));
  assert.ok(metrics.some((row) => row.metric === "VCA" && row.estimated));
  assert.ok(
    !metrics.some((row) => ["HKA", "mLDFA", "mMPTA"].includes(row.metric)),
  );
});

test("automatic hatch snapshots split into individual femur and tibia layers", () => {
  const { planIndividualHatchLayers, isSavedResectionHatch } =
    loadModule("overlay");
  const scope = "left-ap";
  const base = { id: 1, name: "Real Cut · Femur" };
  const combined = {
    id: 2,
    resectionArtifact: "auto-hatch",
    resectionScope: scope,
    resectionBandKeys: ["f", "t"],
    hidden: false,
  };
  const other = { ...combined, id: 3, resectionScope: "right-ap" };
  const femur = { ...combined, id: 4, resectionBandKeys: ["f"], hidden: true };
  const migrated = planIndividualHatchLayers(
    [base, combined, other, femur],
    scope,
    ["f", "t"],
  );
  assert.deepEqual(migrated.retained, [base, other, femur]);
  assert.deepEqual(migrated.missing, ["t"]);
  const tibia = { ...femur, id: 5, resectionBandKeys: ["t"], hidden: false };
  const complete = planIndividualHatchLayers(
    [...migrated.retained, tibia],
    scope,
    ["f", "t"],
  );
  assert.deepEqual(complete.missing, []);
  assert.equal(complete.retained.find((layer) => layer.id === 4).hidden, true);
  assert.equal(isSavedResectionHatch(base), false);
  assert.equal(isSavedResectionHatch(femur), true);
  const manual = { ...combined, resectionArtifact: "hatch" };
  const separate = planIndividualHatchLayers([manual], scope, ["f", "t"]);
  assert.deepEqual(separate.missing, ["f", "t"]);
  assert.equal(separate.retained[0].hidden, true);
});

test("saved hatch layer can be reconstructed without a PNG while preserving its transforms", () => {
  const { createResectionHatchLayer, restoreResectionHatchLayer } =
    loadModule("overlay");
  const band = {
    bone: "femur",
    med: { x: 150, y: 280 },
    lat: { x: 250, y: 280 },
    through: { x: 200, y: 266 },
    normal: { x: 0, y: -1 },
    color: "#22C55E",
    lineWidth: 4,
    opacity: 0.65,
  };
  const originalDocument = global.document;
  const fills = [];
  const noop = () => {};
  const context = {
    scale: noop,
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    clip: noop,
    setLineDash: noop,
    fill() {
      fills.push(this.fillStyle);
    },
    stroke: noop,
  };
  global.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => context,
      toDataURL: () => "data:image/png;base64,synthetic",
    }),
  };
  try {
    const layer = createResectionHatchLayer({
      bands: [band],
      id: 7,
      scope: "left-ap",
      imageWidth: 1000,
      imageHeight: 1600,
    });
    assert.ok(layer.imageSrc.startsWith("data:image/png"));
    const { image, ...metadata } = layer;
    const saved = JSON.parse(
      JSON.stringify({
        ...metadata,
        imageSrc: "",
        centerX: 212,
        rotation: 15,
        hidden: true,
        groupId: "my-group",
      }),
    );
    const restored = restoreResectionHatchLayer(saved, 1000, 1600);
    assert.equal(restored.id, 7);
    assert.equal(restored.centerX, 212);
    assert.equal(restored.rotation, 15);
    assert.equal(restored.hidden, true);
    assert.equal(restored.groupId, "my-group");
    assert.deepEqual(restored.resectionRaster, layer.resectionRaster);
    assert.equal(restored.image.width, layer.image.width);
    assert.ok(restored.imageSrc.startsWith("data:image/png"));
    const legacy = restoreResectionHatchLayer(
      { ...saved, resectionRaster: null },
      1000,
      1600,
    );
    assert.ok(legacy.imageSrc.startsWith("data:image/png"));
    assert.equal(legacy.resectionRaster.bands[0].color, band.color);
    assert.deepEqual(fills, [band.color, band.color, band.color]);
  } finally {
    if (originalDocument === undefined) delete global.document;
    else global.document = originalDocument;
  }
});

test("restoring landmarks rejects a different named X-ray even when its geometry matches", () => {
  const saved = JSON.parse(JSON.stringify(planned(fill(AP_POINTS))));
  assert.equal(
    restoreCase(saved, { ...emptySeed(), imageName: "different-patient.png" }),
    null,
  );
  assert.ok(restoreCase(saved, { ...emptySeed(), imageId: "reloaded" }));
});

test("resection visibility stays within the active image scope and selected bone", () => {
  const { setResectionHatchVisibility, setResectionCutVisibility } =
    loadModule("overlay");
  const f = {
    id: 1,
    resectionArtifact: "hatch",
    resectionBone: "femur",
    resectionScope: "left-ap",
    hidden: false,
  };
  const t = { ...f, id: 2, resectionBone: "tibia" };
  const other = { ...f, id: 3, resectionScope: "right-ap" };
  const combined = { ...f, id: 4, resectionBone: "combined" };
  const layers = setResectionHatchVisibility(
    [f, t, other, combined],
    "left-ap",
    false,
    "femur",
  );
  assert.deepEqual(
    layers.map((l) => l.hidden),
    [true, false, false, true],
  );
  assert.equal(layers[2], other);
  const lines = [
    { id: 1, resectionGuide: "left-ap:femur:cut" },
    { id: 2, resectionGuide: "left-ap:tibia:cut" },
    { id: 3, resectionGuide: "right-ap:femur:cut" },
    { id: 4, resectionGuide: "left-ap:femur:joint" },
  ];
  const next = setResectionCutVisibility(lines, "left-ap", false, "femur");
  assert.equal(next[0].hidden, true);
  assert.equal(next[1], lines[1]);
  assert.equal(next[2], lines[2]);
  assert.equal(next[3], lines[3]);
});

test("landmark reset and navigation can focus the currently visible bone", () => {
  const { firstKey, resetBone } = loadModule("workspace");
  const { displayKeys } = loadModule("overlay");
  const d = resetBone(fill(AP_POINTS), "tibia");
  const visible = displayKeys(d, "tibia");
  assert.ok(visible.includes(firstKey(d, visible)));
  assert.ok(firstKey(d, visible).startsWith("t"));
});

test("VCA keeps its sign when the anatomical axis lies medial to the mechanical", () => {
  // A hip centre on the wrong side produces exactly this, so an unsigned
  // reading would hide a landmark mistake behind a plausible number.
  const leg = (vca) => {
    const rad = (vca * Math.PI) / 180;
    return {
      fProx: { x: 0, y: -300 },
      fDist: { x: 0, y: -40 },
      fMed: { x: 0, y: 0 },
      fLat: { x: 65, y: -65 * Math.tan((9 * Math.PI) / 180) },
      hip: { x: -400 * Math.sin(rad), y: -400 * Math.cos(rad) },
      knee: { x: 0, y: 0 },
      ankle: { x: 0, y: 400 },
    };
  };
  for (const want of [6, 2, 0, -2, -6]) {
    const m = measureBone(leg(want), "long", "femur", true);
    close(m.vca, want);
    close(m.vca, m.mechanicalOffset);
    // mLDFA = aLDFA + VCA has to hold on both sides of zero.
    close(m.anatomicalAngle + m.vca, m.mechanicalAngle);
  }
  // Mirroring reports the same clinical sign, not a mirrored one.
  const mirrored = (vca) => {
    const p = leg(vca);
    return {
      ...p,
      fLat: { x: -p.fLat.x, y: p.fLat.y },
      hip: { x: -p.hip.x, y: p.hip.y },
    };
  };
  for (const want of [6, -6])
    close(measureBone(mirrored(want), "long", "femur", false).vca, want);
  // Knee AP still refuses to invent any of it.
  const ap = measureBone(leg(6), "ap", "femur", true);
  assert.equal(ap.vca, null);
  assert.equal(ap.mechanicalOffset, null);
});

test("identical coronal geometry reuses the calculation and invalidates when inputs change", () => {
  const data = fill(AP_POINTS);
  const first = results(data);
  assert.equal(results(data), first);
  data.fTarget = { ...data.fTarget, depth: 9 };
  const changedTarget = results(data);
  assert.notEqual(changedTarget, first);
  data.points.fMed = { x: data.points.fMed.x, y: data.points.fMed.y + 8 };
  const changedPoint = results(data);
  assert.notEqual(changedPoint, changedTarget);
  assert.notEqual(changedPoint.f.anatomicalAngle, changedTarget.f.anatomicalAngle);
  assert.equal(results(data), changedPoint);
});

test("review resumes the saved Coronal tab with landmarks and cuts intact", () => {
  const { coronalReviewTab, restoreCase } = loadModule("workspace");
  const seed = emptySeed();
  const original = fill(AP_POINTS, seed);
  assert.equal(coronalReviewTab(original), "Hasil");
  assert.equal(coronalReviewTab(newCase(seed)), "Titik");
  const review = { tab: "Simulasi", active: "tMed", display: "tibia", lineWidth: 3, showExisting: true, placing: true, previewing: false, show: { reference: false, actual: true, mechanical: true, cut: true } };
  const updated = { ...original, fTarget: { ...original.fTarget, depth: 9 }, review };
  const restored = restoreCase(updated, { ...seed, imageId: "reopened" });
  assert.equal(coronalReviewTab(restored), "Simulasi");
  assert.equal(coronalReviewTab(restored, "Titik"), "Titik");
  assert.deepEqual(restored.review, review);
  assert.deepEqual(restored.points, original.points);
  assert.equal(restored.fTarget.depth, 9);
  assert.equal(restoreCase(updated, { ...seed, mode: "long" }), null);
  assert.equal(restoreCase(updated, { ...seed, side: "R" }), null);
});

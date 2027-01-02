const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  initialPlan,
  solve,
  translate,
  rotate,
  moveHandle,
  scenario,
  settings,
} = require("../src/lib/hka/boneResection.mjs");
const { boneOverlay } = require("../src/lib/hka/boneOverlay.mjs");
const near = (a, b, tol = 1e-7) =>
  assert.ok(Math.abs(a - b) < tol, a + " != " + b);
function joint(angle = 85, width = 65, f = true, left = true) {
  const b = initialPlan(300, 300, left, false)[f ? "femur" : "tibia"];
  return {
    ...b,
    depth: 9,
    m: { x: 0, y: 0 },
    l: {
      x: left ? width : -width,
      y: -width * Math.tan(((90 - angle) * Math.PI) / 180),
    },
  };
}
test("A: parallel femoral cut", () => {
  const r = solve(joint(), true, true, 1);
  near(r.actual, 85);
  near(r.target, 85);
  near(r.m, 9);
  near(r.l, 9);
  near(r.t.y, 0);
});
test("B/D: anatomical rays, mirrored AP and switched reference", () => {
  for (const left of [true, false]) {
    const b = joint(82.6, 65, true, left),
      r = solve(b, true, left, 1);
    near(r.actual, 82.6);
    near(r.change, 2.4);
    near(r.m, 9);
    near(r.l, 6.3, 0.06);
    assert.equal(r.cut.x > 0, left);
    assert.ok(r.cut.y < 0);
    near(solve({ ...b, ref: "l" }, true, left, 1).l, 9);
  }
});
test("C: lateral tibial depth", () => {
  const b = joint(87.9, 70, false),
    r = solve(b, false, true, 1);
  near(r.actual, 87.9);
  near(r.target, 90);
  near(r.m, 6.4, 0.05);
  near(r.l, 9);
  near(solve({ ...b, angle: -3 }, false, true, 1).target, 93);
});
test("E/F: no scale, independent IM rod and invalid landmarks", () => {
  const b = joint(),
    r = solve(b, true, true, null);
  near(r.actual, 85);
  assert.equal(r.m, null);
  assert.equal(r.l, null);
  const q = solve(
    { ...b, follow: false, tip: { x: 120, y: 40 } },
    true,
    true,
    1,
  );
  near(q.actual, r.actual);
  assert.notEqual(q.target, r.target);
  for (const patch of [
    { a: b.b },
    { l: b.m },
    { follow: false, tip: b.entry },
    { l: { x: NaN, y: 1 } },
  ])
    assert.equal(solve({ ...b, ...patch }, true, true, 1), null);
  assert.ok(solve(joint(60), true, true, 1).l < 0);
});
test("rotated axis translation preserves angle, locked plane versus anchor", () => {
  const b = joint(82.6);
  for (const key of ["a", "b", "m", "l"]) b[key] = rotate(b[key], 43);
  const r = solve(b, true, true, 0.5),
    moved = translate(b, 12),
    q = solve(moved, true, true, 0.5);
  near(r.actual, 82.6);
  near(q.actual, r.actual);
  near(q.m, 9);
  const fixed = solve({ ...moved, fixed: r.origin }, true, true, 0.5);
  for (const k of ["m", "l"])
    near(fixed[k] - r[k], 6 * Math.cos((5 * Math.PI) / 180));
  near(solve({ ...moved, offset: 4 }, true, true, 0.5).m, 11);
  assert.notEqual(
    solve(moveHandle(b, "m", { x: 0, y: 2 }), true, true, 0.5).actual,
    r.actual,
  );
});
test("overlay hit targets follow zoom/pan, scenario JSON retains settings and shared landmarks", () => {
  const p = initialPlan(400, 600, true, true);
  p.confirmed = true;
  p.scenarios.A = { femur: settings(p.femur), tibia: settings(p.tibia) };
  p.femur.angle = 7;
  p.femur = moveHandle(p.femur, "center", { x: 4, y: 7 });
  const copy = JSON.parse(JSON.stringify(p)),
    q = scenario(copy, "A");
  assert.equal(q.femur.angle, 5);
  assert.deepEqual(q.femur.m, p.femur.m);
  const project = (x, y) => ({ x: 3 * y + 21, y: 15 - 3 * x });
  const hit = boneOverlay(null, p, null, project, "Anatomy").find(
    (h) => h.key === "m",
  );
  near(hit.x, project(p.femur.m.x, p.femur.m.y).x);
  p.femur.layers.Joint.locked = true;
  assert.ok(
    !boneOverlay(null, p, null, project, "Anatomy").some(
      (h) => h.name === "femur" && h.key === "center",
    ),
  );
});

test("locked plane survives serialization, undo and redo of one drag on both sides", () => {
  for (const left of [false, true]) {
    const start = initialPlan(400, 600, left, false);
    start.confirmed = true;
    start.femur.fixed = solve(start.femur, true, left, 0.25).origin;
    const snapshot = JSON.stringify(start);
    const end = {
      ...start,
      femur: moveHandle(start.femur, "center", { x: 18, y: 20 }),
    };
    assert.equal(JSON.stringify(start), snapshot);
    const undo = JSON.parse(snapshot),
      redo = JSON.parse(JSON.stringify(end));
    const before = solve(undo.femur, true, left, 0.25),
      after = solve(redo.femur, true, left, 0.25);
    assert.deepEqual(before.origin, after.origin);
    near(before.m, 10);
    near(after.m, 10 + 5 * Math.cos((5 * Math.PI) / 180));
    near(after.target, before.target);
  }
});
test("uncalibrated result exports angles only and calibrated canvas draws the signed distances", () => {
  const plan = initialPlan(300, 400, true, false);
  plan.confirmed = true;
  const labels = [],
    fonts = [],
    state = [];
  const noop = () => {};
  const ctx = {
    save() {
      state.push(this.font);
    },
    restore() {
      this.font = state.pop();
    },
    beginPath: noop,
    closePath: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillRect: () => assert.fail("measurement label must have no background"),
    moveTo: noop,
    lineTo: noop,
    setLineDash: noop,
    measureText: () => ({ width: 10 }),
    fillText(t) {
      labels.push(t);
      fonts.push(this.font);
    },
    arc: noop,
    canvas: { height: 400 },
  };
  const draw = (tab, scale) => {
    labels.length = 0;
    fonts.length = 0;
    boneOverlay(ctx, plan, scale, (x, y) => ({ x, y }), tab);
  };
  // Every reading now sits on the bone it describes: one plate per bone, and
  // no second copy at the canvas edge.
  const degrees = () =>
    labels.filter((t) => t.includes("°") && !t.startsWith("VCA ≈"));
  const inline = () =>
    labels.filter((t) => /valgus|varus|netral/.test(t)).sort();
  for (const tab of ["Anatomy", "Cutting"]) {
    draw(tab, 0.3);
    assert.equal(inline().length, 2, tab);
    // Every stage that displays a cut supports direct thickness labels.
    // The summary of target angles remains on the cutting/result stages.
    assert.equal(
      labels.some((t) => t.includes("→")),
      tab === "Cutting",
    );
    assert.equal(
      labels.some((t) => t.includes("mm")),
      true,
    );
    assert.equal(
      fonts[labels.findIndex((t) => t.startsWith("aLDFA"))],
      "600 11px system-ui",
    );
    assert.equal(
      fonts[labels.findIndex((t) => t.startsWith("VCA ≈"))],
      "700 13px system-ui",
    );
  }
  // M and L captions were removed outside the Anatomy tab, where the points
  // are not draggable anyway.
  draw("Cutting", 0.3);
  assert.deepEqual(
    labels.filter((t) => t === "M" || t === "LAT"),
    [],
  );
  draw("Anatomy", 0.3);
  assert.ok(labels.some((t) => t.startsWith("VCA ≈") && t.includes("asumsi")));
  assert.deepEqual(
    labels.filter((t) => t === "M" || t === "LAT"),
    ["M", "LAT", "M", "LAT"],
  );
  for (const scale of [null, 0, -1, Infinity, 0.3]) {
    draw("Result", scale);
    assert.equal(degrees().length, 4, "two rows per bone");
    assert.ok(labels.some((t) => t.includes("aLDFA")));
    assert.equal(
      labels.some((t) => t.includes("mm")),
      scale === 0.3,
    );
    assert.equal(
      labels.some((t) => t.includes("belum dikalibrasi")),
      scale !== 0.3,
    );
  }
  // The default plan is perpendicular on both bones, so both inline readings
  // say neutral rather than guessing a direction from a zero sign.
  draw("Result", 0.3);
  assert.deepEqual(inline(), [
    "aLDFA 90.0° · JLI 0.0° netral",
    "aMPTA 90.0° · JLI 0.0° netral",
  ]);
  // Tilt the femoral joint line 9 deg up toward lateral: aLDFA 81, valgus.
  plan.femur = {
    ...plan.femur,
    l: {
      x: plan.femur.l.x,
      y:
        plan.femur.m.y -
        (plan.femur.l.x - plan.femur.m.x) * Math.tan((9 * Math.PI) / 180),
    },
  };
  draw("Result", 0.3);
  assert.ok(inline().includes("aLDFA 81.0° · JLI 9.0° valgus"));
  // The numbers toggle now hides the plates themselves, and with them the
  // drag target, since there is nothing left to drag.
  plan.hideSummary = true;
  draw("Result", 0.3);
  assert.deepEqual(degrees(), []);
  assert.deepEqual(
    boneOverlay(null, plan, 0.3, (x, y) => ({ x, y }), "Result").filter(
      (h) => h.key === "tag",
    ),
    [],
  );
  plan.hideSummary = false;
  // Hiding the joint layer is what removes a bone's inline reading.
  plan.femur.layers.Joint.visible = false;
  draw("Result", 0.3);
  assert.equal(inline().length, 1);
  assert.ok(inline()[0].startsWith("aMPTA"));
});

test("dragging a segment preserves its orientation and respects endpoint priority and locks", () => {
  const { pickBoneHandle } = require("../src/lib/hka/boneOverlay.mjs");
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  const hit = (x, y, tab = "Anatomy") =>
    pickBoneHandle(
      boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), tab),
      { x, y },
      true,
    );
  const b = p.femur;
  assert.equal(hit(151, 283).key, "center");
  assert.equal(hit(115, 279).key, "m");
  assert.equal(hit(201, 161).key, "axis");
  const axis = moveHandle(b, "axis", { x: 17, y: 4 });
  near(axis.a.x, b.a.x + 17);
  near(axis.b.y, b.b.y + 4);
  const plane = hit(153, 257, "Cutting");
  assert.equal(plane.key, "plane");
  const shifted = moveHandle(b, plane.key, { x: 0, y: -10 }, plane.normal);
  const before = solve(b, true, true, 0.5),
    after = solve(shifted, true, true, 0.5);
  near(before.target, after.target);
  near(after.m - before.m, 5 * Math.cos(Math.PI / 36));
  p.femur.layers.Cut.locked = true;
  assert.equal(hit(153, 257, "Cutting"), null);
});

const {
  calculate,
  startMode,
  position,
  saveComparison,
  comparison,
  projectLandmark,
  dot,
  sub,
} = require("../src/lib/hka/boneResection.mjs");
const {
  mechanicalComparison,
} = require("../src/lib/hka/angularRedistribution.ts");
const fixed = { mode: "fixed-transfer", deltaDeg: 3 };
const residual = {
  mode: "residual-tibial-target",
  targetTibialVarusDeg: 3,
  transferToFemur: true,
  independentFemoralDeg: 3.5,
};
function model(config, left = true) {
  return {
    ...initialPlan(300, 300, left, false),
    confirmed: true,
    femur: joint(86.5, 65, true, left),
    tibia: joint(82.6, 70, false, left),
    angularRedistribution: config,
  };
}
test("G–J, V: transfer and residual do not mean the same thing", () => {
  for (const [config, delta, f, t, diff, dist] of [
    [fixed, 3, 6.5, 4.4, 2.1, [9, 12.4, 5.3, 9]],
    [residual, 4.4, 7.9, 3, 4.9, [9, 14, 3.6, 9]],
  ]) {
    const { angles: a, manual: m, candidate: c } = calculate(model(config), 1);
    near(a.originalDifference, -3.9);
    near(a.sum, 10.9);
    near(a.difference, diff);
    near(a.delta, delta);
    near(c.femur.target, 90 - f);
    near(c.tibia.target, 90 - t);
    const values = (x) =>
      [x.femur.m, x.femur.l, x.tibia.m, x.tibia.l].map((n) => +n.toFixed(1));
    assert.deepEqual(values(m), [9, 10.7, -0.1, 9]);
    assert.equal(m.tibia.status, "plane-misses-landmark");
    assert.deepEqual(values(c), dist);
  }
  near(
    calculate(model({ ...residual, transferToFemur: false }), 1).angles.femur,
    3.5,
  );
  near(
    calculate(model({ ...residual, targetTibialVarusDeg: 9 }), 1).angles.delta,
    -1.6,
  );
  near(calculate(model({ ...fixed, deltaDeg: -2 }), 1).angles.femur, 1.5);
  near(calculate(model({ ...fixed, deltaDeg: 0 }), 1).angles.tibia, 7.4);
  assert.equal(calculate(model({ ...fixed, deltaDeg: NaN }), 1).angles, null);
});
test("K–P, T: local frame, projections, mechanical arithmetic and invalid inputs", () => {
  for (const left of [false, true]) {
    const p = model(residual, left);
    for (const n of ["femur", "tibia"])
      for (const k of ["a", "b", "m", "l"]) p[n][k] = rotate(p[n][k], 123);
    const r = calculate(p, 1);
    near(r.angles.delta, 4.4);
    near(r.candidate.femur.l, 14, 0.05);
    for (const n of ["femur", "tibia"]) {
      const q = r.candidate[n],
        foot = projectLandmark(p[n].m, q);
      near(dot(sub(foot, q.origin), q.normal), 0);
      near(dot(sub(foot, p[n].m), q.cut), 0);
    }
    assert.equal(calculate(p, null).candidate.tibia.m, null);
    p.tibia.l = p.tibia.m;
    assert.equal(calculate(p, 1).angles, null);
  }
  assert.equal(mechanicalComparison(false, 87, 87), null);
  for (const n of [87, 89])
    assert.deepEqual(mechanicalComparison(true, n, n), { aHKA: 0, JLO: 2 * n });
});
test("Q: both independent guide offsets are subtracted without changing the inputs", () => {
  for (const left of [true, false]) {
    const p = model(residual, left);
    for (const n of ["femur", "tibia"]) {
      const b = p[n];
      b.follow = false;
      b.entry = { x: 0, y: 0 };
      b.tip = rotate({ x: 0, y: n === "femur" ? -100 : 100 }, left ? -2 : 2);
    }
    const old = JSON.stringify(p),
      r = calculate(p, 1);
    near(r.manual.femur.target, 83);
    near(r.candidate.femur.guide, 5.9);
    near(r.candidate.tibia.guide, 1);
    assert.equal(old, JSON.stringify(p));
  }
});
test("R–S: center pivot vs frozen plane on both bones", () => {
  for (const n of ["femur", "tibia"]) {
    const p = model(fixed),
      b = p[n],
      f = n === "femur",
      r = calculate(p, 1).manual[n];
    for (const mode of ["anchor", "fixed", "plane"]) {
      p[n] = translate(position(b, r, mode), 2);
      const moved = calculate(p, 1).manual[n];
      near(
        moved[b.ref],
        9 +
          (mode === "anchor"
            ? 0
            : (f ? 2 : -2) * Math.cos((b.angle * Math.PI) / 180)),
      );
      p[n].angle += 4;
      const { manual, candidate } = calculate(p, 1);
      near(manual[n].target, r.target - (mode === "plane" ? 0 : 4));
      if (mode === "fixed")
        assert.deepEqual(candidate[n].origin, manual[n].origin);
      if (mode === "plane") assert.equal(candidate[n], undefined);
    }
  }
});
test("U, W: legacy mode, initial defaults, comparison snapshot survives JSON", () => {
  const p = model(undefined),
    r = calculate(p, 0.5);
  assert.equal(r.angles, null);
  const config = startMode(residual.mode, r.manual);
  near(config.targetTibialVarusDeg, 7.4);
  near(config.independentFemoralDeg, 5);
  assert.equal(config.transferToFemur, false);
  p.angularRedistribution = residual;
  p.scenarios.A = saveComparison(p, 1, true);
  p.femur = translate(p.femur, 25);
  p.angularRedistribution = { mode: "off" };
  near(comparison(JSON.parse(JSON.stringify(p)), "A", 0.1).femur.l, 14, 0.05);
  p.femur.a = null;
  assert.equal(calculate(p, 1).manual.femur, null);
});
test("W: numerical export, warning signs, preset status and local frame agree with live geometry", () => {
  const { report, guideStatus } = require("../src/lib/hka/boneResection.mjs");
  const p = model(residual);
  p.scenarios.B = saveComparison(p, 1, true);
  const saved = JSON.parse(JSON.stringify(report(p, 1, "L", false)));
  assert.equal(saved.schema, "zakzav.bone-resection/4");
  assert.equal(saved.frame, "local-anatomical");
  assert.match(saved.summary, /M -0.1/);
  assert.match(saved.summary, /tibia M negatif/);
  // Candidate 7.9° is a continuous simulation value between quick presets;
  // manual 5° matches a preset.
  assert.match(
    guideStatus(p, "femur", saved.candidate.femur),
    /^Setelan manual 7\.9° · di luar preset simulasi$/,
  );
  assert.match(
    guideStatus(p, "femur", saved.manual.femur),
    /^Sesuai preset simulasi 5\.0°$/,
  );
  for (const q of [saved.manual.tibia, saved.candidate.tibia])
    assert.equal(guideStatus(p, "tibia", q), "Tibia tidak punya preset sudut");
  assert.equal(guideStatus(p, "femur", null), "Tidak tersedia");
  near(saved.comparisons.B.tibia.m, saved.candidate.tibia.m);
  near(saved.candidate.femur.guide, 7.9);
  assert.deepEqual(saved.inputs.angularRedistribution, residual);
  assert.equal(saved.inputs.femur.angle, 5);
  assert.equal(saved.manual.tibia.status, "plane-misses-landmark");
  assert.equal(
    report({ ...p, needsReview: true }, 1, "L", false).manual.femur.m,
    null,
  );
});
test("X: dimension lines and dashed candidate share projection points without changing manual lines", () => {
  const p = model(fixed);
  p.dimensions = "candidate";
  // Ensure the thickness layer is enabled for both bones.
  for (const n of ["femur", "tibia"])
    p[n] = {
      ...p[n],
      layers: {
        ...p[n].layers,
        Distances: { ...p[n].layers.Distances, visible: true },
      },
    };
  const segments = [];
  const noop = () => {};
  let start,
    dash,
    path = [];
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: () => {
      path = [];
    },
    closePath: noop,
    clip: noop,
    fill: noop,
    arc: noop,
    stroke: () =>
      segments.push(
        ...path.map((s) => ({
          ...s,
          dash,
          color: ctx.strokeStyle,
          width: ctx.lineWidth,
        })),
      ),
    fillRect: noop,
    moveTo: (x, y) => (start = { x, y }),
    lineTo: (x, y) => path.push({ start, end: { x, y } }),
    setLineDash: (v) => (dash = v),
    measureText: () => ({ width: 40 }),
    fillText: noop,
    canvas: { height: 500, width: 500 },
  };
  boneOverlay(ctx, p, 1, (x, y) => ({ x, y }), "Result");
  const q = calculate(p, 1).candidate.femur;
  const dashed = segments.filter((s) => s.color === "#a78bfa" && s.dash.length);
  assert.equal(dashed.length, 2);
  near(dot(sub(dashed[0].start, q.origin), q.normal), 0);
  // Each endpoint has a dimension line and two end ticks.
  const marks = segments.filter((s) => Math.abs(s.width - 1.3) < 1e-8);
  assert.equal(marks.length, 12);
  near(dot(sub(marks[0].end, q.origin), q.normal), 0);
  near(dot(sub(marks[0].end, marks[0].start), q.cut), 0);
  // Hidden again, the layer draws nothing at all.
  p.femur = {
    ...p.femur,
    layers: {
      ...p.femur.layers,
      Distances: { ...p.femur.layers.Distances, visible: false },
    },
  };
  segments.length = 0;
  boneOverlay(ctx, p, 1, (x, y) => ({ x, y }), "Result");
  assert.equal(
    segments.filter((s) => Math.abs(s.width - 1.3) < 1e-8).length,
    6,
  );
});

test("dragging the cut endpoint uses the same image normal as its segment", () => {
  const { pickBoneHandle } = require("../src/lib/hka/boneOverlay.mjs");
  for (const left of [true, false]) {
    const plan = initialPlan(400, 600, left, false);
    plan.confirmed = true;
    const project = (x, y) => ({ x: 900 - 2 * y, y: 2 * x });
    const hits = boneOverlay(null, plan, 0.5, project, "Cutting");
    for (const name of ["femur", "tibia"]) {
      const b = plan[name];
      const segment = hits.find(
        (h) => h.name === name && h.key === "plane" && h.end,
      );
      for (const touch of [true, false]) {
        const hit = pickBoneHandle(hits, segment.end, touch);
        assert.equal(hit.key, "plane");
        assert.equal(hit.end, undefined);
        const delta = { x: 3, y: -8 };
        const moved = moveHandle(b, hit.key, delta, hit.normal);
        near(moved.offset, dot(delta, segment.normal));
        assert.equal(moved.angle, b.angle);
        assert.equal(moved.m, b.m);
      }
      assert.equal(moveHandle(b, "plane", { x: 1, y: 1 }), b);
    }
  }
});

test("alignment advisories reach report for a varus and a valgus tibia", () => {
  const { report } = require("../src/lib/hka/boneResection.mjs");
  const fixed3 = { mode: "fixed-transfer", deltaDeg: 3 };
  // Varus tibia 7.4 deg (aMPTA 82.6) with a +3 transfer: the intended case.
  // Candidate tibia lands at 4.4, past the 3 deg band but below 5.5.
  const varus = report(model(fixed3), 1, "L", false);
  const varusText = varus.advice.map((a) => a.text);
  assert.ok(!varusText.some((t) => /sudah miring valgus/.test(t)));
  assert.ok(
    varusText.some((t) => /Kandidat: varus tibia 4.4° melewati 3.0°/.test(t)),
  );
  assert.ok(varusText.some((t) => /kerangka mekanis/.test(t)));
  assert.ok(varus.summary.includes("melewati 3.0°"));

  // Mirror the tibial joint line to aMPTA 94 deg: now the same +3 transfer is
  // the mistake the bands exist to catch.
  const valgus = report(
    { ...model(fixed3), tibia: joint(94, 70, false, true) },
    1,
    "L",
    false,
  );
  assert.ok(valgus.advice.some((a) => /sudah miring valgus/.test(a.text)));
  assert.ok(
    valgus.advice.some((a) => /potongan tibia miring valgus/.test(a.text)),
  );
  for (const a of valgus.advice) assert.ok(a.source.length > 10);

  // Off mode has no transfer, so no scenario advisory.
  const off = report(model({ mode: "off" }), 1, "L", false);
  assert.ok(
    !off.advice.some((a) => a.bone === "scenario" && /valgus/.test(a.text)),
  );
});

test("the reading plate is draggable and never moves the anatomy it describes", () => {
  const { pickBoneHandle } = require("../src/lib/hka/boneOverlay.mjs");
  const p = model({ mode: "off" });
  const project = (x, y) => ({ x: x * 2 + 30, y: y * 2 - 10 });
  const hits = () => boneOverlay(null, p, 1, project, "Result");
  const tag = hits().find((h) => h.name === "femur" && h.key === "tag");
  assert.ok(tag, "femoral reading exposes a handle");
  assert.ok(tag.end.x > tag.x, "the whole plate is the grab target");

  // Grabbing the middle of the plate must resolve to the plate, and dragging
  // it must leave every landmark and the measured angle untouched.
  const grab = pickBoneHandle(hits(), { x: (tag.x + tag.end.x) / 2, y: tag.y });
  assert.equal(grab.key, "tag");
  const before = calculate(p, 1).manual.femur;
  const moved = moveHandle(p.femur, "tag", { x: 14, y: -9 });
  for (const k of ["a", "b", "m", "l", "entry", "tip"])
    assert.deepEqual(moved[k], p.femur[k], k);
  const after = calculate({ ...p, femur: moved }, 1).manual.femur;
  near(after.actual, before.actual);
  near(after.m, before.m);
  assert.deepEqual(moved.tag, { x: 14, y: -9 });

  // The plate rides the offset in image space, so it tracks zoom and pan.
  const shifted = boneOverlay(
    null,
    { ...p, femur: moved },
    1,
    project,
    "Result",
  ).find((h) => h.name === "femur" && h.key === "tag");
  assert.equal(shifted.x - tag.x, 28);
  assert.equal(shifted.y - tag.y, -18);

  // Offsets accumulate across drags and legacy plans without one still work.
  assert.deepEqual(moveHandle(moved, "tag", { x: 1, y: 2 }).tag, {
    x: 15,
    y: -7,
  });
  const legacy = { ...p.femur };
  delete legacy.tag;
  assert.deepEqual(moveHandle(legacy, "tag", { x: 3, y: 4 }).tag, {
    x: 3,
    y: 4,
  });

  // Locking the joint layer freezes its reading, but the plate is still drawn
  // and the other bone stays draggable.
  p.femur = {
    ...p.femur,
    layers: {
      ...p.femur.layers,
      Joint: { ...p.femur.layers.Joint, locked: true },
    },
  };
  const keys = hits().filter((h) => h.key === "tag");
  assert.deepEqual(
    keys.map((h) => h.name),
    ["tibia"],
  );
});

test("Persona reference replaces legacy preset metadata while preserving saved geometry", () => {
  const {
    profile,
    withResectionReference,
    report,
  } = require("../src/lib/hka/boneResection.mjs");
  const current = initialPlan(400, 600, true, false);
  assert.equal(current.profile, "zimmer-persona-primary");
  assert.deepEqual(current.instrument.stylus, [2, 10]);
  assert.deepEqual(current.instrument.valgus, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(current.femur.depth, 10);
  assert.equal(current.tibia.depth, 10);
  const legacy = {
    ...current,
    profile: "legacy-profile",
    instrument: { valgus: [0, 3, 5], stylus: [2, 9] },
    tibia: { ...current.tibia, depth: 9 },
  };
  const migrated = withResectionReference(legacy);
  assert.equal(migrated.profile, profile.id);
  assert.deepEqual(migrated.instrument.stylus, [2, 10]);
  assert.equal(migrated.tibia.depth, 9);
  assert.deepEqual(migrated.femur, legacy.femur);
  assert.deepEqual(
    solve(migrated.tibia, false, true, 0.3),
    solve(legacy.tibia, false, true, 0.3),
  );
  assert.equal(
    report(legacy, 0.3, "L", false).techniqueReference.url,
    profile.url,
  );
  assert.equal(legacy.profile, "legacy-profile");
});

test("visible cut handles move level and rotate guide while respecting locks", () => {
  const { pickBoneHandle } = require("../src/lib/hka/boneOverlay.mjs");
  for (const left of [true, false]) {
    const p = initialPlan(400, 600, left, false);
    p.confirmed = true;
    const hits = boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Cutting");
    const angle = hits.find(
      (h) => h.name === "femur" && h.key === "plane-angle",
    );
    const depth = hits.find(
      (h) => h.name === "femur" && h.key === "plane" && !h.end,
    );
    assert.ok(angle && depth);
    assert.equal(pickBoneHandle(hits, angle, false).key, "plane-angle");
    const b = p.femur,
      ray = sub(angle.imagePoint, angle.pivot);
    const moved = moveHandle(
      b,
      "plane-angle",
      sub(rotate(ray, left ? -5 : 5), ray),
      angle.normal,
      angle,
    );
    near(moved.angle, b.angle + 5);
    assert.equal(moved.depth, b.depth);
    assert.equal(moved.m, b.m);
    const shifted = moveHandle(b, "plane", depth.normal, depth.normal);
    near(shifted.offset, b.offset + 1);
    near(shifted.angle, b.angle);
    p.femur.layers.Cut.locked = true;
    assert.ok(
      !boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Cutting").some(
        (h) => h.name === "femur" && h.key.startsWith("plane"),
      ),
    );
  }
});

test("anatomy canvas exposes cut handles and pixel thickness before calibration", () => {
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  p.needsReview = false;
  const handles = boneOverlay(null, p, null, (x, y) => ({ x, y }), "Anatomy");
  for (const name of ["femur", "tibia"]) {
    assert.ok(
      handles.some((h) => h.name === name && h.key === "plane" && !h.end),
    );
    assert.ok(handles.some((h) => h.name === name && h.key === "plane-angle"));
  }
  const labels = [];
  let clips = 0;
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    clip: () => clips++,
    fill: noop,
    stroke: noop,
    arc: noop,
    moveTo: noop,
    lineTo: noop,
    setLineDash: noop,
    measureText: () => ({ width: 35 }),
    fillText: (t) => labels.push(t),
    canvas: { width: 400, height: 600 },
  };
  p.femur.offset = 20;
  p.tibia.offset = 20;
  boneOverlay(ctx, p, null, (x, y) => ({ x, y }), "Anatomy");
  assert.ok(clips > 0);
  assert.ok(labels.some((t) => /^M .* px$/.test(t)));
  assert.ok(!labels.some((t) => / mm$/.test(t)));
});

test("resection snapshots contain separately colored bone bands and preserve legacy landmarks", () => {
  const { withResectionDisplay } = require("../src/lib/hka/boneResection.mjs");
  const { boneResectionBands } = require("../src/lib/hka/boneOverlay.mjs");
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  const bands = boneResectionBands(p, 0.3);
  assert.equal(bands.length, 2);
  assert.notEqual(bands[0].color, bands[1].color);
  const before = JSON.stringify(p.femur.m);
  const legacy = {
    ...p,
    resectionColorVersion: undefined,
    tibia: {
      ...p.tibia,
      layers: {
        ...p.tibia.layers,
        Cut: { ...p.tibia.layers.Cut, color: "#22C55E" },
      },
    },
  };
  const upgraded = withResectionDisplay(legacy);
  assert.notEqual(
    upgraded.tibia.layers.Cut.color,
    upgraded.femur.layers.Cut.color,
  );
  assert.equal(JSON.stringify(upgraded.femur.m), before);
  assert.equal(boneResectionBands({ ...p, needsReview: true }, 0.3).length, 0);
});

test("legacy anatomy palettes migrate separately while retaining geometry and custom colors", () => {
  const { withResectionDisplay } = require("../src/lib/hka/boneResection.mjs");
  const p = initialPlan(400, 600, true, false);
  const oldLayers = (bone) => ({
    ...bone.layers,
    Axis: { ...bone.layers.Axis, color: "#38BDF8" },
    Reference: { ...bone.layers.Reference, color: "#38BDF8" },
    Joint: { ...bone.layers.Joint, color: "#EF4444" },
  });
  const legacy = {
    ...p,
    resectionColorVersion: 1,
    femur: { ...p.femur, layers: oldLayers(p.femur) },
    tibia: { ...p.tibia, layers: oldLayers(p.tibia) },
  };
  legacy.femur.layers.Guide.color = "#123456";
  const updated = withResectionDisplay(legacy);
  for (const layer of ["Axis", "Reference", "Joint", "Cut"])
    assert.notEqual(
      updated.femur.layers[layer].color,
      updated.tibia.layers[layer].color,
    );
  assert.equal(updated.femur.layers.Guide.color, "#123456");
  assert.deepEqual(updated.femur.m, legacy.femur.m);
  assert.deepEqual(updated.tibia.a, legacy.tibia.a);
  assert.equal(withResectionDisplay(updated), updated);
});

test("shaft center is a third draggable point and follows axis lock", () => {
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  const b = p.femur;
  const point = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
  const handles = boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Anatomy");
  const center = handles.find(
    (h) => h.name === "femur" && h.key === "axis" && !h.end,
  );
  assert.deepEqual({ x: center.x, y: center.y }, point);
  const moved = moveHandle(b, center.key, { x: 7, y: -3 });
  assert.deepEqual(moved.a, { x: b.a.x + 7, y: b.a.y - 3 });
  assert.deepEqual(moved.b, { x: b.b.x + 7, y: b.b.y - 3 });
  assert.deepEqual(moved.m, b.m);
  p.femur.layers.Axis.locked = true;
  assert.ok(
    !boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Anatomy").some(
      (h) => h.name === "femur" && h.key === "axis",
    ),
  );
});

test("anatomical axis has three editable cortical centers on the existing bone overlay", () => {
  const { startCortexAxis } = require("../src/lib/hka/boneResection.mjs");
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  p.femur = startCortexAxis(p.femur, p.left);
  const b = p.femur;
  const handles = boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Anatomy");
  for (let i = 0; i < 3; i++) {
    const pair = b.axisCortex[i];
    for (const key of ["medial", "lateral", "center"]) {
      const handle = handles.find(
        (h) => h.name === "femur" && h.key === "cortex-" + i + "-" + key,
      );
      assert.ok(handle, "missing " + i + "-" + key);
      if (key === "center") {
        near(handle.x, (pair.medial.x + pair.lateral.x) / 2);
        near(handle.y, (pair.medial.y + pair.lateral.y) / 2);
      }
    }
  }
  const shifted = moveHandle(b, "cortex-1-medial", { x: 20, y: 10 });
  assert.deepEqual(shifted.axisCortex[1].lateral, b.axisCortex[1].lateral);
  assert.notDeepEqual(shifted.a, b.a);
  assert.deepEqual(shifted.m, b.m);
  assert.equal(shifted.depth, b.depth);
  const centered = moveHandle(shifted, "cortex-1-center", { x: 7, y: 5 });
  for (const side of ["medial", "lateral"]) {
    near(centered.axisCortex[1][side].x, shifted.axisCortex[1][side].x + 7);
    near(centered.axisCortex[1][side].y, shifted.axisCortex[1][side].y + 5);
  }
  assert.deepEqual(centered.axisCortex[0], shifted.axisCortex[0]);
  const moved = moveHandle(centered, "axis", { x: 3, y: 8 });
  near(moved.a.x, centered.a.x + 3);
  near(moved.b.y, centered.b.y + 8);
  assert.deepEqual(
    JSON.parse(JSON.stringify(moved)).axisCortex,
    moved.axisCortex,
  );
  p.femur.layers.Axis.locked = true;
  assert.ok(
    !boneOverlay(null, p, 0.5, (x, y) => ({ x, y }), "Anatomy").some(
      (h) => h.name === "femur" && h.key.startsWith("cortex-"),
    ),
  );
});

test("two cortical diameter bars determine the axis using their two automatic centers", () => {
  const { startCortexAxis } = require("../src/lib/hka/boneResection.mjs");
  const p = initialPlan(400, 600, true, false);
  p.confirmed = true;
  p.femur = startCortexAxis(p.femur, p.left, 2);
  const b = p.femur;
  assert.equal(b.axisCortex.length, 2);
  const handles = boneOverlay(
    null,
    p,
    0.5,
    (x, y) => ({ x, y }),
    "Anatomy",
  ).filter((h) => h.name === "femur" && h.key.startsWith("cortex-"));
  assert.equal(handles.length, 6);
  const moved = moveHandle(b, "cortex-0-medial", { x: 12, y: 4 });
  const pair = moved.axisCortex[0];
  near(moved.a.x, (pair.medial.x + pair.lateral.x) / 2);
  near(moved.a.y, (pair.medial.y + pair.lateral.y) / 2);
  assert.deepEqual(moved.b, b.b);
  const three = startCortexAxis(moved, true, 3);
  assert.deepEqual(three.axisCortex[0], moved.axisCortex[0]);
  assert.deepEqual(three.axisCortex[2], moved.axisCortex[1]);
  const back = startCortexAxis(three, true, 2);
  assert.deepEqual(back.axisCortex, moved.axisCortex);
  near(back.a.x, moved.a.x);
  near(back.b.y, moved.b.y);
});

test("a narrow canvas keeps the reading inside it and drops the plan rows", () => {
  const p = model({ mode: "off" });
  const project = (x, y) => ({ x: x + 900, y });
  const narrow = { w: 340, h: 420 };
  const wide = { w: 1100, h: 700 };
  const labels = [];
  const noop = () => {};
  const ctx = (view) => ({
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    clip: noop,
    rect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    moveTo: noop,
    lineTo: noop,
    setLineDash: noop,
    arc: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: (t) => ({ width: t.length * 6 }),
    fillText: (t) => labels.push(t),
    canvas: {
      clientWidth: view.w,
      clientHeight: view.h,
      width: view.w,
      height: view.h,
    },
  });
  const draw = (view) => {
    labels.length = 0;
    boneOverlay(ctx(view), p, 1, project, "Result", undefined, view);
    return labels.slice();
  };
  // Wide: measurement row plus the plan row for each bone.
  const w = draw(wide);
  assert.ok(w.some((t) => /aLDFA/.test(t)));
  assert.ok(
    w.some((t) => /^→/.test(t)),
    "plan row present when there is room",
  );
  // Narrow: the measurement survives, the plan rows and the VCA line do not,
  // because the result panel already carries them.
  const n = draw(narrow);
  assert.ok(n.some((t) => /aLDFA/.test(t)));
  assert.deepEqual(
    n.filter((t) => /^→/.test(t)),
    [],
  );
  assert.deepEqual(
    n.filter((t) => /VCA ≈/.test(t)),
    [],
  );
  assert.ok(n.length < w.length);

  // The projection pushes the reading far off the right edge; it must come
  // back inside, and the grab target must come back with it.
  const handle = boneOverlay(
    null,
    p,
    1,
    project,
    "Result",
    undefined,
    narrow,
  ).find((h) => h.key === "tag");
  assert.ok(handle, "reading still grabbable");
  assert.ok(handle.x >= 0 && handle.x < narrow.w, "handle x " + handle.x);
  assert.ok(handle.y >= 0 && handle.y < narrow.h, "handle y " + handle.y);
  // Hit testing and drawing must agree, or the text is visible but dead.
  const drawn = [];
  const probe = ctx(narrow);
  probe.fillText = (t, x, y) => drawn.push({ t, x, y });
  boneOverlay(probe, p, 1, project, "Result", undefined, narrow);
  const femur = drawn.find((d) => /aLDFA/.test(d.t));
  assert.ok(Math.abs(femur.x - handle.x) < 1e-9, femur.x + " vs " + handle.x);
});

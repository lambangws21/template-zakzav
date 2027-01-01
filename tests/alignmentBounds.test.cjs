const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  advise,
  tibialVarusLimits,
} = require("../src/lib/hka/alignmentBounds.ts");

const base = {
  long: false,
  measuredTibia: null,
  manual: { femur: null, tibia: null },
  candidate: { femur: null, tibia: null },
  transferDelta: null,
};
const texts = (x) => advise({ ...base, ...x }).map((a) => a.text);
const has = (x, re) => texts(x).some((t) => re.test(t));

test("a valgus-inclined tibia rejects a positive transfer", () => {
  // The case that motivated this module: T <= 0 means there is no tibial
  // varus to move, so +3 drives both bones further into valgus.
  assert.ok(
    has({ measuredTibia: -4, transferDelta: 3 }, /sudah miring valgus/),
  );
  assert.ok(has({ measuredTibia: 0, transferDelta: 3 }, /sudah miring valgus/));
  // A varus tibia is the intended case and must stay quiet.
  assert.deepEqual(texts({ measuredTibia: 7.5, transferDelta: 3 }), []);
  // A negative transfer is the reverse experiment, not this mistake.
  assert.deepEqual(texts({ measuredTibia: -4, transferDelta: -3 }), []);
});

test("a transfer larger than the tibial varus is flagged as an overshoot", () => {
  assert.ok(has({ measuredTibia: 2, transferDelta: 3 }, /membalikkannya/));
  assert.deepEqual(texts({ measuredTibia: 3, transferDelta: 3 }), []);
});

test("tibial limits report the widest band exceeded, once", () => {
  for (const [dev, band] of [
    [7, "6.0"],
    [5.8, "5.5"],
    [4, "3.0"],
  ]) {
    const out = texts({ candidate: { femur: null, tibia: dev } });
    assert.equal(out.filter((t) => /varus tibia/.test(t)).length, 1, dev);
    assert.ok(out[0].includes(band), dev + " -> " + out[0]);
  }
  assert.deepEqual(texts({ candidate: { femur: null, tibia: 3 } }), []);
  assert.deepEqual(
    tibialVarusLimits.map((b) => b.deg),
    [6, 5.5, 3],
  );
});

test("a valgus tibial cut and an over-range femoral cut are named separately", () => {
  assert.ok(
    has({ manual: { femur: null, tibia: -2 } }, /potongan tibia miring valgus/),
  );
  assert.ok(has({ manual: { femur: 10.4, tibia: null } }, /di atas rentang/));
  assert.deepEqual(texts({ manual: { femur: 7, tibia: null } }), []);
});

test("manual and candidate are labelled, and the frame caveat only rides along", () => {
  const out = advise({
    ...base,
    manual: { femur: null, tibia: 4 },
    candidate: { femur: null, tibia: 7 },
  });
  assert.ok(out.some((a) => a.text.startsWith("Manual:")));
  assert.ok(out.some((a) => a.text.startsWith("Kandidat:")));
  assert.equal(out.filter((a) => /kerangka mekanis/.test(a.text)).length, 1);
  // Long-leg mode drops the short-AP caveat but keeps the finding.
  const long = advise({
    ...base,
    long: true,
    candidate: { femur: null, tibia: 7 },
  });
  assert.equal(long.filter((a) => /kerangka mekanis/.test(a.text)).length, 0);
  assert.equal(long.length, 1);
  // Nothing to say means nothing is said, caveat included.
  assert.deepEqual(advise(base), []);
});

test("every advisory carries a source and survives non-finite input", () => {
  const out = advise({
    ...base,
    measuredTibia: -4,
    transferDelta: 3,
    manual: { femur: 10, tibia: -1 },
  });
  assert.ok(out.length >= 3);
  for (const a of out) {
    assert.ok(a.source.length > 10, a.text);
    assert.ok(["femur", "tibia", "scenario"].includes(a.bone));
  }
  for (const bad of [NaN, Infinity])
    assert.deepEqual(
      texts({
        measuredTibia: bad,
        transferDelta: bad,
        manual: { femur: bad, tibia: bad },
      }),
      [],
    );
});

const {
  estimateVCA,
  scoreVCA,
  assumedMLDFA,
} = require("../src/lib/hka/alignmentBounds.ts");

test("VCA estimate closes mLDFA = aLDFA + VCA with a stated assumption", () => {
  assert.equal(assumedMLDFA, 87);
  // At aLDFA 81°, the explicit mLDFA reference of 87° gives 6°.
  assert.equal(estimateVCA(81).deg, 6);
  // Across the normal aLDFA band 79-83 it tracks the real FMAA spread.
  assert.equal(estimateVCA(79).deg, 8);
  assert.equal(estimateVCA(83).deg, 4);
  // The screenshot case.
  assert.ok(Math.abs(estimateVCA(82.6).deg - 4.4) < 1e-9);
  // It is the identity, not a fitted curve: changing the assumption shifts it
  // one for one, which is exactly the error the assumption can introduce.
  assert.equal(estimateVCA(82.6, 90).deg - estimateVCA(82.6, 87).deg, 3);
  for (const e of [estimateVCA(81), estimateVCA(82.6)]) {
    assert.equal(e.provenance, "assumed-mldfa");
    assert.equal(e.assumed, 87);
    assert.equal(e.spread, 3);
  }
});

test("VCA estimate refuses input that is not a distal femoral angle", () => {
  for (const bad of [null, undefined, NaN, Infinity, 10, 170])
    assert.equal(estimateVCA(bad), null);
  assert.equal(estimateVCA(81, NaN), null);
});

test("a measured VCA scores the assumption instead of replacing it silently", () => {
  // Patient whose real mLDFA is 87: the assumption holds and the error is 0.
  const e = estimateVCA(82.6);
  const exact = scoreVCA(e, 4.4);
  assert.ok(Math.abs(exact.error) < 1e-9);
  assert.ok(Math.abs(exact.impliedMLDFA - 87) < 1e-9);
  // Patient whose real VCA is 7.4: the estimate was 3 deg low, and the knee's
  // true mLDFA was 90, not the assumed 87.
  const off = scoreVCA(e, 7.4);
  assert.ok(Math.abs(off.error + 3) < 1e-9);
  assert.ok(Math.abs(off.impliedMLDFA - 90) < 1e-9);
  assert.equal(off.measured, 7.4);
  assert.equal(scoreVCA(e, null), null);
  assert.equal(scoreVCA(null, 5), null);
});

const {
  resolveOffset,
  mechanicalGuide,
} = require("../src/lib/hka/alignmentBounds.ts");

test("offset is measured when a mechanical angle exists, assumed otherwise", () => {
  // Long leg: mLDFA 90 against aLDFA 82.6 means this femur's real VCA is 7.4.
  assert.deepEqual(
    resolveOffset("femur", { anatomicalAngle: 82.6, mechanicalAngle: 90 }),
    {
      deg: 7.4000000000000057,
      source: "measured",
    },
  );
  // Short AP falls back to the assumed-mLDFA estimate, 87 - 82.6.
  const guess = resolveOffset("femur", { anatomicalAngle: 82.6 });
  assert.equal(guess.source, "assumed-mldfa");
  assert.ok(Math.abs(guess.deg - 4.4) < 1e-9);
  // A typed offset beats the estimate but never a measurement.
  assert.deepEqual(
    resolveOffset("femur", { anatomicalAngle: 82.6, manualOffset: 6 }),
    { deg: 6, source: "assumed-manual" },
  );
  assert.equal(
    resolveOffset("femur", {
      anatomicalAngle: 82.6,
      mechanicalAngle: 90,
      manualOffset: 6,
    }).source,
    "measured",
  );
  // The tibia defaults to coincident axes, which is an assumption, not zero
  // information.
  assert.deepEqual(resolveOffset("tibia", { anatomicalAngle: 82.5 }), {
    deg: 0,
    source: "assumed-coincident",
  });
  assert.equal(resolveOffset("femur", { anatomicalAngle: null }), null);
});

test("a mechanical target converts to a dial reading, VCA at target 90", () => {
  const offset = { deg: 6, source: "measured" };
  // The classical statement: perpendicular to the mechanical axis means
  // dialling the VCA itself.
  const neutral = mechanicalGuide(90, offset);
  assert.equal(neutral.guideDeg, 6);
  assert.equal(neutral.cutDeviationDeg, 6);
  assert.equal(neutral.offset.source, "measured");
  // 3 deg of residual femoral valgus against the mechanical axis.
  assert.equal(mechanicalGuide(87, offset).guideDeg, 9);
  // A rod tilted 2 deg off the anatomical axis changes the dial, not the cut.
  const tilted = mechanicalGuide(90, offset, 2);
  assert.equal(tilted.cutDeviationDeg, 6);
  assert.equal(tilted.guideDeg, 4);
  // Tibia with coincident axes: target 90 means dial zero.
  assert.equal(
    mechanicalGuide(90, { deg: 0, source: "assumed-coincident" }).guideDeg,
    0,
  );
  // Guard rails. An omitted discrepancy legitimately means zero, so only an
  // explicit non-finite one is rejected.
  assert.equal(mechanicalGuide(90, offset, undefined).guideDeg, 6);
  for (const bad of [null, NaN, Infinity]) {
    assert.equal(mechanicalGuide(90, offset, bad), null, "discrepancy " + bad);
    assert.equal(mechanicalGuide(bad, offset), null, "target " + bad);
  }
  assert.equal(mechanicalGuide(90, null), null);
  assert.equal(mechanicalGuide(30, offset), null);
  assert.equal(mechanicalGuide(90, { deg: 80, source: "measured" }), null);
});

const { cpak, jlcaAttention } = require("../src/lib/hka/alignmentBounds.ts");
const { redistribute } = require("../src/lib/hka/angularRedistribution.ts");

test("CPAK keeps the soft-tissue share separate from the bony one", () => {
  // Bony lines alone say 4.5 deg varus; 2 deg of that is lateral opening, so
  // the limb actually stands in 6.5 deg varus.
  const c = cpak(87, 82.5, 2);
  assert.ok(Math.abs(c.aHKA - -4.5) < 1e-9);
  assert.ok(Math.abs(c.mHKA - -6.5) < 1e-9);
  assert.equal(c.softTissueDeg, 2);
  assert.ok(Math.abs(c.jlo - 169.5) < 1e-9);
  assert.equal(c.alignment, "varus");
  assert.equal(c.obliquity, "apex-distal");
  // Without JLCA the standing value is unavailable rather than assumed zero.
  const bare = cpak(87, 82.5);
  assert.equal(bare.mHKA, null);
  assert.equal(bare.softTissueDeg, null);
  assert.ok(Math.abs(bare.aHKA - c.aHKA) < 1e-9);
  assert.equal(cpak(null, 85, 0), null);
  assert.equal(cpak(87, NaN, 0), null);
});

test("JLCA can move the phenotype across a CPAK boundary", () => {
  // aHKA -1.5 reads neutral on bone alone, but 2.5 deg of lateral opening
  // puts the standing limb at -4.0, which is varus.
  const bone = cpak(89, 87.5);
  const standing = cpak(89, 87.5, 2.5);
  assert.equal(bone.alignment, "neutral");
  assert.equal(standing.alignment, "varus");
  assert.notEqual(bone.type, standing.type);
});

test("CPAK grid numbers the neutral-neutral knee as type V", () => {
  assert.equal(cpak(90, 90, 0).type, 5);
  assert.equal(cpak(90, 90, 0).typeLabel, "V");
  assert.equal(cpak(90, 90, 0).obliquity, "neutral");
  // Varus with a distal apex is type I; valgus with a proximal apex is IX.
  assert.equal(cpak(90, 80, 0).type, 1);
  assert.equal(cpak(88, 97, 0).type, 9);
  assert.equal(jlcaAttention, 3);
});

test("the two transfer shapes move opposite CPAK axes", () => {
  const F = 7.4,
    T = 7.5,
    d = 3;
  const transfer = redistribute(F, T, { mode: "fixed-transfer", deltaDeg: d });
  const normalise = redistribute(F, T, { mode: "jlo-normalise", deltaDeg: d });
  // Equal and opposite: sum held, difference moves by 2 delta.
  assert.ok(Math.abs(transfer.sum - transfer.originalSum) < 1e-9);
  assert.ok(
    Math.abs(transfer.difference - transfer.originalDifference - 2 * d) < 1e-9,
  );
  // Equal and same direction: difference held, sum moves by 2 delta.
  assert.ok(
    Math.abs(normalise.difference - normalise.originalDifference) < 1e-9,
  );
  assert.ok(Math.abs(normalise.sum - normalise.originalSum + 2 * d) < 1e-9);
  assert.ok(Math.abs(normalise.femur - 4.4) < 1e-9);
  assert.ok(Math.abs(normalise.tibia - 4.5) < 1e-9);
  // A zero delta is the identity in both shapes.
  for (const mode of ["fixed-transfer", "jlo-normalise"]) {
    const r = redistribute(F, T, { mode, deltaDeg: 0 });
    assert.ok(Math.abs(r.femur - F) < 1e-9 && Math.abs(r.tibia - T) < 1e-9);
  }
  assert.equal(
    redistribute(F, T, { mode: "jlo-normalise", deltaDeg: NaN }),
    null,
  );
});

test("JLO-KA reproduces the published direction of change", () => {
  // Reported: LDFA 87.0 -> 90.4 and MPTA 85.6 -> 88.0, aHKA held, JLO +5.8.
  const F = 90 - 87.0,
    T = 90 - 85.6;
  const before = cpak(87.0, 85.6);
  const r = redistribute(F, T, { mode: "jlo-normalise", deltaDeg: 2.9 });
  const after = cpak(r.aLDFA, r.aMPTA);
  // Both cut angles move the same way, toward 90.
  assert.ok(r.aLDFA > 87.0 && r.aMPTA > 85.6);
  // aHKA survives, JLO climbs toward neutral by twice the delta.
  assert.ok(Math.abs(after.aHKA - before.aHKA) < 1e-9);
  assert.ok(Math.abs(after.jlo - before.jlo - 5.8) < 1e-9);
  assert.equal(before.obliquity, "apex-distal");
  assert.equal(after.obliquity, "neutral");
});

const { redistributionPlan } = require("../src/lib/hka/alignmentBounds.ts");

test("the plan shows its working and names the axis it holds", () => {
  const p = redistributionPlan(
    7.4,
    7.5,
    { mode: "fixed-transfer", deltaDeg: 3 },
    { vca: 4.4, jlca: 2 },
  );
  assert.ok(Math.abs(p.femur.after - 10.4) < 1e-9);
  assert.ok(Math.abs(p.tibia.after - 4.5) < 1e-9);
  // Four ordered steps, ending at the number actually dialled.
  assert.equal(p.steps.length, 4);
  assert.match(p.steps[0], /Terukur/);
  assert.match(p.steps[1], /Pindahkan 3\.0° dari tibia ke femur/);
  assert.match(p.steps[3], /Pemandu/);
  // Transfer holds JLO, so on an apex-distal knee that is the wrong axis.
  assert.ok(p.rationale.some((x) => /JLO tidak bergeser/.test(x.text)));
  assert.ok(
    p.rationale.some(
      (x) => x.level === "caution" && /obliquity tidak membaik/.test(x.text),
    ),
  );
  assert.equal(p.cpakBefore.typeLabel, "I");
  assert.equal(p.cpakAfter.typeLabel, "II");
});

test("JLO-KA explains that it holds alignment and moves obliquity", () => {
  const p = redistributionPlan(
    7.4,
    7.5,
    { mode: "jlo-normalise", deltaDeg: 2.6 },
    { vca: 4.4, jlca: 2 },
  );
  assert.match(p.steps[1], /Kurangi keduanya 2\.6°/);
  assert.ok(p.rationale.some((x) => /aHKA dipertahankan/.test(x.text)));
  // Its held axis is the one already neutral here, so that reads as good.
  assert.ok(Math.abs(p.cpakAfter.aHKA - p.cpakBefore.aHKA) < 1e-9);
  assert.ok(p.cpakAfter.jlo > p.cpakBefore.jlo);
});

test("the guide reading takes the rod tilt out, and VCA gates CPAK", () => {
  const tilted = redistributionPlan(
    7.4,
    7.5,
    { mode: "fixed-transfer", deltaDeg: 3 },
    { vca: 4.4, femoralRodTilt: 2 },
  );
  assert.ok(Math.abs(tilted.guide.femur - 8.4) < 1e-9);
  assert.ok(Math.abs(tilted.femur.after - 10.4) < 1e-9, "candidate unchanged");
  // Without VCA the CPAK impact is unavailable rather than guessed.
  const blind = redistributionPlan(7.4, 7.5, {
    mode: "fixed-transfer",
    deltaDeg: 3,
  });
  assert.equal(blind.cpakBefore, null);
  assert.equal(blind.cpakAfter, null);
  assert.ok(blind.rationale.some((x) => /VCA belum diketahui/.test(x.text)));
  assert.equal(
    redistributionPlan(7.4, 7.5, { mode: "off" }, { vca: 4.4 }),
    null,
  );
});

// Test modules using the native TS loader on recent Node, or TypeScript on Node 20.
const fs = require("node:fs");
const path = require("node:path");
function loadModule(name) {
  const filename = path.join(__dirname,"../src/lib/coronalPlanner",name+".ts");
  if (process.features?.typescript) return require(filename);
  const ts = require("typescript");
  const {outputText} = ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports = {};
  Function("exports",outputText)(exports);
  return exports;
}
const assert = require("node:assert/strict");
const test = require("node:test");
const { angle, sub, dot, rotate, measureBone, measureHka, planCut, scaleMm } = loadModule("geometry");
const { demo } = loadModule("demo");
const close = (a, b, tol = 1e-8)=>{
    assert.notEqual(a, null);
    assert.notEqual(a, undefined);
    assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
};
const d = demo("ap");
const f = measureBone(d.points, "ap", "femur", true);
const t = measureBone(d.points, "ap", "tibia", true);
const mm = scaleMm(d.points, d.knownMm);
test("AP measures aLDFA and aMPTA; does not fabricate mechanical axes", ()=>{
    close(f.anatomicalAngle, 83.9);
    close(t.anatomicalAngle, 83.2);
    close(f.inclination, 6.1);
    close(t.inclination, 6.8);
    assert.equal(f.mechanicalAngle, null);
    assert.equal(t.mechanicalAngle, null);
    assert.equal(f.vcaMagnitude, null);
});
test("mirroring produces identical anatomical angles", ()=>{
    const p = demo("ap", false).points;
    close(measureBone(p, "ap", "femur", false).anatomicalAngle, 83.9);
    close(measureBone(p, "ap", "tibia", false).anatomicalAngle, 83.2);
    assert.equal(measureBone(p, "ap", "femur", true), null);
});
test("AP mechanical target requires explicit offset", ()=>{
    const opts = {
        targetKind: "mechanical",
        targetAngle: 90,
        assumedOffset: null,
        mmPerPixel: mm,
        reference: "medial",
        depthMm: 9
    };
    assert.equal(planCut(f, "femur", true, opts), null);
    const p = planCut(f, "femur", true, {
        ...opts,
        assumedOffset: 6
    });
    close(p.targetAnatomical, 84);
    close(p.guideSigned, 6);
    close(p.medialMm, 9);
    close(p.change, .1);
    assert.equal(p.offsetSource, "assumed");
});
test("tibial cut horizontal: lateral is deeper for medial low plateau", ()=>{
    const p = planCut(t, "tibia", true, {
        targetKind: "anatomical",
        targetAngle: 90,
        assumedOffset: null,
        mmPerPixel: mm,
        reference: "lateral",
        depthMm: 9
    });
    close(p.lateralMm, 9);
    close(p.medialMm, 9 - 116 * mm * Math.tan(6.8 * Math.PI / 180));
    close(p.differenceMm, 116 * mm * Math.tan(6.8 * Math.PI / 180));
    close(dot(sub(p.latProjection, p.medProjection), p.normal), 0);
});
test("femoral cut reference and mirror preserve signed distances", ()=>{
    const opt = {
        targetKind: "anatomical",
        targetAngle: 84,
        assumedOffset: null,
        mmPerPixel: mm,
        reference: "medial",
        depthMm: 9
    };
    const p = planCut(f, "femur", true, opt);
    const q = planCut(measureBone(demo("ap", false).points, "ap", "femur", false), "femur", false, opt);
    close(p.medialMm, 9);
    close(q.medialMm, 9);
    close(p.lateralMm, q.lateralMm);
    close(angle(p.direction, f.axis), 84);
    close(dot(sub(p.medProjection, f.med), p.direction), 0);
});
test("no calibration means no mm measurements or cut location", ()=>{
    const p = planCut(t, "tibia", true, {
        targetKind: "anatomical",
        targetAngle: 90,
        assumedOffset: null,
        mmPerPixel: null,
        reference: "lateral",
        depthMm: 9
    });
    assert.equal(p.through, null);
    assert.equal(p.medialMm, null);
    assert.equal(p.widthMm, null);
    assert.equal(scaleMm({}, 50), null);
    assert.equal(scaleMm({
        calA: {
            x: 1,
            y: 1
        },
        calB: {
            x: 1,
            y: 1
        }
    }, 50), null);
});
test("negative depth result is preserved as outside-bone warning", ()=>{
    const p = planCut(t, "tibia", true, {
        targetKind: "anatomical",
        targetAngle: 90,
        assumedOffset: null,
        mmPerPixel: mm,
        reference: "lateral",
        depthMm: 0
    });
    assert.ok(p.medialMm < 0);
    close(p.lateralMm, 0);
});
test("long-leg VCA and target alignment from exact landmarks", ()=>{
    const p = {
        ...d.points,
        knee: {
            x: 210,
            y: 285
        },
        hip: {
            x: 210 - 400 * Math.tan(6 * Math.PI / 180),
            y: -115
        },
        ankle: {
            x: 210,
            y: 685
        }
    };
    const m = measureBone(p, "long", "femur", true);
    close(m.vcaMagnitude, 6);
    close(m.mechanicalOffset, 6);
    close(m.mechanicalAngle, 89.9);
    const cut = planCut(m, "femur", true, {
        targetKind: "mechanical",
        targetAngle: 90,
        assumedOffset: 99,
        mmPerPixel: mm,
        reference: "medial",
        depthMm: 9
    });
    close(cut.guideSigned, 6);
    close(cut.targetMechanical, 90);
    close(angle(m.mechanicalAxis, cut.direction), 90);
    assert.equal(cut.offsetSource, "measured");
});
test("HKA internal and signed deformity; mirror and neutral", ()=>{
    const p = {
        hip: {
            x: 100,
            y: 0
        },
        knee: {
            x: 120,
            y: 200
        },
        ankle: {
            x: 100,
            y: 400
        }
    };
    const h = measureHka(p, true);
    assert.ok(h.varus > 0);
    close(h.included, 180 - h.varus);
    const mirror = {
        hip: {
            x: 200,
            y: 0
        },
        knee: {
            x: 180,
            y: 200
        },
        ankle: {
            x: 200,
            y: 400
        }
    };
    close(measureHka(mirror, false).varus, h.varus);
    close(measureHka({
        hip: {
            x: 100,
            y: 0
        },
        knee: {
            x: 100,
            y: 200
        },
        ankle: {
            x: 100,
            y: 400
        }
    }, true).included, 180);
    assert.equal(measureHka({}, true), null);
});
test("missing or reversed landmarks not silently accepted", ()=>{
    assert.equal(measureBone({}, "ap", "femur", true), null);
    assert.equal(measureBone({
        ...d.points,
        fProx: d.points.fDist,
        fDist: d.points.fProx
    }, "ap", "femur", true), null);
});
test("rotations maintain length and orthogonal normals", ()=>{
    close(dot(rotate({
        x: 0,
        y: 1
    }, 90), {
        x: 0,
        y: 1
    }), 0);
});

const {fromCanvas}=loadModule("seed");
const raw={
 mode:"knee-ap",side:"left",
 femoralProximal:{x:210,y:85},femoralDistal:{x:210,y:205},
 tibialProximal:{x:210,y:340},tibialDistal:{x:210,y:475},
 femCondyleMedial:{x:150,y:275},femCondyleLateral:{x:270,y:265},
 tibPlateauMedial:{x:150,y:305},tibPlateauLateral:{x:270,y:295},
 hip:{x:200,y:10},knee:{x:210,y:285},ankle:{x:210,y:530},
 axisReference:"estimated-ap"
};
const seed={mode:"ap",side:"L",src:"blob:example",width:420,height:540,mmPerPixel:.5,rawLandmarks:raw};
test("canvas AP imports real local landmarks and calibration, not simulated hip/ankle",()=>{
 const snap=fromCanvas(seed);
 assert.equal(Object.keys(snap.points).length,8);
 assert.equal(snap.points.hip,undefined);assert.equal(snap.points.ankle,undefined);
 assert.equal(snap.inheritedScale,.5);assert.equal(snap.medialLeft,true);
 assert.notEqual(snap.points.fMed,raw.femCondyleMedial);
});
test("crop, wrong side or mode cannot silently import old coordinates",()=>{
 assert.deepEqual(fromCanvas({...seed,cropped:true}).points,{});
 assert.equal(fromCanvas({...seed,cropped:true}).inheritedScale,null);
 assert.deepEqual(fromCanvas({...seed,side:"R"}).points,{});
 assert.deepEqual(fromCanvas({...seed,mode:"long"}).points,{});
});
test("long-leg raw centers are imported, out-of-bounds coordinates are excluded",()=>{
 const snap=fromCanvas({...seed,mode:"long",rawLandmarks:{...raw,mode:"jla",axisReference:"actual",ankle:{x:210,y:550}}});
 assert.deepEqual(snap.points.hip,raw.hip);
 assert.deepEqual(snap.points.knee,raw.knee);
 assert.equal(snap.points.ankle,undefined);
});
test("reject invalid image or invalid calibration",()=>{
 assert.equal(fromCanvas({...seed,src:null}),null);
 assert.equal(fromCanvas({...seed,width:0}),null);
 assert.equal(fromCanvas({...seed,mmPerPixel:-1}).inheritedScale,null);
});

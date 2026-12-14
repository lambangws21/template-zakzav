const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "public/tha-demo/projection.js"));
const projection = import(`data:text/javascript;base64,${source.toString("base64")}`);

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

test("the seating center matches the inner surface of the liner assets", async () => {
  const { parseGLB, sizes, lips, headSize } = await projection;
  for (const size of sizes) {
    for (const lip of lips) {
      const filename = path.join(root, `public/models/zakzav-cup/liner-${size}-${lip}deg.glb`);
      const file = fs.readFileSync(filename);
      const parts = parseGLB(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), filename);
      let samples = 0;
      for (const { pos, norm } of parts) {
        for (let index = 0; index < pos.length; index += 3) {
          const [x, y, z] = [pos[index], pos[index + 1], pos[index + 2]];
          const facesAxis = x * norm[index] + z * norm[index + 2] < -0.0001;
          if (y >= -0.004 || !facesAxis) continue;
          near(Math.hypot(x * 1000, y * 1000 - 0.65, z * 1000), headSize(size) / 2 + 0.1, 0.001);
          samples++;
        }
      }
      assert.ok(samples > 100, filename);
    }
  }
});

test("a seated head remains at the liner center as the stem rotates", async () => {
  const { getFemoralPose, initialCup, orientation } = await projection;
  for (const side of ["right", "left"]) {
    const cup = { ...initialCup, side, inclination: 63, anteversion: 15, explodedMm: 10 };
    const expectedCenter = orientation(cup).slice(3, 6).map((axis) => axis * 10.65);
    for (const [angle, version, neckMm] of [[0, 0, 0], [20, -15, 8], [-10, 30, -3]]) {
      const femoral = { angle, version, neckMm, seated: true, offset: [11, 22, 33] };
      const pose = getFemoralPose(cup, femoral);
      pose.headCenter.forEach((value, i) => near(value, expectedCenter[i]));
      const detached = getFemoralPose(cup, { ...femoral, seated: false, offset: pose.stemCenter });
      detached.headCenter.forEach((value, i) => near(value, expectedCenter[i]));
    }
  }
});

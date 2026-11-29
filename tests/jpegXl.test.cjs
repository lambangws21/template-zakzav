const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const codecPath = path.join(__dirname, "../public/codecs/jpeg-xl");

function asArrayBuffer(buffer) {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  );
}

test("workspace exports JPEG XL losslessly using the shipped codec", async (t) => {
  const utilityPath = path.join(__dirname, "../src/lib/xray/jpegXlUtils.js");
  const source = (await fs.readFile(utilityPath, "utf8")).replace(
    /"(@jsquash\/jxl\/[^"]+)"/g,
    (_, specifier) => JSON.stringify(pathToFileURL(require.resolve(specifier)).href),
  );
  const utilityModule = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
  const [{ encodeCanvasAsJxl }, { default: decode, init: initDecoder }] =
    await Promise.all([
      import(utilityModule),
      import("@jsquash/jxl/decode.js"),
    ]);
  const [encoderWasm, decoderWasm] = await Promise.all([
    fs.readFile(path.join(codecPath, "jxl_enc.wasm")),
    fs.readFile(path.join(codecPath, "jxl_dec.wasm")),
  ]);

  const requested = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requested.push(String(url));
    assert.equal(url, "/codecs/jpeg-xl/jxl_enc.wasm");
    return new Response(encoderWasm, {
      headers: { "Content-Type": "application/wasm" },
    });
  });
  await initDecoder({ wasmBinary: asArrayBuffer(decoderWasm) });

  const pixels = new Uint8ClampedArray([
    255, 0, 0, 255,
    0, 255, 0, 255,
    0, 0, 255, 255,
    255, 255, 255, 255,
  ]);
  const canvas = {
    width: 2,
    height: 2,
    getContext: () => ({ getImageData: () => ({ width: 2, height: 2, data: pixels }) }),
  };
  const encoded = await encodeCanvasAsJxl(canvas);
  assert.equal(encoded.type, "image/jxl");
  const decoded = await decode(await encoded.arrayBuffer());
  await encodeCanvasAsJxl(canvas);
  assert.deepEqual(requested, ["/codecs/jpeg-xl/jxl_enc.wasm"]);

  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  assert.deepEqual(decoded.data, pixels);
});

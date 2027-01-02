import { projectTkaModelAssembly } from "../../public/tha-demo/tka-model-assembly.js";

export {
  getNormmedPlacement, normmedReferencePoses, normmedResectionReference, normmedTrayThicknessMm,
  normalizeTkaModelConfig, tka3DItemId, tkaComponentOrientationAxes, tkaFemurSizes, tkaInsertThicknesses,
  tkaModelName, tkaModelOrientationAxes, tkaModelSpacingAxes, tkaTibiaSizes,
} from "../../public/tha-demo/tka-model-assembly.js";

function renderTkaInWorker(values) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/tha-demo/stem-preview-worker.js", { type: "module" });
    const fail = () => {
      worker.terminate();
      reject(new Error("TKA worker render failed"));
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (!(data.blob instanceof Blob)) {
        reject(new Error("TKA worker returned no PNG"));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve({ imageSrc: reader.result, footprintMm: data.footprintMm });
      reader.readAsDataURL(data.blob);
    };
    try {
      worker.postMessage({ id: "final-tka", tka: values, final: true });
    } catch (error) {
      worker.terminate();
      reject(error);
    }
  });
}

export async function renderTkaModelAssembly(values) {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      return await renderTkaInWorker(values);
    } catch {
      // Preserve the existing renderer on browsers where worker rendering fails.
    }
  }
  const canvas = document.createElement("canvas");
  const footprintMm = await projectTkaModelAssembly(canvas, values, 3);
  return { imageSrc: canvas.toDataURL("image/png"), footprintMm };
}

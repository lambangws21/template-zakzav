import { projectTkaModelAssembly } from "../../public/tha-demo/tka-model-assembly.js";

export {
  getNormmedPlacement, normmedReferencePoses, normmedResectionReference, normmedTrayThicknessMm,
  normalizeTkaModelConfig, tka3DItemId, tkaComponentOrientationAxes, tkaFemurSizes, tkaInsertThicknesses,
  tkaModelName, tkaModelOrientationAxes, tkaModelSpacingAxes, tkaTibiaSizes,
} from "../../public/tha-demo/tka-model-assembly.js";

export async function renderTkaModelAssembly(values) {
  const canvas = document.createElement("canvas");
  const footprintMm = await projectTkaModelAssembly(canvas, values, 3);
  return { imageSrc: canvas.toDataURL("image/png"), footprintMm };
}

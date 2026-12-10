import { auth } from "@/lib/firebaseClient";
import { openImageIDB } from "./storageUtils";

async function accessCaseWorkspace(kind, caseId, operation, value) {
  const uid = auth?.currentUser?.uid;
  if (!uid || !caseId) throw new Error("Sesi penyimpanan kasus tidak tersedia.");

  const db = await openImageIDB();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("case_workspaces", operation === "get" ? "readonly" : "readwrite");
      const store = transaction.objectStore("case_workspaces");
      const key = [uid, kind, caseId];
      const request = operation === "put" ? store.put(value, key)
        : operation === "delete" ? store.delete(key) : store.get(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error("Penyimpanan kasus dibatalkan."));
    });
  } finally {
    db.close();
  }
}

export const readCaseDraft = (id) => accessCaseWorkspace("post-op", id, "get");
export const saveCaseDraft = (id, draft) => accessCaseWorkspace("post-op", id, "put", draft);
export const removeCaseDraft = (id) => accessCaseWorkspace("post-op", id, "delete");
export const readCaseProject = (id) => accessCaseWorkspace("project", id, "get");
export const saveCaseProject = (id, project) => accessCaseWorkspace("project", id, "put", project);
export const removeCaseProject = (id) => accessCaseWorkspace("project", id, "delete");

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  FolderOpen,
  Plus,
  Trash2,
  Calendar,
  Activity,
  Home,
  Layers,
  Search,
  Download,
  Upload,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  AlertCircle,
  Cloud,
  CloudOff,
  Loader2,
  CheckCircle2,
  BarChart2,
  Lock,
  ClipboardCheck,
  FileText,
  Pencil,
  Save,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  ImageIcon,
  ImagePlus,
  LayoutTemplate,
  LogOut,
  Settings,
  ArrowLeftRight,
  Archive,
  X as XIcon,
} from "lucide-react";
import PostOpDataModal from "./PostOpDataModal";
import TemplatingAnalytics from "./TemplatingAnalytics";
import { formatPlanningValue } from "@/lib/planningWorkspace";
import { planningSummaryLines } from "@/lib/planningSummary";
import PreOpReportModal from "./PreOpReportModal";
import CaseFullReportModal from "./CaseFullReportModal";
import CaseCompareModal from "./CaseCompareModal";
import ThemeToggle from "./ThemeToggle";
import UserProfileBadge from "./UserProfileBadge";
import CaseAccessGate from "./CaseAccessGate";
import RichTextEditor, { richTextToPlainText } from "./RichTextEditor";
import { readCaseProject, removeCaseDraft, removeCaseProject, saveCaseProject } from "@/lib/xray/caseWorkspaceStorage";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT } from "@/lib/googleSheetImageUtils";
import { getCaseSizeMatch, getCatalogComponentSizes, normalizeSizeValue, parseSizeSelection } from "@/lib/preOpSizing.mjs";

const STORAGE_KEY = "zakzav_patient_cases_v1";
const APPS_SCRIPT_URL = DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT;

// ─── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteConfirmModal({ caseData, busy, error, onConfirm, onCancel }) {
  if (typeof document === "undefined" || !caseData) return null;
  const name = caseData.patientName || "Tanpa Nama";
  const proc = (caseData.procedure || "").split("(")[0].trim() || "—";

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={busy ? undefined : onCancel}
        className="fixed inset-0 z-[99999] flex items-center justify-center p-6"
        style={{ background: "rgba(4,6,18,0.82)", backdropFilter: "blur(10px)" }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.88, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.88, y: 20 }}
          transition={{ type: "spring", damping: 24, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-case-title"
          aria-busy={busy}
          className="relative w-full max-w-[300px]"
        >
          {/* Icon floating above */}
          <div className="absolute -top-9 left-1/2 z-10 -translate-x-1/2">
            <div
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full shadow-2xl"
              style={{
                background: "radial-gradient(circle at 35% 35%, #ef4444, #991b1b)",
                boxShadow: "0 0 0 4px #1c1622, 0 8px 24px rgba(220,38,38,0.5)",
              }}
            >
              <Trash2 className="h-7 w-7 text-white" strokeWidth={1.8} />
            </div>
          </div>

          {/* Card */}
          <div
            className="overflow-hidden rounded-[28px] px-6 pb-6 pt-12 text-center"
            style={{ background: "#1c1622", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            {/* Patient name */}
            <p className="text-[15px] font-black text-white leading-tight">{name}</p>
            <p className="mt-0.5 text-[11px]" style={{ color: "#7c6e8a" }}>{proc}</p>

            <div className="my-4 h-px" style={{ background: "rgba(255,255,255,0.07)" }} />

            <h2 id="delete-case-title" className="text-[22px] font-black leading-tight text-white">Hapus kasus ini?</h2>
            <p className="mt-2 text-[11px] leading-relaxed" style={{ color: "#7c6e8a" }}>
              Catatan kasus ini akan dihapus dari daftar kasus.
            </p>

            {error && <p role="alert" className="mt-3 text-xs text-red-300">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="flex-1 rounded-2xl py-3 text-[13px] font-black text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                style={{ background: "#0f0c14" }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className="flex-1 rounded-2xl py-3 text-[13px] font-black text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                style={{ background: "#dc2626", boxShadow: "0 4px 16px rgba(220,38,38,0.4)" }}
              >
                {busy ? "Menghapus…" : error ? "Coba hapus lagi" : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

// ─── Local cache utils ─────────────────────────────────────────────────────────

function isCaseRecord(item) {
  return Boolean(item && typeof item.id === "string" && item.id.trim() &&
    [item.patientName, item.procedure, item.imageName].every(
      (value) => value == null || typeof value === "string",
    ));
}

function loadCases() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isCaseRecord) : [];
  } catch {
    return [];
  }
}

function needsCaseSync(item) {
  return !item._cloud || Boolean(item._pendingEdit);
}

function isBackupImage(value) {
  return typeof value === "string" && /^(?:data:image\/[\w.+-]+[;,]|https?:\/\/)/i.test(value);
}

function isBackupCase(item) {
  return isCaseRecord(item) &&
    [item.snapshot, item.snapshotUrl].every((value) => !value || isBackupImage(value)) &&
    [item.prePhotos, item.postOpPhotos].every(
      (photos) => photos == null || (Array.isArray(photos) && photos.every(isBackupImage)),
    ) &&
    (item.hkaSummary == null || Array.isArray(item.hkaSummary));
}

function saveCases(cases) {
  try {
    // Strip large base64 snapshots before caching; snapshotUrl is enough
    const slim = cases.map((c) => {
      if (c._cloud && c.snapshotUrl && !c._restoredBackup && !c._localSnapshotOverride && c.snapshot?.startsWith("data:")) {
        const { snapshot, ...rest } = c;
        return rest;
      }
      return c;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    return true;
  } catch {
    return false;
  }
}

function mergeCaseMetadata(remote, local) {
  if (!local) return remote;
  return {
    ...remote,
    planningSummary: remote.planningSummary || local.planningSummary,
    ...(local._localSnapshotOverride ? { snapshot: local.snapshot, _localSnapshotOverride: true } : {}),
    patientRecordId: remote.patientRecordId || local.patientRecordId,
    operativeSide: remote.operativeSide || local.operativeSide,
    plannedOperationDate: remote.plannedOperationDate || local.plannedOperationDate,
    preOpUpdatedAt: remote.preOpUpdatedAt || local.preOpUpdatedAt,
    prePhotosUpdatedAt: remote.prePhotosUpdatedAt || local.prePhotosUpdatedAt,
    postOpPhotosUpdatedAt: remote.postOpPhotosUpdatedAt || local.postOpPhotosUpdatedAt,
  };
}

function mergeCloudAndLocalCases(localCases, cloudCases) {
  const localById = new Map(localCases.map((item) => [item.id, item]));
  const remoteIds = new Set(cloudCases.map((item) => item.id));
  const localOnly = localCases.filter(
    (item) => !remoteIds.has(item.id) && (needsCaseSync(item) || item._restoredBackup),
  );
  const mergedRemote = cloudCases.map((remote) => {
    const local = localById.get(remote.id);
    const item = mergeCaseMetadata(remote, local);
    if (local && !local._cloud) return local;
    const pending = local?._pendingEdit;
    if (local?._restoredBackup) {
      return {
        ...item,
        snapshot: local.snapshot || item.snapshot,
        snapshotUrl: local.snapshotUrl || item.snapshotUrl,
        prePhotos: [...new Set([...(item.prePhotos || []), ...(local.prePhotos || [])])],
        postOpPhotos: [...new Set([...(item.postOpPhotos || []), ...(local.postOpPhotos || [])])],
        _restoredBackup: true,
        ...pending,
        _pendingEdit: pending,
      };
    }
    return pending ? { ...item, ...pending, _pendingEdit: pending } : item;
  });
  return [...mergedRemote, ...localOnly]
    .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())
    .slice(0, 200);
}

// ─── Utils ────────────────────────────────────────────────────────────────────

function snapshotSrc(url) {
  if (!url) return null;
  if (url.startsWith("data:")) return url;
  return `/api/google-drive-image?src=${encodeURIComponent(url)}`;
}

function extractSizeNum(label) {
  const range = String(label || "").match(/\b\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?\b/);
  if (range) return null;
  const m = String(label || "").match(/\b(\d{1,3}(?:\.\d+)?)\b/);
  return m ? parseFloat(m[1]) : null;
}

// Build a combined implant label from all canvas layers, or fall back to single implant
function buildImplantLabel(session) {
  const layers = session?.implantLayers || [];
  const validLayers = layers.filter((item) => item?.label);
  if (validLayers.length > 0) {
    return validLayers.map((item) => item.label).join(" · ");
  }
  return session?.implant?.label || null;
}

// Detect primary size number for accuracy comparison (first layer's number)
function buildPreOpSizeNum(session) {
  const layers = session?.implantLayers || [];
  const first = layers.find((item) => item?.label);
  return extractSizeNum(first?.label || session?.implant?.label || "");
}

// ─── Pre-op component config (per-procedure field definitions) ─────────────────

const PREOP_COMPONENTS = {
  tka: {
    primary: { key: "femoral", label: "Femoral Component", unit: "size", hint: "1–8" },
    extras: [
      { key: "tibial",  label: "Tibial Component", unit: "size", hint: "1–8" },
      { key: "insert",  label: "Insert PE", unit: "mm",   hint: "9–14" },
      { key: "stem",    label: "Stem",      unit: "size", hint: "—",   optional: true },
      { key: "patella", label: "Patella",   unit: "mm",   hint: "—",   optional: true },
    ],
  },
  tha: {
    primary: { key: "cup",  label: "Acetabular Cup", unit: "mm", hint: "44–66" },
    extras: [
      { key: "nativeHead", label: "Native Femoral Head", unit: "mm", hint: "40–60", note: "Diameter anatomi pre-op" },
      { key: "head", label: "Femoral Head (Implant)", unit: "mm", hint: "22–36" },
      { key: "stem", label: "Femoral Stem", unit: "size", hint: "1–8" },
    ],
  },
  hemi: {
    primary: { key: "head", label: "Bipolar Head", unit: "mm",   hint: "36–48" },
    extras: [
      { key: "nativeHead", label: "Native Femoral Head", unit: "mm", hint: "40–60", note: "Diameter anatomi pre-op" },
      { key: "stem",       label: "Femoral Stem", unit: "size", hint: "1–8" },
    ],
  },
  uka: {
    primary: { key: "femoral", label: "Femoral UKA", unit: "size", hint: "A/B/C" },
    extras: [
      { key: "tibial", label: "Tibial UKA", unit: "size", hint: "A/B/C" },
      { key: "stem",   label: "Stem",       unit: "size", hint: "—",     optional: true },
    ],
  },
  revision: {
    primary: { key: "primary", label: "Komponen", unit: "size", hint: "" },
    extras: [
      { key: "augment", label: "Augment", unit: "size", hint: "", optional: true },
    ],
  },
};

function getProcType(procedure) {
  const p = String(procedure || "").toLowerCase();
  if (p.includes("uka") || p.includes("unicompartmental")) return "uka";
  if (p.includes("revision")) return "revision";
  if (p.includes("hemi")) return "hemi";
  if ((p.includes("tha") || p.includes("thr") || p.includes("hip")) && !p.includes("knee")) return "tha";
  if (p.includes("tka") || p.includes("tkr") || p.includes("knee")) return "tka";
  return null;
}

function normalizePatientName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("id-ID")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function getCaseProcedureGroup(procedure) {
  const type = getProcType(procedure);
  if (type === "tha" || type === "hemi") return "HIP";
  if (type === "tka" || type === "uka" || type === "revision") return "KNEE";
  return "LAINNYA";
}

function parseImplantLabel(implantLabel, procType) {
  if (!implantLabel || !procType) return {};
  const cfg = PREOP_COMPONENTS[procType];
  if (!cfg) return {};
  const allComps = [cfg.primary, ...cfg.extras];
  const aliases = {
    femoral: "femoral",
    "femoral component": "femoral",
    tibial: "tibial",
    "tibial component": "tibial",
    cup: "cup",
    "acetabular cup": "cup",
    "native head": "nativeHead",
    "native femoral head": "nativeHead",
    acetabulum: "nativeHead",
    head: "head",
  };
  const result = {};
  implantLabel.split("·").map(s => s.trim()).filter(Boolean).forEach(part => {
    const colonIdx = part.indexOf(":");
    if (colonIdx === -1) return;
    const labelPart = part.slice(0, colonIdx).trim();
    const valPart = part.slice(colonIdx + 1).trim();
    const numStr = valPart.replace(/\s*(mm|size)$/i, "").trim();
    const normalizedLabel = labelPart.toLowerCase();
    const aliasedKey = aliases[normalizedLabel];
    const comp = allComps.find(c => c.key === aliasedKey) || allComps.find(c => c.label.toLowerCase() === normalizedLabel);
    if (comp && numStr !== "") result[comp.key] = numStr;
  });
  return result;
}

function buildStructuredLabel(procType, preOpSizes) {
  const cfg = PREOP_COMPONENTS[procType];
  if (!cfg) return "";
  const parts = [];
  [cfg.primary, ...cfg.extras].forEach(({ key, label, unit }) => {
    const val = unit === "size" ? normalizeSizeValue(preOpSizes?.[key]) : preOpSizes?.[key];
    if (val !== undefined && String(val).trim() !== "") {
      parts.push(`${label}: ${val}${unit !== "size" ? ` ${unit}` : ""}`);
    }
  });
  return parts.join(" · ");
}

function buildPreOpComponents(preOpSizes) {
  return Object.fromEntries(
    Object.entries(preOpSizes || {})
      .filter(([key, value]) => key !== "__free__" && String(value ?? "").trim() !== "")
      .map(([key, value]) => [key, normalizeSizeValue(value)]),
  );
}

function describeSizeSelection(value) {
  const selection = parseSizeSelection(value);
  if (selection?.kind === "range") return `Rentang dipahami sebagai size ${selection.min} atau ${selection.max}.`;
  return null;
}

function buildPreOpSizesFromSession(session, procType) {
  const sizes = {};
  const items = (session?.implantLayers || []).filter(Boolean);
  if (!session?.planningSummary && session?.implant && !items.some((item) => item.id === session.implant.id)) items.push(session.implant);

  Object.assign(sizes, getCatalogComponentSizes(items, procType));

  const selectedPlan = procType === "tka" ? session?.kneePlan : session?.hipPlan;
  const components = PREOP_COMPONENTS[procType];
  if (selectedPlan && components) {
    [components.primary, ...components.extras].forEach(({ key }) => {
      const value = normalizeSizeValue(selectedPlan[key]);
      if (selectedPlan[key] != null) sizes[key] = value;
    });
  }

  return sizes;
}

// ─── Cloud API helpers ─────────────────────────────────────────────────────────

async function apiListCases() {
  if (!APPS_SCRIPT_URL) return null;
  const url = `/api/google-sheet-images?url=${encodeURIComponent(APPS_SCRIPT_URL)}&action=list_patient_cases`;
  const res = await authenticatedFetch(url, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal memuat kasus dari cloud.");
  }
  return Array.isArray(json.remote.items) ? json.remote.items : [];
}

async function apiCreateCase(data) {
  if (!APPS_SCRIPT_URL) throw new Error("Apps Script URL tidak dikonfigurasi.");
  const res = await authenticatedFetch("/api/google-sheet-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: APPS_SCRIPT_URL, action: "create_patient_case", data }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal menyimpan ke cloud.");
  }
  return json.remote;
}

async function apiUpdateCase(id, data) {
  if (!APPS_SCRIPT_URL) throw new Error("Apps Script URL tidak dikonfigurasi.");
  const res = await authenticatedFetch("/api/google-sheet-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: APPS_SCRIPT_URL, action: "update_patient_case", id, data }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal update data di cloud.");
  }
  return json.remote;
}

async function apiDeleteCase(id) {
  if (!APPS_SCRIPT_URL) throw new Error("Apps Script URL tidak dikonfigurasi.");
  const res = await authenticatedFetch("/api/google-sheet-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: APPS_SCRIPT_URL, action: "delete_patient_case", id }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal menghapus dari cloud.");
  }
  return json.remote;
}

function buildCloudCreatePayload(caseData) {
  const snapshotDataUrl =
    typeof caseData?.snapshot === "string" && caseData.snapshot.startsWith("data:")
      ? caseData.snapshot
      : "";
  return {
    ...caseData,
    _pendingEdit: undefined,
    _restoredBackup: undefined,
    _localSnapshotOverride: undefined,
    snapshot: undefined,
    snapshotDataUrl,
    hkaSummary: Array.isArray(caseData?.hkaSummary) ? caseData.hkaSummary : [],
    hkaSummaryJson: JSON.stringify(caseData?.hkaSummary || []),
    preOpComponentsJson: JSON.stringify(caseData?.preOpComponents || {}),
    planningSummaryJson: caseData?.planningSummary ? JSON.stringify(caseData.planningSummary) : "",
    cupAssessmentJson: caseData?.cupAssessment ? JSON.stringify(caseData.cupAssessment) : "",
    postOpPhotosJson: JSON.stringify(caseData?.postOpPhotos || []),
    prePhotosJson: JSON.stringify(caseData?.prePhotos || []),
  };
}

function buildCloudUpdatePayload(caseData) {
  return {
    patientName: caseData?.patientName || "",
    patientRecordId: caseData?.patientRecordId || "",
    operativeSide: caseData?.operativeSide || "",
    plannedOperationDate: caseData?.plannedOperationDate || "",
    preOpUpdatedAt: caseData?.preOpUpdatedAt || "",
    procedure: caseData?.procedure || "",
    notes: caseData?.notes || "",
    implantLabel: caseData?.implantLabel || "",
    preOpSizeNum: caseData?.preOpSizeNum ?? null,
    preOpComponentsJson: JSON.stringify(caseData?.preOpComponents || {}),
    planningSummaryJson: caseData?.planningSummary ? JSON.stringify(caseData.planningSummary) : undefined,
    operationDate: caseData?.operationDate || "",
    actualImplantLabel: caseData?.actualImplantLabel || "",
    actualSizeNum: caseData?.actualSizeNum ?? null,
    postOpHka: caseData?.postOpHka ?? null,
    postOpNotes: caseData?.postOpNotes || "",
    postOpPhotos: Array.isArray(caseData?.postOpPhotos) ? caseData.postOpPhotos : [],
    prePhotos: Array.isArray(caseData?.prePhotos) ? caseData.prePhotos : [],
  };
}

async function syncPendingCases(localCases, remoteCases = []) {
  const remoteById = new Map(remoteCases.map((item) => [String(item?.id || ""), item]));
  const nextCases = [];
  const failures = [];
  let synced = 0;

  for (const caseData of localCases) {
    if (!caseData?.id || !needsCaseSync(caseData)) {
      nextCases.push(caseData);
      continue;
    }
    try {
      let createResult = null;
      const remoteCase = remoteById.get(String(caseData.id));
      if (!caseData._cloud && !remoteCase) {
        createResult = await apiCreateCase(buildCloudCreatePayload(caseData));
        remoteById.set(String(caseData.id), createResult);
      }
      if (caseData._cloud) {
        await apiUpdateCase(caseData.id, caseData._pendingEdit);
      } else if (
        !createResult || caseData.operationDate || caseData.actualImplantLabel ||
        caseData.actualSizeNum != null || caseData.postOpHka != null ||
        caseData.postOpNotes || caseData.postOpPhotos?.length ||
        caseData.prePhotos?.length
      ) {
        await apiUpdateCase(caseData.id, buildCloudUpdatePayload(caseData));
      }
      const snapshotUrl = createResult?.snapshotUrl || remoteCase?.snapshotUrl || caseData.snapshotUrl || null;
      nextCases.push({
        ...caseData,
        _pendingEdit: undefined,
        _cloud: true,
        snapshotUrl,
        snapshot: snapshotUrl || caseData.snapshot,
      });
      synced += 1;
    } catch (error) {
      nextCases.push(caseData);
      failures.push({
        id: caseData.id,
        error: error instanceof Error ? error.message : "Gagal sinkronisasi.",
      });
    }
  }
  return { cases: nextCases, synced, failures };
}

function mapCloudCase(raw) {
  let hkaSummary = [];
  try { hkaSummary = JSON.parse(raw.hkaSummaryJson || "[]"); } catch {}
  let cupAssessment = null;
  try { cupAssessment = raw.cupAssessmentJson ? JSON.parse(raw.cupAssessmentJson) : null; } catch {}
  let postOpPhotos = [];
  try { postOpPhotos = raw.postOpPhotosJson ? JSON.parse(raw.postOpPhotosJson) : []; } catch {}
  let prePhotos = [];
  try { prePhotos = raw.prePhotosJson ? JSON.parse(raw.prePhotosJson) : []; } catch {}
  let planningSummary = null;
  try { const summary = JSON.parse(raw.planningSummaryJson || "null"); if (Array.isArray(summary?.measurements) && Number.isFinite(summary.mmPerPixel)) planningSummary = summary; } catch {}
  let preOpComponents = {};
  try { preOpComponents = raw.preOpComponentsJson ? JSON.parse(raw.preOpComponentsJson) : {}; } catch {}
  return {
    id: raw.id,
    patientName: raw.patientName || "",
    patientRecordId: raw.patientRecordId || "",
    operativeSide: raw.operativeSide || "",
    plannedOperationDate: raw.plannedOperationDate || "",
    preOpUpdatedAt: raw.preOpUpdatedAt || "",
    prePhotosUpdatedAt: raw.prePhotosUpdatedAt || "",
    postOpPhotosUpdatedAt: raw.postOpPhotosUpdatedAt || "",
    procedure: raw.procedure || "",
    notes: raw.notes || "",
    imageName: raw.imageName || "",
    measurementCount: Number(raw.measurementCount || 0),
    templateCount: Number(raw.templateCount || 0),
    hkaSummary,
    implantLabel: raw.implantLabel || null,
    snapshot: raw.snapshotUrl || null,
    snapshotUrl: raw.snapshotUrl || null,
    savedAt: raw.createdAt || new Date().toISOString(),
    _cloud: true,
    cupAssessment,
    // Pre-op sizing (saved at case creation)
    preOpSizeNum: raw.preOpSizeNum != null && raw.preOpSizeNum !== ""
      ? Number(raw.preOpSizeNum) : null,
    preOpComponents,
    planningSummary,
    // Post-op data
    operationDate: raw.operationDate || "",
    actualImplantLabel: raw.actualImplantLabel || "",
    actualSizeNum: raw.actualSizeNum != null && raw.actualSizeNum !== ""
      ? Number(raw.actualSizeNum) : null,
    postOpHka: raw.postOpHka != null && raw.postOpHka !== ""
      ? Number(raw.postOpHka) : null,
    postOpNotes: raw.postOpNotes || "",
    postOpPhotos,
    postOpUpdatedAt: raw.postOpUpdatedAt || "",
    prePhotos,
  };
}

// ─── Formatting ────────────────────────────────────────────────────────────────

function formatDate(isoString) {
  if (!isoString) return "—";
  return new Date(isoString).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function timeAgo(isoString) {
  if (!isoString) return "";
  const diff = Date.now() - new Date(isoString).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} menit lalu`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} hari lalu`;
  return formatDate(isoString).split(",")[0];
}

// ─── Image Preview Lightbox ───────────────────────────────────────────────────

function ImagePreviewLightbox({ src: initialSrc, patientName, onClose, onReplaceSnapshot }) {
  const [photoFeedback, setPhotoFeedback] = useState(null);
  const [src, setSrc] = useState(initialSrc);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const containerRef = useRef(null);
  const imageRef = useRef(null);
  const gestureRef = useRef({ pointers: new Map(), gesture: null });

  const ZOOM_MIN = 1;
  const ZOOM_MAX = 5;
  const zoomStep = 1.25;

  useEffect(() => {
    setSrc(initialSrc);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [initialSrc]);

  const clampOffset = (nextOffset, scale) => {
    const container = containerRef.current;
    const image = imageRef.current;
    if (!container || !image?.naturalWidth || !image?.naturalHeight || scale <= 1) return { x: 0, y: 0 };
    const fit = Math.min(container.clientWidth / image.naturalWidth, container.clientHeight / image.naturalHeight);
    const maxX = Math.max(0, (image.naturalWidth * fit * scale - container.clientWidth) / 2);
    const maxY = Math.max(0, (image.naturalHeight * fit * scale - container.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextOffset.x)),
      y: Math.max(-maxY, Math.min(maxY, nextOffset.y)),
    };
  };

  const zoomTo = (requestedZoom, anchor) => {
    const nextZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, requestedZoom));
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || nextZoom === ZOOM_MIN) {
      setZoom(nextZoom);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const anchorX = (anchor?.x ?? rect.width / 2) - rect.width / 2;
    const anchorY = (anchor?.y ?? rect.height / 2) - rect.height / 2;
    const imageX = (anchorX - offset.x) / zoom;
    const imageY = (anchorY - offset.y) / zoom;
    setZoom(nextZoom);
    setOffset(clampOffset({ x: anchorX - imageX * nextZoom, y: anchorY - imageY * nextZoom }, nextZoom));
  };

  const resetView = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    gestureRef.current.gesture = null;
  };
  const zoomIn = () => zoomTo(zoom * zoomStep);
  const zoomOut = () => zoomTo(zoom / zoomStep);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName))) return;
      if (e.key === "+" || e.key === "=") zoomTo(zoom * zoomStep);
      if (e.key === "-") zoomTo(zoom / zoomStep);
      if (e.key === "0") resetView();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, zoom, offset]);

  // Zoom toward the pointer so detail stays under the user's focus.
  const onWheel = (e) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomTo(zoom * Math.exp(-e.deltaY * 0.002), { x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const area = containerRef.current;
    if (!area) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pointers = gestureRef.current.pointers;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const rect = area.getBoundingClientRect();
      const mid = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
      gestureRef.current.gesture = {
        type: "pinch",
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        zoom,
        imageX: (mid.x - rect.width / 2 - offset.x) / zoom,
        imageY: (mid.y - rect.height / 2 - offset.y) / zoom,
      };
      setDragging(false);
    } else if (zoom > 1) {
      gestureRef.current.gesture = { type: "pan", x: e.clientX, y: e.clientY, offsetX: offset.x, offsetY: offset.y };
      setDragging(true);
    }
  };

  const onPointerMove = (e) => {
    const state = gestureRef.current;
    if (!state.pointers.has(e.pointerId)) return;
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = state.gesture;
    if (state.pointers.size >= 2 && gesture?.type === "pinch") {
      const [a, b] = [...state.pointers.values()];
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || !gesture.distance) return;
      const midX = (a.x + b.x) / 2 - rect.left - rect.width / 2;
      const midY = (a.y + b.y) / 2 - rect.top - rect.height / 2;
      const nextZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, gesture.zoom * Math.hypot(a.x - b.x, a.y - b.y) / gesture.distance));
      setZoom(nextZoom);
      setOffset(clampOffset({ x: midX - gesture.imageX * nextZoom, y: midY - gesture.imageY * nextZoom }, nextZoom));
    } else if (state.pointers.size === 1 && gesture?.type === "pan") {
      setOffset(clampOffset({ x: gesture.offsetX + e.clientX - gesture.x, y: gesture.offsetY + e.clientY - gesture.y }, zoom));
    }
  };

  const onPointerUp = (e) => {
    const state = gestureRef.current;
    state.pointers.delete(e.pointerId);
    if (state.pointers.size === 1 && zoom > 1) {
      const [point] = state.pointers.values();
      state.gesture = { type: "pan", x: point.x, y: point.y, offsetX: offset.x, offsetY: offset.y };
      setDragging(true);
    } else {
      state.gesture = null;
      setDragging(false);
    }
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onReplaceSnapshot) return;
    setPhotoFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string" || !reader.result.startsWith("data:image/")) {
        setPhotoFeedback({ error: true, text: "Pilih file gambar yang valid." });
        return;
      }
      if (!onReplaceSnapshot(reader.result)) {
        setPhotoFeedback({ error: true, text: "Foto belum tersimpan. Periksa ruang penyimpanan." });
        return;
      }
      setSrc(reader.result);
      resetView();
      setPhotoFeedback({ error: false, text: "Foto utama tersimpan di perangkat ini." });
    };
    reader.onerror = () => setPhotoFeedback({ error: true, text: "File gambar gagal dibaca." });
    reader.readAsDataURL(file);
  };

  const pct = Math.round(zoom * 100);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center"
      style={{ background: "rgba(0,0,0,0.92)", backdropFilter: "blur(8px)" }}
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        transition={{ type: "spring", damping: 22, stiffness: 280 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Pratinjau foto kasus"
        className="relative flex min-h-0 flex-col overflow-hidden rounded-2xl shadow-2xl"
        style={{ background: "#0f172a", border: "1.5px solid rgba(56,189,248,0.2)", width: "min(96vw,1200px)", height: "min(92dvh,900px)" }}
      >
        {/* ── Header ── */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 shrink-0" style={{ borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-2 w-2 shrink-0 rounded-full bg-sky-400" />
            <span className="truncate text-xs font-black text-slate-200">{patientName || "X-Ray Preview"}</span>
          </div>
          {/* zoom badge */}
          <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black text-sky-300 tabular-nums">
            {pct}%
          </span>
          <button type="button" onClick={onClose} aria-label="Tutup pratinjau foto" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors">
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {/* ── Image area ── */}
        <div
          ref={containerRef}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={(e) => {
            const rect = containerRef.current?.getBoundingClientRect();
            if (!rect) return;
            zoomTo(zoom > 1 ? 1 : 2, { x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          className="relative min-h-0 flex-1 touch-none overflow-hidden"
          style={{ background: "#070d1a", cursor: zoom > 1 ? (dragging ? "grabbing" : "grab") : "default", userSelect: "none" }}
        >
          <img
            ref={imageRef}
            src={src}
            alt={patientName || "X-Ray"}
            draggable={false}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
              transformOrigin: "center center",
              transition: dragging ? "none" : "transform 0.12s ease-out",
              pointerEvents: "none",
            }}
          />
        </div>

        {/* ── Toolbar ── */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4" style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
          {/* zoom controls */}
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={zoomOut} disabled={zoom <= ZOOM_MIN} aria-label="Perkecil" className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white disabled:opacity-30 transition-colors" title="Zoom out ( - )">
              <ZoomOut className="h-4 w-4" />
            </button>
            <button type="button" onClick={resetView} className="min-w-[52px] rounded-lg bg-white/8 px-2.5 py-2 text-[10px] font-black text-slate-300 hover:bg-white/15 hover:text-white transition-colors" title="Reset (0)" aria-label="Reset zoom">
              {pct}%
            </button>
            <button type="button" onClick={zoomIn} disabled={zoom >= ZOOM_MAX} aria-label="Perbesar" className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white disabled:opacity-30 transition-colors" title="Zoom in ( + )">
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          {onReplaceSnapshot && <div className="flex items-center gap-1.5">
            <span className="hidden text-[9px] text-slate-500 sm:block">Scroll / pinch untuk zoom · drag untuk geser</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-[10px] font-black text-white transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg,#0ea5e9,#0369a1)" }}
              title="Ganti foto utama"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Ganti foto utama
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </div>}
        </div>
        {photoFeedback && <p role={photoFeedback.error ? "alert" : "status"} className={`px-4 pb-3 text-xs ${photoFeedback.error ? "text-red-300" : "text-emerald-300"}`}>{photoFeedback.text}</p>}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

// ─── Case Card Skeleton ───────────────────────────────────────────────────────

function CaseCardSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-3 animate-pulse"
      style={{ background: "var(--soft-card-bg, #fff)" }}>
      {/* Thumbnail */}
      <div className="h-[72px] w-[72px] shrink-0 rounded-xl bg-slate-200" />
      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
        <div className="h-3 w-2/5 rounded-full bg-slate-200" />
        <div className="h-2.5 w-1/3 rounded-full bg-slate-200" />
        <div className="flex gap-1.5">
          <div className="h-5 w-20 rounded-full bg-slate-200" />
          <div className="h-5 w-16 rounded-full bg-slate-200" />
        </div>
      </div>
      {/* Right */}
      <div className="flex flex-col items-end gap-2 py-1">
        <div className="h-2.5 w-12 rounded-full bg-slate-200" />
        <div className="h-5 w-14 rounded-full bg-slate-200" />
      </div>
    </div>
  );
}

// ─── Syncing Toast ────────────────────────────────────────────────────────────

function SyncingToast({ syncing, text = "Menyimpan ke cloud..." }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {syncing && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ type: "spring", damping: 22, stiffness: 300 }}
          className="fixed bottom-6 left-1/2 z-[99990] -translate-x-1/2"
        >
          <div className="flex items-center gap-2.5 rounded-full px-4 py-2.5 shadow-2xl"
            style={{ background: "#1a0d2e", border: "1px solid rgba(168,85,247,0.3)" }}>
            <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-purple-400 border-t-transparent" />
            <span className="text-[11px] font-black text-purple-200">{text}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ─── Case Card ────────────────────────────────────────────────────────────────

function CaseMatchBadge({ caseData, compact = false }) {
  const match = getCaseSizeMatch(caseData);
  if (!match) return null;
  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded-full border font-bold ${compact ? "px-1.5 py-0.5 text-[7px]" : "px-2 py-0.5 text-[8px]"} ${
      match.matched
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
        : "border-amber-500/30 bg-amber-500/10 text-amber-300"
    }`} title={`${match.matchedCount}/${match.total} komponen sesuai Pre-Op`}>
      {match.matched ? "Pre/Post sesuai" : `Perlu cek ${match.total - match.matchedCount}/${match.total}`}
    </span>
  );
}

function CaseCard({ c, onSelect, onDelete, onRetrySync, syncBusy, syncActive, selected, onUpdateSnapshot }) {
  const [showPreview, setShowPreview] = useState(false);
  const hkaList = c.hkaSummary || [];
  const thumbnail = snapshotSrc(c.snapshot || c.snapshotUrl || null);
  const syncStatus = onRetrySync && (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5 text-[10px] text-amber-200">
      <span role="status">{syncActive ? "Menyinkronkan kasus…" : "Menunggu sinkronisasi"}</span>
      <button
        type="button"
        aria-label={`Sinkronkan kasus ${c.patientName || "pasien"}`}
        disabled={syncBusy}
        onClick={() => onRetrySync(c.id)}
        className="min-h-8 rounded-md px-2 font-bold underline disabled:opacity-50"
      >
        Coba lagi
      </button>
    </div>
  );

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={`hidden min-h-[64px] grid-cols-[30px_54px_minmax(96px,1.2fr)_minmax(84px,.9fr)_minmax(90px,1fr)_76px_82px_84px] items-center gap-1.5 rounded-lg border px-1.5 transition 2xl:grid ${
          selected
            ? "border-violet-500 bg-violet-500/10"
            : "border-slate-700/80 bg-[#111d2d] hover:border-slate-600 hover:bg-[#142236]"
        }`}
      >
        <button type="button" onClick={() => onSelect(c)} aria-label={`Pilih kasus ${c.patientName || "pasien"}`} className={`grid h-5 w-5 place-items-center rounded border text-[10px] ${selected ? "border-violet-400 bg-violet-600 text-white" : "border-slate-600 text-transparent"}`}>✓</button>
        <button type="button" onClick={() => thumbnail ? setShowPreview(true) : onSelect(c)} className="h-12 min-w-0 overflow-hidden rounded bg-slate-950" aria-label="Pratinjau X-ray">
          {thumbnail ? <img src={thumbnail} alt="X-ray" className="h-full w-full object-cover" /> : <Activity className="mx-auto h-full w-5 text-slate-600" />}
        </button>
        <button type="button" onClick={() => onSelect(c)} className="min-w-0 text-left">
          <strong className="block truncate text-[11px] text-slate-100">{c.patientName || "Pasien Tanpa Nama"}</strong>
          <small className="mt-1 block truncate text-[9px] text-slate-500">{c.imageName || `${c.measurementCount || 0} pengukuran`}</small>
        </button>
        <div className="min-w-0"><span className="inline-flex rounded bg-slate-700 px-2 py-1 text-[9px] font-black text-slate-200">{getProcType(c.procedure)?.toUpperCase() || "OTHER"}</span><small className="mt-1 block truncate text-[8px] text-slate-500">{c.procedure || "Belum ada prosedur"}</small></div>
        <div className="min-w-0"><span className="block truncate text-[9px] text-slate-300">{c.implantLabel || "Belum ada implant"}</span><small className="mt-1 block text-[8px] text-slate-500">{c.templateCount || 0} template</small></div>
        <div className="flex min-w-0 flex-col items-center gap-1">
          <span className={`inline-flex min-h-7 items-center justify-center rounded-md px-2 text-[9px] font-black ${c.actualImplantLabel || c.actualSizeNum != null ? "bg-emerald-500/20 text-emerald-300" : "bg-blue-500/20 text-blue-300"}`}>{c.actualImplantLabel || c.actualSizeNum != null ? "Post-Op ✓" : "Planning"}</span>
          <CaseMatchBadge caseData={c} compact />
        </div>
        <div><span className="block text-[9px] text-slate-300">{timeAgo(c.savedAt)}</span><small className="mt-1 block text-[8px] text-slate-500">{formatDate(c.savedAt).split(",")[0]}</small></div>
        <div className="flex min-w-0 items-center gap-1"><button type="button" onClick={() => onSelect(c)} className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-1.5 text-[8px] font-black text-slate-200 hover:border-violet-500 hover:text-white"><FolderOpen size={12} className="shrink-0" /><span className="truncate">Buka</span></button><button type="button" onClick={() => onDelete(c.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-slate-800 text-slate-500 hover:bg-red-500/15 hover:text-red-400" aria-label="Hapus kasus" title="Hapus kasus"><Trash2 size={12} /></button></div>
        {syncStatus && <div className="col-span-full">{syncStatus}</div>}
      </motion.div>
      <motion.div
        layout
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: -20 }}
        className={`group relative overflow-hidden rounded-lg border transition-all 2xl:hidden ${
          selected
            ? "border-cyan-400 bg-cyan-500/10 ring-1 ring-cyan-400/30"
            : c.actualImplantLabel || c.actualSizeNum != null
              ? "border-emerald-500/50 bg-[#111d2d] hover:border-emerald-400"
              : "border-sky-500/50 bg-[#111d2d] hover:border-sky-400"
        }`}
      >
        <div className="flex items-stretch gap-0">

          {/* thumbnail */}
          <div className="relative flex h-20 w-16 shrink-0 flex-col overflow-hidden border-r border-slate-600 bg-slate-950">
            {thumbnail ? (
              <>
                <img
                  src={thumbnail}
                  alt="X-ray"
                  className={`min-h-0 w-full object-cover transition-all duration-300 group-hover:opacity-60 ${c.postOpPhotos?.length > 0 ? "flex-1" : "h-full"}`}
                />
                {/* overlay zoom button */}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setShowPreview(true); }}
                  className={`absolute left-0 right-0 top-0 flex flex-col items-center justify-center gap-1 bg-slate-950/20 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 ${c.postOpPhotos?.length > 0 ? "bottom-[28px]" : "bottom-0"}`}
                  aria-label="Pratinjau X-ray"
                  title="Pratinjau X-ray"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/90 shadow-lg">
                    <ZoomIn className="h-3.5 w-3.5 text-white" />
                  </div>
                </button>
              </>
            ) : (
              <div className={`flex flex-col items-center justify-center gap-1 ${c.postOpPhotos?.length > 0 ? "flex-1" : "h-full w-full"}`} style={{ minHeight: 60 }}>
                <Activity className="h-6 w-6 text-slate-600" />
                <span className="text-[7px] text-slate-600">Tanpa foto</span>
              </div>
            )}
            {/* Post-op photo strip */}
            {c.postOpPhotos?.length > 0 && (
              <div className="flex h-7 shrink-0 gap-0.5 bg-slate-950/80 px-0.5 py-0.5">
                {c.postOpPhotos.slice(0, 3).map((src, i) => (
                  <div key={i} className="flex-1 overflow-hidden rounded-sm">
                    <img src={snapshotSrc(src)} alt="" className="h-full w-full object-cover opacity-80" />
                  </div>
                ))}
                {c.postOpPhotos.length > 3 && (
                  <div className="flex flex-1 items-center justify-center rounded-sm bg-slate-700/80">
                    <span className="text-[7px] font-black text-slate-300">+{c.postOpPhotos.length - 3}</span>
                  </div>
                )}
              </div>
            )}
            {/* cloud badge */}
            {c._cloud && (
              <div className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-500/80">
                <Cloud className="h-2.5 w-2.5 text-white" />
              </div>
            )}
          </div>

          {/* content */}
          <button
            type="button"
            onClick={() => onSelect(c)}
              className="flex min-h-[72px] min-w-0 flex-1 flex-col gap-0.5 px-2 py-1.5 text-left"
          >
            {/* Row 1: name + badges */}
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-black text-slate-100">
                {c.patientName || "Pasien Tanpa Nama"}
              </span>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {c.postOpPhotos?.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-1.5 py-0.5 text-[7px] font-black text-teal-700">
                    <ImageIcon size={11} aria-hidden="true" /> {c.postOpPhotos.length} foto
                  </span>
                )}
                {c.actualImplantLabel && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[7px] font-black text-emerald-700">
                    POST-OP ✓
                  </span>
                )}
              </div>
            </div>
            {/* Row 2: procedure */}
            <p className="truncate text-[9px] text-slate-400">{c.procedure || "Belum ada prosedur"}</p>
            <CaseMatchBadge caseData={c} compact />
            {/* Row 3: pre-op component chips (max 2) */}
            {c.implantLabel && (
              <div className="mt-0.5 flex min-w-0 gap-0.5 overflow-hidden">
                {c.implantLabel.split(" · ").slice(0, 2).map((part, i) => (
                  <span key={i} className="truncate rounded border border-sky-500/30 bg-sky-500/10 px-1 py-0.5 text-[8px] text-sky-200">
                    {part.trim()}
                  </span>
                ))}
                {c.implantLabel.split(" · ").length > 2 && (
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[8px] text-slate-400">
                    +{c.implantLabel.split(" · ").length - 2}
                  </span>
                )}
              </div>
            )}
            {/* Row 4: cup assessment badge */}
            {c.cupAssessment && (
              <div className="mt-0.5 flex items-center gap-1">
                <span className="rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[8px] font-black text-amber-700">
                  ⊙ INC {parseFloat(c.cupAssessment.inclination).toFixed(1)}° AV {parseFloat(c.cupAssessment.anteversion).toFixed(1)}°
                </span>
              </div>
            )}
            {/* Row 5: HKA + time */}
            <div className="mt-0.5 flex flex-wrap items-center gap-1">
              {hkaList.slice(0, 2).map((h, i) => (
                <span key={i} className={`rounded-full px-1.5 py-0.5 text-[8px] font-black ${
                  h.direction === "varus" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                }`}>
                  {h.absoluteDeviation?.toFixed?.(1) ?? h.absoluteDeviation}° {h.direction}
                </span>
              ))}
              <span className="ml-auto flex items-center gap-0.5 text-[8px] text-slate-400">
                <Clock className="h-2 w-2" />{timeAgo(c.savedAt)}
              </span>
            </div>
          </button>

          {/* actions */}
          <div className="flex flex-col items-center justify-between py-2 pr-2">
            <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-600" />
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDelete(c.id); }}
              className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 text-slate-400 opacity-100 transition hover:bg-red-500/15 hover:text-red-400 sm:h-7 sm:w-7 sm:opacity-0 sm:group-hover:opacity-100"
              aria-label="Hapus kasus"
              title="Hapus kasus"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
        {syncStatus}
      </motion.div>

      {/* Lightbox preview */}
      <AnimatePresence>
        {showPreview && thumbnail && (
          <ImagePreviewLightbox
            src={thumbnail}
            patientName={c.patientName}
            onClose={() => setShowPreview(false)}
            onReplaceSnapshot={(dataUrl) => onUpdateSnapshot?.(c.id, dataUrl)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Save Form ────────────────────────────────────────────────────────────────

function PlanningSummary({ summary }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold">Ringkasan Rencana</h3>
      <ul className="space-y-1 break-words text-xs text-slate-300">
        {planningSummaryLines(summary).map((line, index) => <li key={index}>{line}</li>)}
      </ul>
      {!!summary.measurements.length && (
        <table className="w-full text-left text-xs tabular-nums">
          <thead><tr><th scope="col">Metrik</th><th scope="col">Awal</th><th scope="col">Saat disimpan</th></tr></thead>
          <tbody>{summary.measurements.map(({ key, unit, initial, value }) => (
            <tr key={key} className="border-t border-slate-700">
              <th scope="row" className="py-1.5 font-medium">{key}</th>
              <td>{formatPlanningValue(initial, unit)}</td>
              <td>{formatPlanningValue(value, unit)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

function SaveForm({ currentSession, cases = [], onSave, onCancel, onOpenExisting }) {
  const [patientName, setPatientName] = useState("");
  const [patientRecordId, setPatientRecordId] = useState("");
  const [operativeSide, setOperativeSide] = useState(currentSession?.operativeSide || "");
  const [plannedOperationDate, setPlannedOperationDate] = useState("");
  const [duplicateReview, setDuplicateReview] = useState(false);
  const [nameFieldFocused, setNameFieldFocused] = useState(false);
  const [nameFieldHovered, setNameFieldHovered] = useState(false);
  const [procedure, setProcedure] = useState(currentSession?.procedure === "hip" ? "Total Hip Arthroplasty (THA)" : "Total Knee Arthroplasty (TKA)");
  const [notes, setNotes] = useState(() => {
    const isHip = currentSession?.procedure === "hip";
    const plan = isHip ? currentSession.hipPlan : currentSession?.kneePlan;
    const backup = String(plan?.backup || "").trim();
    if (!backup) return "";
    const escaped = backup.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<p>Ukuran cadangan ${isHip ? "Hip" : "Knee"}: ${escaped}</p>`;
  });
  const [preOpSizes, setPreOpSizes] = useState(() => buildPreOpSizesFromSession(currentSession, getProcType(procedure)));

  const implantLayers = (currentSession?.implantLayers || []).filter((item) => item?.label);
  const fallbackLabel = currentSession?.implant?.label || null;
  const allLabels = implantLayers.length > 0
    ? implantLayers.map((i) => i.label)
    : fallbackLabel ? [fallbackLabel] : [];

  const procType = getProcType(procedure);
  const compConfig = procType ? PREOP_COMPONENTS[procType] : null;
  const allCompFields = compConfig ? [compConfig.primary, ...compConfig.extras] : [];

  const setSize = (key, val) => setPreOpSizes((prev) => ({ ...prev, [key]: normalizeSizeValue(val) }));
  const normalizedName = normalizePatientName(patientName);
  const duplicateCases = normalizedName
    ? cases.filter((item) => normalizePatientName(item.patientName) === normalizedName)
      .sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0))
    : [];
  const similarCases = normalizedName.length >= 2
    ? cases.filter((item) => normalizePatientName(item.patientName).includes(normalizedName))
      .sort((a, b) => {
        const exactDelta = Number(normalizePatientName(b.patientName) === normalizedName) - Number(normalizePatientName(a.patientName) === normalizedName);
        return exactDelta || new Date(b.savedAt || 0) - new Date(a.savedAt || 0);
      })
    : [];
  const recordId = normalizePatientName(patientRecordId);
  const possibleDuplicates = cases.filter((item) => {
    const existingId = normalizePatientName(item.patientRecordId);
    const sameIdentity = recordId && existingId
      ? recordId === existingId
      : normalizedName && normalizedName === normalizePatientName(item.patientName);
    const sameProcedure = normalizePatientName(item.procedure) === normalizePatientName(procedure)
      || (!/revision|revisi/i.test(item.procedure + procedure) && procType && procType === getProcType(item.procedure));
    const existingSide = item.operativeSide || item.cupAssessment?.side || item.hkaSummary?.[0]?.side;
    const existingDate = String(item.operationDate || item.plannedOperationDate || "").slice(0, 10);
    return sameIdentity && sameProcedure &&
      (!operativeSide || !["left", "right"].includes(existingSide) || operativeSide === existingSide) &&
      (!plannedOperationDate || !existingDate || plannedOperationDate === existingDate);
  });

  useEffect(() => {
    setDuplicateReview(false);
  }, [patientName, patientRecordId, procedure, operativeSide, plannedOperationDate]);

  function submitCase(force = false) {
    if (possibleDuplicates.length && !force) {
      setDuplicateReview(true);
      return;
    }
    onSave({
      patientName: patientName.trim(),
      patientRecordId: patientRecordId.trim(),
      procedure,
      operativeSide,
      plannedOperationDate,
      notes: notes.trim(),
      preOpSizes,
    });
  }

  const showDuplicateInfo = nameFieldFocused || nameFieldHovered;
  const procedureGroup = getCaseProcedureGroup(procedure);
  const suggestionGroups = [procedureGroup, ...["KNEE", "HIP", "LAINNYA"].filter((group) => group !== procedureGroup)]
    .map((group) => ({
      group,
      items: similarCases.filter((item) => getCaseProcedureGroup(item.procedure) === group).slice(0, 3),
    }))
    .filter((group) => group.items.length > 0);

  // Reset sizes when procedure type changes
  useEffect(() => { setPreOpSizes(buildPreOpSizesFromSession(currentSession, getProcType(procedure))); }, [procedure]);

  const stats = [
    currentSession?.measurementCount && `${currentSession.measurementCount} ukur`,
    currentSession?.templateCount && `${currentSession.templateCount} tmpl`,
    (currentSession?.hkaSummary || []).length && `${(currentSession.hkaSummary || []).length} HKA`,
    allLabels.length && `${allLabels.length} implant`,
    currentSession?.cupAssessment && `Cup INC ${parseFloat(currentSession.cupAssessment.inclination).toFixed(1)}° AV ${parseFloat(currentSession.cupAssessment.anteversion).toFixed(1)}°`,
  ].filter(Boolean);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onCancel}
        className="fixed inset-0 z-[9994] flex items-end justify-center p-3 pb-[calc(env(safe-area-inset-bottom)+12px)] sm:items-center sm:p-6"
        style={{ background: "rgba(4,6,18,0.70)", backdropFilter: "blur(8px)" }}
      >
        <motion.div
          initial={{ y: 40, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 30, opacity: 0, scale: 0.97 }}
          transition={{ type: "spring", damping: 26, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-case-title"
          className="glass-panel flex w-full max-w-[480px] flex-col overflow-hidden rounded-2xl shadow-2xl sm:rounded-[24px]"
          style={{
            background: "var(--soft-raised-bg, #fff)",
            border: "1px solid var(--soft-border, #e2e8f0)",
            height: "min(90dvh, 780px)",
            maxHeight: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px)",
          }}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center gap-2.5 border-b px-4 py-3 sm:gap-3 sm:px-5 sm:py-4"
            style={{ borderColor: "var(--soft-border)", background: "var(--soft-inset-bg)" }}>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600">
              <Download className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="new-case-title" className="text-[13px] font-black" style={{ color: "var(--soft-text-hi)" }}>Simpan Kasus Baru</h2>
              {stats.length > 0 && (
                <p className="text-[9px] opacity-50 truncate" style={{ color: "var(--soft-text)" }}>{stats.join(" · ")}</p>
              )}
            </div>
            <button type="button" onClick={onCancel}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition hover:opacity-70"
              style={{ background: "var(--soft-border)" }}>
              <X className="h-3.5 w-3.5" style={{ color: "var(--soft-text)" }} />
            </button>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
            {/* Nama + Prosedur */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                className="relative flex flex-col gap-1"
                onMouseEnter={() => setNameFieldHovered(true)}
                onMouseLeave={() => setNameFieldHovered(false)}
              >
                <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: "var(--soft-text)" }}>Nama Pasien</span>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  onFocus={() => setNameFieldFocused(true)}
                  onBlur={() => setNameFieldFocused(false)}
                  placeholder="Nama pasien"
                  autoFocus
                  aria-invalid={duplicateCases.length > 0}
                  aria-expanded={showDuplicateInfo}
                  aria-describedby={similarCases.length > 0 ? "duplicate-patient-info" : undefined}
                  className={`w-full rounded-xl border px-2.5 py-2 pr-24 text-base outline-none transition focus:ring-2 sm:text-xs ${duplicateCases.length > 0 ? "border-amber-400 focus:ring-amber-400/20" : similarCases.length > 0 ? "border-sky-400 focus:ring-sky-400/20" : ""}`}
                  style={{ background: duplicateCases.length > 0 ? "rgba(245,158,11,0.08)" : similarCases.length > 0 ? "rgba(14,165,233,0.07)" : "var(--soft-inset-bg)", color: "var(--soft-text-hi)" }}
                />
                {similarCases.length > 0 && (
                  <span className={`pointer-events-none absolute right-2 top-[26px] inline-flex items-center gap-1 rounded-full px-1.5 py-1 text-[8px] font-bold ${duplicateCases.length > 0 ? "bg-amber-500/15 text-amber-600" : "bg-sky-500/15 text-sky-600"}`}>
                    <AlertCircle className="h-3 w-3" />
                    {duplicateCases.length > 0 ? `Nama sama · ${duplicateCases.length}` : `Nama serupa · ${similarCases.length}`}
                  </span>
                )}
                {showDuplicateInfo && normalizedName.length >= 2 && similarCases.length > 0 && (
                  <div
                    id="duplicate-patient-info"
                    role="status"
                    className={`relative z-20 mt-1 w-full overflow-hidden rounded-lg border bg-[#101a28] text-left shadow-lg shadow-black/30 sm:absolute sm:left-0 sm:top-full sm:mt-2 sm:w-[min(390px,calc(100vw-64px))] sm:rounded-xl sm:shadow-2xl ${duplicateCases.length > 0 ? "border-amber-400/50" : "border-slate-600"}`}
                  >
                    <div className={`flex items-center gap-1.5 border-b px-2 py-1.5 sm:items-start sm:gap-2 sm:px-3 sm:py-2 ${duplicateCases.length > 0 ? "border-amber-400/20 bg-amber-500/10" : "border-slate-700 bg-slate-800/70"}`}>
                      <AlertCircle className={`h-3.5 w-3.5 shrink-0 sm:mt-0.5 sm:h-4 sm:w-4 ${duplicateCases.length > 0 ? "text-amber-400" : "text-sky-400"}`} />
                      <div className="min-w-0">
                        <p className={`text-[9px] font-bold leading-tight sm:text-[10px] ${duplicateCases.length > 0 ? "text-amber-200" : "text-slate-100"}`}>
                          {duplicateCases.length > 0 ? "Nama pasien sudah tercatat" : "Nama serupa ditemukan"}
                          <span className="font-normal text-slate-300"> · periksa sebelum menyimpan</span>
                        </p>
                      </div>
                    </div>
                    <div className="max-h-28 space-y-1 overflow-y-auto p-1.5 sm:max-h-52 sm:space-y-2 sm:p-2">
                      {suggestionGroups.map(({ group, items }) => (
                        <section key={group} aria-label={`Kasus ${group}`}>
                          <div className="mb-0.5 flex items-center justify-between px-1">
                            <span className="text-[7px] font-black tracking-wider text-slate-400 sm:text-[8px]">{group} · {group === "HIP" ? "THA / Hemi" : group === "KNEE" ? "TKA / UKA" : "Lainnya"}</span>
                            <span className="text-[7px] text-slate-500 sm:text-[8px]">{items.length} kasus</span>
                          </div>
                          <div className="space-y-1">
                            {items.slice(0, 2).map((existingCase) => {
                              const isExact = normalizePatientName(existingCase.patientName) === normalizedName;
                              const isPostOp = Boolean(existingCase.actualImplantLabel || existingCase.actualSizeNum != null);
                              return (
                                <div key={existingCase.id} className={`rounded-md border px-2 py-1.5 transition-colors sm:rounded-lg sm:px-2.5 sm:py-2 ${isExact ? "border-amber-400/50 bg-amber-500/10" : "border-slate-700/80 bg-slate-900/70 hover:border-sky-500/50"}`}>
                                  <div className="flex min-w-0 items-center justify-between gap-2">
                                    <span className="truncate text-[9px] font-semibold text-slate-100 sm:text-[10px]">{existingCase.patientName || "Tanpa Nama"}</span>
                                    <span className={`shrink-0 rounded-full px-1 py-0.5 text-[7px] font-bold sm:px-1.5 sm:text-[8px] ${isExact ? "bg-amber-500/20 text-amber-200" : "bg-sky-500/15 text-sky-200"}`}>
                                      {isExact ? "SAMA" : "SERUPA"}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2 text-[8px] text-slate-400 sm:mt-1 sm:text-[9px]">
                                    <span className="truncate">{existingCase.procedure || "Prosedur belum dicatat"}</span>
                                    <span className={`shrink-0 ${isPostOp ? "text-emerald-300" : "text-sky-300"}`}>{isPostOp ? "Post-op" : "Planning"}</span>
                                  </div>
                                  <div className="mt-0.5 hidden min-w-0 items-center justify-between gap-2 text-[8px] text-slate-500 sm:flex">
                                    <span className="truncate">{existingCase.actualImplantLabel || existingCase.implantLabel || "Implant belum dicatat"}</span>
                                    <span className="shrink-0">{formatDate(existingCase.savedAt)}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  </div>
                )}
                {showDuplicateInfo && normalizedName.length >= 2 && similarCases.length === 0 && (
                  <p className="text-[8px] leading-tight text-slate-500 sm:absolute sm:left-0 sm:top-full sm:mt-1 sm:text-[9px]">
                    Tidak ada nama cocok di riwayat {procedureGroup.toLowerCase()}.
                  </p>
                )}
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: "var(--soft-text)" }}>Prosedur</span>
                <select
                  value={procedure}
                  onChange={(e) => setProcedure(e.target.value)}
                  className="w-full rounded-xl border px-2.5 py-2 text-base outline-none transition focus:ring-2 sm:text-xs"
                  style={{ borderColor: "var(--soft-border)", background: "var(--soft-inset-bg)", color: "var(--soft-text-hi)" }}
                >
                  <option>Total Knee Arthroplasty (TKA)</option>
                  <option>Total Hip Arthroplasty (THA)</option>
                  <option>Unicompartmental Knee Arthroplasty (UKA)</option>
                  <option>Revision Knee Arthroplasty</option>
                  <option>Hemiarthroplasty Hip</option>
                  <option>Osteotomy</option>
                  <option>Lainnya</option>
                </select>
              </label>
              {currentSession?.planningSummary && (
                <details className="rounded-lg border border-slate-600 p-2.5">
                  <summary className="cursor-pointer text-xs font-semibold">Tinjau ringkasan rencana</summary>
                  <div className="mt-2"><PlanningSummary summary={{ ...currentSession.planningSummary, sizes: buildPreOpComponents(preOpSizes) }} /></div>
                </details>
              )}
              <label className="flex flex-col gap-1 text-xs">
                ID pasien (opsional)
                <input value={patientRecordId} onChange={(event) => setPatientRecordId(event.target.value)}
                  maxLength={80} className="min-h-10 rounded-xl border border-slate-500 px-2.5 text-base sm:text-xs"
                  style={{ background: "var(--soft-inset-bg)", color: "var(--soft-text-hi)" }} />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                Sisi operasi
                <select value={operativeSide} onChange={(event) => setOperativeSide(event.target.value)}
                  className="min-h-10 rounded-xl border border-slate-500 px-2.5 text-base sm:text-xs"
                  style={{ background: "var(--soft-inset-bg)", color: "var(--soft-text-hi)" }}>
                  <option value="">Belum ditentukan</option><option value="left">Kiri</option><option value="right">Kanan</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                Rencana tanggal operasi
                <input type="date" value={plannedOperationDate} onChange={(event) => setPlannedOperationDate(event.target.value)}
                  className="min-h-10 rounded-xl border border-slate-500 px-2.5 text-base sm:text-xs"
                  style={{ background: "var(--soft-inset-bg)", color: "var(--soft-text-hi)" }} />
              </label>

            </div>

            {/* Canvas implant chips */}
            {allLabels.length > 0 && (
              <div className="flex flex-wrap gap-1">
                <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest mr-1" style={{ color: "var(--soft-text)" }}>
                  <Layers className="h-2.5 w-2.5" />
                </span>
                {allLabels.map((label, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px]"
                    style={{ borderColor: "var(--soft-border)", color: "var(--soft-text-hi)", background: "var(--soft-inset-bg)" }}>
                    <CheckCircle2 className="h-2.5 w-2.5 text-emerald-500" />
                    {label}
                  </span>
                ))}
              </div>
            )}

            {/* Ukuran komponen */}
            {compConfig && (
              <div className="space-y-1.5 rounded-xl border p-3"
                style={{ borderColor: "var(--soft-border)", background: "var(--soft-inset-bg)" }}>
                <span className="text-[9px] font-black uppercase tracking-widest text-blue-500">
                  Rencana Ukuran — {compConfig.primary.label}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {allCompFields.map((comp) => (
                    <label key={comp.key} className="flex flex-col gap-0.5">
                      <span className="text-[8px]" style={{ color: "var(--soft-text)" }}>
                        {comp.label}
                        {comp.unit !== "size" && <span className="opacity-50"> ({comp.unit})</span>}
                        {comp.optional && <span className="ml-0.5 italic opacity-40"> *</span>}
                      </span>
                      <input
                        type={comp.unit === "size" ? "text" : "number"}
                        step={comp.unit === "size" ? undefined : "0.5"}
                        min={comp.unit === "size" ? undefined : "0"}
                        value={preOpSizes[comp.key] ?? ""}
                        onChange={(e) => setSize(comp.key, e.target.value)}
                        placeholder={comp.hint}
                        className="w-full rounded-lg border px-2 py-1.5 text-base outline-none transition sm:text-xs"
                        style={{ borderColor: "var(--soft-border)", background: "var(--soft-raised-bg)", color: "var(--soft-text-hi)" }}
                      />
                      {comp.unit === "size" && <small className="text-[7px] leading-tight text-slate-500">{describeSizeSelection(preOpSizes[comp.key]) || "Ukuran tunggal atau rentang, contoh 2-3"}</small>}
                      {comp.note && <small className="text-[7px] leading-tight text-slate-500">{comp.note}</small>}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Hasil Pengukuran */}
            {((currentSession?.hkaSummary || []).length > 0 || currentSession?.cupAssessment) && (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--soft-border)" }}>
                <div className="flex items-center gap-1.5 px-3 py-2" style={{ background: "var(--soft-inset-bg)", borderBottom: "1px solid var(--soft-border)" }}>
                  <Activity className="h-3 w-3 text-violet-500 shrink-0" />
                  <span className="text-[9px] font-black uppercase tracking-widest text-violet-500">Hasil Pengukuran</span>
                </div>
                <div className="divide-y" style={{ divideColor: "var(--soft-border)" }}>
                  {(currentSession.hkaSummary || []).map((m, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0 text-[8px] font-black uppercase"
                          style={{ color: "var(--soft-text)", opacity: 0.5 }}>
                          {m.side === "left" ? "Kiri" : "Kanan"}
                        </span>
                        <span className="text-[9px] truncate" style={{ color: "var(--soft-text)" }}>{m.modeLabel || "HKA"}</span>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black ${
                        m.absoluteDeviation !== null && m.absoluteDeviation < 3
                          ? "bg-emerald-100 text-emerald-700"
                          : m.absoluteDeviation !== null && m.absoluteDeviation <= 5
                          ? "bg-amber-100 text-amber-700"
                          : "bg-red-100 text-red-700"
                      }`}>
                        {m.absoluteDeviation !== null ? `${m.absoluteDeviation.toFixed(1)}°` : "—"}
                        {m.direction && m.absoluteDeviation !== null ? ` ${m.direction === "varus" ? "Varus" : "Valgus"}` : ""}
                      </span>
                    </div>
                  ))}
                  {currentSession?.cupAssessment && (
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-[9px]" style={{ color: "var(--soft-text)" }}>Cup Inclination / Anteversion</span>
                      <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[9px] font-black text-sky-700">
                        {parseFloat(currentSession.cupAssessment.inclination).toFixed(1)}° / {parseFloat(currentSession.cupAssessment.anteversion).toFixed(1)}°
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Catatan */}
            <label className="flex flex-col gap-1">
              <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: "var(--soft-text)" }}>Catatan</span>
              <RichTextEditor
                value={notes}
                onChange={setNotes}
                placeholder="Catatan singkat (opsional)"
                minHeightClass="min-h-[64px]"
              />
            </label>
          </div>

          {/* Footer buttons */}
          {duplicateReview && possibleDuplicates.length > 0 && (
            <section aria-label="Kemungkinan duplikat" className="max-h-44 shrink-0 overflow-y-auto border-t border-amber-500/40 bg-amber-950 px-4 py-3 text-amber-100">
              <h3 className="text-xs font-bold">Kasus serupa sudah ada</h3>
              <ul className="mt-2 space-y-1.5">
                {possibleDuplicates.slice(0, 5).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <span>{item.patientName} · {item.procedure}</span>
                    <button type="button" onClick={() => onOpenExisting(item.id)} className="min-h-9 shrink-0 rounded-md border border-amber-300/50 px-2 font-semibold">Buka kasus</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="flex shrink-0 gap-2 border-t px-4 py-3 sm:gap-2.5 sm:px-5 sm:py-4"
            style={{ borderColor: "var(--soft-border)", background: "var(--soft-inset-bg)" }}>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-2xl border px-5 py-2.5 text-xs font-black transition hover:opacity-80"
              style={{ borderColor: "var(--soft-border)", color: "var(--soft-text)", background: "var(--soft-raised-bg)" }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => submitCase(duplicateReview)}
              disabled={!patientName.trim()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2.5 text-xs font-black text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-500 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {duplicateReview ? "Tetap buat kasus baru" : "Simpan Kasus"}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

// ─── Edit Case Modal ───────────────────────────────────────────────────────────

function EditCaseModal({ isOpen, caseData, onSave, onClose, onMinimize }) {
  const [patientName, setPatientName] = useState(caseData?.patientName || "");
  const [procedure, setProcedure] = useState(caseData?.procedure || "Total Knee Arthroplasty (TKA)");
  const [notes, setNotes] = useState(caseData?.notes || "");
  const [preOpSizes, setPreOpSizes] = useState({});
  const [saving, setSaving] = useState(false);

  // Restore all fields (including pre-filled sizes) when caseData changes
  useEffect(() => {
    if (!caseData) return;
    setPatientName(caseData.patientName || "");
    const proc = caseData.procedure || "Total Knee Arthroplasty (TKA)";
    setProcedure(proc);
    setNotes(caseData.notes || "");
    const procType = getProcType(proc);
    const parsed = parseImplantLabel(caseData.implantLabel, procType);
    setPreOpSizes({ ...parsed, ...(caseData.preOpComponents || {}) });
  }, [caseData?.id]);

  const procType = getProcType(procedure);
  const compConfig = procType ? PREOP_COMPONENTS[procType] : null;
  const allCompFields = compConfig ? [compConfig.primary, ...compConfig.extras] : [];
  const setSize = (key, val) => setPreOpSizes((prev) => ({ ...prev, [key]: normalizeSizeValue(val) }));

  const handleSubmit = async () => {
    const structuredLabel = buildStructuredLabel(procType, preOpSizes);
    const primaryKey = compConfig?.primary?.key;
    const primaryVal = primaryKey ? preOpSizes[primaryKey] : null;
    const primarySelection = parseSizeSelection(primaryVal);
    const preOpSizeNum = primarySelection?.kind === "single" ? primarySelection.value : null;
    setSaving(true);
    try {
      await onSave({
        patientName: patientName.trim(),
        procedure,
        notes: notes.trim(),
        implantLabel: structuredLabel || preOpSizes.__free__ || caseData?.implantLabel || "",
        preOpSizeNum,
        preOpComponents: buildPreOpComponents(preOpSizes),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && caseData && (
        <motion.div
          className="fixed inset-0 z-[300] flex items-end justify-center bg-slate-950/50 p-0 pb-0 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            data-glass-tone="light"
            className="glass-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] border border-white/60 bg-[#f8f7ff] shadow-[0_-8px_40px_rgba(0,0,0,0.22)] sm:max-w-[480px] sm:rounded-[24px] sm:shadow-[0_24px_60px_rgba(0,0,0,0.32)]"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
          >
            {/* Drag pill — mobile only */}
            <div className="flex justify-center pt-3 pb-1 sm:hidden">
              <div className="h-1 w-10 rounded-full bg-slate-300" />
            </div>
            {/* Header */}
            <div className="flex items-center justify-between bg-amber-600 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/15">
                  <Pencil className="h-3.5 w-3.5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-black text-white">Edit Data Kasus</p>
                  <p className="text-[9px] text-amber-100 opacity-80 truncate max-w-[240px]">{caseData.patientName || "—"}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {onMinimize && (
                  <button
                    type="button"
                    onClick={onMinimize}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-amber-100 transition hover:bg-white/20"
                    title="Minimize"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-amber-100 transition hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="relative space-y-3 p-4 pb-[calc(env(safe-area-inset-bottom)+16px)] sm:space-y-3.5 sm:p-5 sm:pb-5">
              {/* Saving skeleton overlay */}
              {saving && (
                <div className="absolute inset-0 z-10 flex flex-col gap-3 rounded-b-[24px] bg-[#f8f7ff]/90 px-4 py-5 backdrop-blur-[2px]">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-500 shrink-0" />
                    <span className="text-xs font-black text-slate-600">Menyimpan perubahan...</span>
                  </div>
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-11 animate-pulse rounded-xl bg-amber-50" style={{ animationDelay: `${i * 80}ms` }} />
                  ))}
                </div>
              )}
              {/* Row: Nama + Prosedur */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Nama Pasien</span>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Nama pasien"
                    autoFocus
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base text-slate-800 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 sm:text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Prosedur</span>
                  <select
                    value={procedure}
                    onChange={(e) => { setProcedure(e.target.value); setPreOpSizes({}); }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base text-slate-800 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 sm:text-xs"
                  >
                    <option>Total Knee Arthroplasty (TKA)</option>
                    <option>Total Hip Arthroplasty (THA)</option>
                    <option>Unicompartmental Knee Arthroplasty (UKA)</option>
                    <option>Revision Knee Arthroplasty</option>
                    <option>Hemiarthroplasty Hip</option>
                    <option>Osteotomy</option>
                    <option>Lainnya</option>
                  </select>
                </label>
              </div>

              {/* Rencana ukuran komponen per-prosedur */}
              {compConfig ? (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-white/70 p-3">
                  <span className="text-[9px] font-black uppercase tracking-widest text-amber-600">
                    Rencana Ukuran — {compConfig.primary.label}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {allCompFields.map((comp) => (
                      <label key={comp.key} className="flex flex-col gap-0.5">
                        <span className="text-[8px] text-slate-500">
                          {comp.label}
                          {comp.unit !== "size" && <span className="text-slate-400"> ({comp.unit})</span>}
                          {comp.optional && <span className="ml-0.5 italic text-slate-400"> *</span>}
                        </span>
                        <input
                          type={comp.unit === "size" ? "text" : "number"}
                          step={comp.unit === "size" ? undefined : "0.5"}
                          min={comp.unit === "size" ? undefined : "0"}
                          value={preOpSizes[comp.key] ?? ""}
                          onChange={(e) => setSize(comp.key, e.target.value)}
                          placeholder={comp.hint}
                          className="w-full rounded-lg border border-amber-100 bg-white px-2 py-2 text-base text-slate-800 outline-none transition focus:border-amber-400 focus:ring-1 focus:ring-amber-100 sm:text-xs"
                        />
                        {comp.unit === "size" && <small className="text-[7px] leading-tight text-slate-500">{describeSizeSelection(preOpSizes[comp.key]) || "Ukuran tunggal atau rentang, contoh 2-3"}</small>}
                        {comp.note && <small className="text-[7px] leading-tight text-slate-500">{comp.note}</small>}
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <label className="flex flex-col gap-1">
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Komponen Rencana Pre-Op</span>
                  <input
                    type="text"
                    value={preOpSizes.__free__ ?? caseData?.implantLabel ?? ""}
                    onChange={(e) => setSize("__free__", e.target.value)}
                    placeholder='mis. "Komponen A · Komponen B"'
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base text-slate-800 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 sm:text-xs"
                  />
                </label>
              )}

              {/* Catatan */}
              <label className="flex flex-col gap-1">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Catatan</span>
                <RichTextEditor
                  value={notes}
                  onChange={setNotes}
                  placeholder="Catatan singkat (opsional)"
                  minHeightClass="min-h-[64px]"
                />
              </label>

              {/* Buttons */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!patientName.trim() || saving}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-amber-600 py-2.5 text-xs font-black text-white shadow-[0_3px_10px_rgba(217,119,6,0.3)] transition disabled:opacity-40 hover:bg-amber-500"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-500 transition hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Case Detail Modal ─────────────────────────────────────────────────────────

function hasPostOpData(caseData) {
  return Boolean(caseData && (
    caseData.operationDate || caseData.actualImplantLabel ||
    caseData.actualSizeNum != null || caseData.postOpHka != null ||
    caseData.postOpNotes || caseData.postOpPhotos?.some(Boolean)
  ));
}

function CaseDetailModal({ caseData, startTab, projectAvailable, onOpenProject, onLinkProject, onClose, onMinimize, onEdit, onPostOp, onRestorePostOp, onLoadAsLayer, onOpenInTemplating, onPreOpReport, onFullReport, onCompare, onLightbox, onDelete, onPrePhotosChange }) {
  const [activeTab, setActiveTab] = useState(startTab);
  const detailScrollRef = useRef(null);

  useEffect(() => {
    if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
  }, [activeTab, caseData?.id]);
  const [activeImage, setActiveImage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState("");
  const [projectError, setProjectError] = useState("");
  const [prePhotoBusy, setPrePhotoBusy] = useState(false);
  // Save feedback shown INSIDE this modal — the global cloudError/syncOk
  // toasts render in the background list view, hidden behind this
  // full-screen overlay (z-[9990]), so adding/removing a photo looked like
  // it did nothing even when the save (or its failure) actually happened.
  const [prePhotoStatus, setPrePhotoStatus] = useState(null); // { type: "saved" | "error", message? }
  const prePhotoInputRef = useRef(null);
  // Compare tab: indices into `availableImages` ([preOp, ...postOp]) for
  // each side of the 2-up view — was hardcoded to preOp vs postOp[0] with
  // no way to pick among several uploaded photos.
  const [selectedCompareA, setCompareSlotA] = useState(null);
  const [selectedCompareB, setCompareSlotB] = useState(null);
  const [compareFullscreen, setCompareFullscreen] = useState(false);
  // Independent zoom/pan per pane — zooming into one X-ray to check detail
  // shouldn't also zoom the other one; each side keeps its own view.
  const [compareZooms, setCompareZooms] = useState([
    { scale: 1, x: 0, y: 0 },
    { scale: 1, x: 0, y: 0 },
  ]);
  const comparePinchRefs = useRef([null, null]);
  const compareDragRefs = useRef([null, null]);

  useEffect(() => {
    setActiveTab(startTab);
    setActiveImage(0);
    setCompareSlotA(null);
    setCompareSlotB(null);
    setCompareFullscreen(false);
    setPrePhotoStatus(null);
    setProjectError("");
  }, [caseData?.id, startTab]);

  // Reset both panes' zoom whenever the fullscreen compare opens or either
  // slot changes — a stale zoom/pan from the previous pair would be
  // disorienting.
  useEffect(() => {
    setCompareZooms([
      { scale: 1, x: 0, y: 0 },
      { scale: 1, x: 0, y: 0 },
    ]);
  }, [compareFullscreen, selectedCompareA, selectedCompareB]);

  if (!caseData) return null;

  const preOpSrc = snapshotSrc(caseData.snapshot || caseData.snapshotUrl || null);
  const prePhotoSources = (caseData.prePhotos || []).map(snapshotSrc).filter(Boolean);
  const postOpSources = (caseData.postOpPhotos || []).map(snapshotSrc).filter(Boolean);
  const hasPostOp = hasPostOpData(caseData);
  const sizeMatch = getCaseSizeMatch(caseData);
  const components = (caseData.implantLabel || "")
    .split(" · ")
    .map((item) => item.trim())
    .filter(Boolean);
  const anatomySide = caseData.operativeSide || caseData.cupAssessment?.side || caseData.hkaSummary?.[0]?.side || "-";
  const patientId = caseData.patientRecordId || "—";
  // Labeled alongside src (not just index position) so labels stay correct
  // even when preOpSrc is missing and filter(Boolean) below drops it.
  const imageOptions = [
    { label: "Pre-Op", src: preOpSrc },
    ...prePhotoSources.map((src, index) => ({ label: `Pre-Op Foto ${index + 1}`, src })),
    ...postOpSources.map((src, index) => ({ label: `Post-Op ${index + 1}`, src })),
  ].filter((item) => Boolean(item.src));
  const availableImages = imageOptions.map((item) => item.src);
  const preGroupCount = (preOpSrc ? 1 : 0) + prePhotoSources.length;
  const shownImage = availableImages[Math.min(activeImage, Math.max(availableImages.length - 1, 0))] || null;
  const compareSlotA = selectedCompareA ?? 0;
  const compareSlotB = selectedCompareB ??
    (preGroupCount > 0 && postOpSources.length > 0 ? preGroupCount : 1);
  const isPostTab = activeTab === "postop";
  const firstImageInTab = isPostTab ? preGroupCount : 0;
  const lastImageInTab = isPostTab ? availableImages.length : preGroupCount;
  const activeImageInTab = activeImage >= firstImageInTab && activeImage < lastImageInTab
    ? activeImage : firstImageInTab;
  const displayImage = activeTab === "preop" || isPostTab
    ? (firstImageInTab < lastImageInTab ? availableImages[activeImageInTab] : null)
    : shownImage;
  const operationDay = String(caseData.operationDate || "").slice(0, 10);
  const operationDateLabel = /^\d{4}-\d{2}-\d{2}$/.test(operationDay)
    ? new Date(`${operationDay}T00:00:00Z`).toLocaleDateString("id-ID", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    })
    : null;
  const actualComponents = String(caseData.actualImplantLabel || "").split(" · ").filter(Boolean);
  const postOpNotes = richTextToPlainText(caseData.postOpNotes);

  const readPrePhotoAsDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  });

  // Kompres ke maks 1024px dan JPEG 78% — sama seperti pattern di PostOpDataModal
  const compressPrePhoto = (dataUrl) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 1024;
      let w = img.naturalWidth, h = img.naturalHeight;
      if (w > MAX || h > MAX) {
        if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
        else { w = Math.round(w * MAX / h); h = MAX; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

  async function handleAddPrePhotos(files) {
    const valid = Array.from(files || []).filter((f) => f.type.startsWith("image/"));
    if (!valid.length) return;
    setPrePhotoBusy(true);
    setPrePhotoStatus(null);
    try {
      const compressed = await Promise.all(
        valid.map(async (f) => compressPrePhoto(await readPrePhotoAsDataUrl(f)))
      );
      const next = [...(caseData.prePhotos || []), ...compressed].slice(0, 10);
      const result = await onPrePhotosChange?.(caseData.id, next);
      reportPrePhotoResult(result);
    } catch {
      setPrePhotoStatus({ type: "error", message: "Gagal menambahkan foto Pre-Op." });
    } finally {
      setPrePhotoBusy(false);
    }
  }

  async function handleRemovePrePhoto(idx) {
    if (prePhotoBusy) return;
    const next = (caseData.prePhotos || []).filter((_, i) => i !== idx);
    setPrePhotoBusy(true);
    setPrePhotoStatus(null);
    try {
      reportPrePhotoResult(await onPrePhotosChange?.(caseData.id, next));
    } catch {
      setPrePhotoStatus({ type: "error", message: "Gagal menyimpan perubahan foto." });
    } finally {
      setPrePhotoBusy(false);
    }
  }

  function reportPrePhotoResult(result) {
    if (result?.ok === false) {
      setPrePhotoStatus({ type: "error", message: result.error || "Gagal menyimpan foto." });
      return;
    }
    setPrePhotoStatus({ type: "saved" });
    setTimeout(() => setPrePhotoStatus((prev) => (prev?.type === "saved" ? null : prev)), 2500);
  }

  async function openActiveImage() {
    if (!displayImage || !onOpenInTemplating || opening) return;
    setOpening(true);
    setActionError("");
    try {
      await onOpenInTemplating(displayImage, `${caseData.patientName || "Kasus"} - ${activeTab === "postop" ? "Post-Op" : "Pre-Op"}`, caseData);
      onClose();
    } catch (error) {
      setActionError(error.message || "Gambar gagal dibuka.");
    } finally { setOpening(false); }
  }

  async function exportXray() {
    if (!displayImage || exporting) return;
    setActionError("");
    setExporting(true);
    let objectUrl;
    try {
      let mimeType = displayImage.match(/^data:([^;,]+)/)?.[1];
      if (!mimeType) {
        const response = await fetch(displayImage);
        if (!response.ok) throw new Error("Gambar gagal diunduh. Coba buka kembali fotonya.");
        const blob = await response.blob();
        mimeType = blob.type;
        if (mimeType.startsWith("image/") && blob.size) objectUrl = URL.createObjectURL(blob);
      }
      const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
      const extension = extensions[mimeType];
      const href = objectUrl || (displayImage.startsWith("data:") ? displayImage : null);
      if (!href || !extension) throw new Error("Format gambar tidak dapat diunduh.");
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `${(caseData.patientName || "xray").replace(/[^a-zA-Z0-9]/g, "-")}-xray.${extension}`;
      anchor.click();
    } catch (error) {
      setActionError(error.message || "Gambar gagal diunduh.");
    } finally {
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setExporting(false);
    }
  }

  const caseHistory = [
    { label: "Kasus dibuat", date: caseData.savedAt },
    { label: "Data Pre-Op diperbarui", date: caseData.preOpUpdatedAt },
    { label: "Data Post-Op diperbarui", date: hasPostOp ? caseData.postOpUpdatedAt : null },
    { label: "Foto Pre-Op diperbarui", date: caseData.prePhotosUpdatedAt },
    { label: "Foto Post-Op diperbarui", date: caseData.postOpPhotosUpdatedAt },
  ].filter(({ date }) => date && Number.isFinite(Date.parse(date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  async function runProjectAction(action) {
    setProjectError("");
    setOpening(true);
    try {
      await action();
    } catch (error) {
      setProjectError(error.message || "Proyek kasus belum dapat dibuka.");
    } finally {
      setOpening(false);
    }
  }

  const tabItems = [
    { id: "overview", label: "Ringkasan" },
    { id: "preop", label: "Pre-Op" },
    ...(caseData.planningSummary ? [{ id: "plan", label: "Rencana" }] : []),
    { id: "postop", label: "Post-Op" },
    { id: "compare", label: "Perbandingan" },
    { id: "report", label: "Laporan" },
    { id: "history", label: "Riwayat" },
  ];

  const InfoRow = ({ label, value }) => (
    <div className="min-w-0">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-100">{value ?? "—"}</dd>
    </div>
  );

  const ActionButton = ({ icon: Icon, title, subtitle, accent = "default", onClick, disabled }) => {
    const accents = {
      primary: "border-violet-500 bg-violet-600 text-white hover:bg-violet-500",
      success: "border-emerald-500/70 bg-emerald-600/80 text-white hover:bg-emerald-500",
      danger: "border-red-500/50 bg-red-500/5 text-red-300 hover:bg-red-500/15",
      default: "border-slate-700 bg-[#101c2d] text-slate-200 hover:border-slate-500",
    };
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-10 w-full items-center gap-2 rounded-md border px-2.5 text-left transition disabled:opacity-40 sm:min-h-12 sm:gap-3 sm:rounded-lg sm:px-3 ${accents[accent]}`}>
        <Icon size={17} className="h-3.5 w-3.5 shrink-0 sm:h-[17px] sm:w-[17px]" />
        <span className="min-w-0 flex-1"><strong className="block truncate text-[10px] sm:text-[11px]">{title}</strong>{subtitle && <small className="block truncate text-[8px] opacity-65 sm:text-[9px]">{subtitle}</small>}</span>
        <ChevronRight size={14} className="h-3 w-3 shrink-0 opacity-70 sm:h-3.5 sm:w-3.5" />
      </button>
    );
  };

  const compareOptionA = imageOptions[compareSlotA] || imageOptions[0];
  const compareOptionB = imageOptions[compareSlotB] || imageOptions[1] || imageOptions[0];

  // Independent zoom/pan per pane (slotIndex 0 = left/A, 1 = right/B) — each
  // X-ray can be zoomed in to check detail without affecting the other.
  function zoomCompareBy(slotIndex, factor) {
    setCompareZooms((prev) => {
      const current = prev[slotIndex];
      const nextScale = Math.max(1, Math.min(6, current.scale * factor));
      const next = nextScale === 1 ? { scale: 1, x: 0, y: 0 } : { ...current, scale: nextScale };
      const copy = [...prev];
      copy[slotIndex] = next;
      return copy;
    });
  }
  function handleCompareWheel(slotIndex, event) {
    event.preventDefault();
    zoomCompareBy(slotIndex, event.deltaY < 0 ? 1.15 : 1 / 1.15);
  }
  function handleComparePointerDown(slotIndex, event) {
    if (compareZooms[slotIndex].scale <= 1) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    compareDragRefs.current[slotIndex] = {
      startX: event.clientX,
      startY: event.clientY,
      origX: compareZooms[slotIndex].x,
      origY: compareZooms[slotIndex].y,
    };
  }
  function handleComparePointerMove(slotIndex, event) {
    const drag = compareDragRefs.current[slotIndex];
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setCompareZooms((prev) => {
      const copy = [...prev];
      copy[slotIndex] = { ...copy[slotIndex], x: drag.origX + dx, y: drag.origY + dy };
      return copy;
    });
  }
  function handleComparePointerUp(slotIndex) {
    compareDragRefs.current[slotIndex] = null;
  }
  function handleCompareTouchStart(slotIndex, event) {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      comparePinchRefs.current[slotIndex] = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    }
  }
  function handleCompareTouchMove(slotIndex, event) {
    if (event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = event.touches;
    const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    if (comparePinchRefs.current[slotIndex]) zoomCompareBy(slotIndex, dist / comparePinchRefs.current[slotIndex]);
    comparePinchRefs.current[slotIndex] = dist;
  }
  function handleCompareTouchEnd(slotIndex, event) {
    if (event.touches.length < 2) comparePinchRefs.current[slotIndex] = null;
  }

  const fullscreenCompare = compareFullscreen && imageOptions.length >= 2
    ? createPortal(
        <AnimatePresence>
          <motion.div
            key="compare-fullscreen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9995] flex flex-col bg-black"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#08111f] px-3 py-2 sm:px-4 sm:py-2.5">
              <strong className="min-w-0 truncate text-[11px] font-black text-slate-200 sm:text-sm">
                Perbandingan — {caseData.patientName || "Kasus"}
              </strong>
              <button
                type="button"
                onClick={() => setCompareFullscreen(false)}
                className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 text-[10px] font-black text-slate-200 hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" /> Tutup
              </button>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-slate-800 bg-[#08111f] p-2">
              {[
                { value: compareSlotA, setValue: setCompareSlotA },
                { value: compareSlotB, setValue: setCompareSlotB },
              ].map((slot, slotIndex) => (
                <select
                  key={slotIndex}
                  value={slot.value}
                  onChange={(event) => slot.setValue(Number(event.target.value))}
                  className="w-full rounded border border-slate-700 bg-[#101c2d] px-2 py-2 text-[11px] font-black text-slate-200 sm:text-xs"
                >
                  {imageOptions.map((option, index) => (
                    <option key={`${option.label}-${index}`} value={index}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {[compareOptionA, compareOptionB].map((option, slotIndex) => {
                const zoom = compareZooms[slotIndex];
                return (
                  <div
                    key={slotIndex}
                    className="relative min-h-0 touch-none overflow-hidden bg-black"
                    style={{ cursor: zoom.scale > 1 ? "grab" : "default" }}
                    onWheel={(event) => handleCompareWheel(slotIndex, event)}
                    onPointerDown={(event) => handleComparePointerDown(slotIndex, event)}
                    onPointerMove={(event) => handleComparePointerMove(slotIndex, event)}
                    onPointerUp={() => handleComparePointerUp(slotIndex)}
                    onPointerLeave={() => handleComparePointerUp(slotIndex)}
                    onTouchStart={(event) => handleCompareTouchStart(slotIndex, event)}
                    onTouchMove={(event) => handleCompareTouchMove(slotIndex, event)}
                    onTouchEnd={(event) => handleCompareTouchEnd(slotIndex, event)}
                  >
                    <img
                      src={option.src}
                      alt={option.label}
                      draggable={false}
                      className="h-full w-full select-none object-contain"
                      style={{
                        transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`,
                        transformOrigin: "center",
                        transition: compareDragRefs.current[slotIndex] ? "none" : "transform 80ms ease-out",
                      }}
                    />
                    <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[10px] font-black ${option.label.startsWith("Pre-Op") ? "bg-slate-950/80" : "bg-emerald-600/90"}`}>
                      {option.label}
                    </span>
                    {/* Each pane's zoom is independent — these controls only
                        affect this image, not the other side. */}
                    <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-black/70 p-1 backdrop-blur-sm">
                      <button type="button" onClick={() => zoomCompareBy(slotIndex, 1.3)} aria-label="Perbesar"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-white/10">
                        <ZoomIn className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => zoomCompareBy(slotIndex, 1 / 1.3)} aria-label="Perkecil"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-white/10">
                        <ZoomOut className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompareZooms((prev) => { const copy = [...prev]; copy[slotIndex] = { scale: 1, x: 0, y: 0 }; return copy; })}
                        aria-label="Reset zoom"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-white/10"
                      >
                        <Maximize2 className="h-4 w-4" />
                      </button>
                      <span className="px-1 text-[9px] font-black tabular-nums text-slate-300">{Math.round(zoom.scale * 100)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </AnimatePresence>,
        document.body,
      )
    : null;

  return (
    <>
      {fullscreenCompare}
      {createPortal(
    <AnimatePresence>
      <motion.div key="case-preview-v2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-[9990] flex items-end justify-center bg-[#020611]/85 backdrop-blur-md sm:items-center sm:p-4">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail kasus ${caseData.patientName || "pasien"}`}
          data-glass-tone="dark"
          initial={{ y: 40, scale: 0.98, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 30, scale: 0.98, opacity: 0 }}
          onClick={(event) => event.stopPropagation()}
          className="mb-1 flex h-[94dvh] w-[calc(100%-8px)] max-w-[1180px] flex-col overflow-hidden rounded-xl border border-violet-500/40 bg-[#07111e] text-slate-100 shadow-[0_24px_90px_rgba(0,0,0,.65)] sm:mb-0 sm:h-[92dvh] sm:w-full"
        >
          <header className="flex shrink-0 items-center gap-2 border-b border-slate-700/80 px-2.5 py-2 sm:gap-3 sm:px-5 sm:py-3">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-violet-600/25 text-violet-300 sm:h-10 sm:w-10 sm:rounded-lg"><Activity className="h-4 w-4 sm:h-5 sm:w-5" /></div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5 sm:flex-wrap sm:gap-2"><h2 className="min-w-0 truncate text-[13px] font-black sm:text-xl">{caseData.patientName || "Pasien Tanpa Nama"}</h2><span className="hidden shrink-0 rounded-full border border-slate-600 px-2 py-0.5 text-[8px] text-slate-400 min-[390px]:inline">ID: {patientId}</span></div>
              <p className="truncate text-[9px] text-slate-400 sm:text-xs">{caseData.procedure || "Prosedur belum dipilih"}</p>
            </div>
            <span className={`hidden min-h-9 items-center rounded-lg px-3 text-[10px] font-black sm:flex ${hasPostOp ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-600/25 text-emerald-300"}`}>{hasPostOp ? "Post-Op" : "Planning"}</span>
            <div className="hidden border-l border-slate-700 pl-3 text-[9px] text-slate-400 md:block"><span className="block">Terakhir diubah</span><strong className="text-slate-200">{formatDate(caseData.savedAt)}</strong></div>
            <button type="button" onClick={onMinimize} className="grid h-8 w-8 place-items-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 sm:h-9 sm:w-9 sm:rounded-lg" aria-label="Minimalkan"><Minus className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-md bg-slate-800 text-slate-300 hover:bg-red-500/20 hover:text-red-300 sm:h-9 sm:w-9 sm:rounded-lg" aria-label="Tutup"><X className="h-3.5 w-3.5 sm:h-4 sm:w-4" /></button>
          </header>

          {onRestorePostOp && (
            <div className="border-b border-slate-700 px-2 py-2 sm:px-5">
              <button type="button" onClick={onRestorePostOp} className="min-h-10 rounded-md bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25">
                Lanjutkan formulir Post-Op
              </button>
            </div>
          )}

          {(projectAvailable || onLinkProject) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 px-2 py-2 sm:px-5">
              {projectAvailable && (
                <button type="button" disabled={opening} onClick={() => runProjectAction(onOpenProject)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md bg-violet-600 px-3 text-xs font-semibold text-white disabled:opacity-60"
                  title="Lanjutkan edit layer dan pengukuran di perangkat ini">
                  <FolderOpen size={15} aria-hidden="true" /> Buka proyek kasus
                </button>
              )}
              {onLinkProject && (
                <button type="button" disabled={opening} onClick={() => runProjectAction(onLinkProject)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-600 px-3 text-xs font-semibold text-slate-200 disabled:opacity-60"
                  title="Simpan proyek yang aktif di perangkat ini">
                  <Save size={15} aria-hidden="true" /> {projectAvailable ? "Perbarui proyek kasus" : "Tautkan kanvas ke kasus"}
                </button>
              )}
              {projectError && <p role="alert" className="basis-full text-xs text-red-300">{projectError}</p>}
            </div>
          )}

          <nav className="grid shrink-0 grid-cols-6 gap-1 border-b border-slate-800 px-2 py-1.5 sm:flex sm:flex-wrap sm:px-5 sm:py-2" aria-label="Bagian detail kasus">
            {tabItems.map((item) => (
              <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} aria-current={activeTab === item.id ? "true" : undefined}
                className={`col-span-2 min-h-11 rounded-md border px-1.5 text-xs font-bold transition sm:px-4 ${activeTab === item.id ? "border-violet-400 bg-violet-600 text-white" : "border-slate-700 bg-[#0c1727] text-slate-300 hover:text-white"}`}>
                {item.label}
              </button>
            ))}
          </nav>

          <div ref={detailScrollRef} className="min-h-0 flex-1 overflow-y-auto">
            <main className="mx-auto w-full max-w-5xl space-y-3 p-3 sm:p-5">
                {activeTab === "overview" && (
                  <>
                    <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold">Data pasien dan prosedur</h3>
                        <button type="button" onClick={() => onEdit(caseData.id)} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-slate-600 px-3 text-xs font-semibold">
                          <Pencil size={14} aria-hidden="true" /> Edit data
                        </button>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <InfoRow label="ID pasien" value={patientId} />
                        <InfoRow label="Umur" value={caseData.patientAge} />
                        <InfoRow label="Jenis kelamin" value={caseData.gender} />
                        <InfoRow label="Sisi" value={anatomySide === "left" ? "Kiri" : anatomySide === "right" ? "Kanan" : anatomySide} />
                        <InfoRow label="Prosedur" value={caseData.procedure} />
                        <InfoRow label="Tanggal templating" value={formatDate(caseData.savedAt)} />
                        {caseData.plannedOperationDate && <InfoRow label="Rencana operasi" value={String(caseData.plannedOperationDate).slice(0, 10)} />}
                        <InfoRow label="Status" value={hasPostOp ? "Post-Op" : "Pre-Op"} />
                      </dl>
                    </section>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-4">
                        <h3 className="text-sm font-bold">Rencana Pre-Op</h3>
                        <p className="mt-1 break-words text-xs text-slate-300">{caseData.implantLabel || "Implan rencana belum diisi."}</p>
                        <button type="button" onClick={() => setActiveTab("preop")} className="mt-2 min-h-10 text-xs font-semibold text-violet-300">Lihat Pre-Op</button>
                      </section>
                      <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-4">
                        <h3 className="text-sm font-bold">Hasil Post-Op</h3>
                        <p className="mt-1 break-words text-xs text-slate-300">{caseData.actualImplantLabel || operationDateLabel || (hasPostOp ? "Hasil tersedia." : "Belum diisi.")}</p>
                        <button type="button" onClick={() => hasPostOp ? setActiveTab("postop") : onPostOp(caseData)} className="mt-2 min-h-10 text-xs font-semibold text-emerald-300">
                          {hasPostOp ? "Lihat Post-Op" : "Input Post-Op"}
                        </button>
                      </section>
                    </div>
                  </>
                )}
                {activeTab === "postop" && (
                  <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-3 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold">Hasil Post-Op</h3>
                      <button
                        type="button"
                        onClick={() => onPostOp(caseData)}
                        className="min-h-10 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                      >
                        {hasPostOp ? "Edit Post-Op" : "Input Post-Op"}
                      </button>
                    </div>
                    {hasPostOp && (
                      <button type="button" onClick={() => setActiveTab("compare")} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-md border border-violet-400/40 px-3 text-xs font-semibold text-violet-200">
                        <ArrowLeftRight size={14} aria-hidden="true" /> Bandingkan Pre-Op dan Post-Op
                      </button>
                    )}
                    {hasPostOp ? (
                      <>
                        <dl className="mt-2 grid grid-cols-2 gap-3 text-xs">
                          <div><dt className="text-slate-400">Tanggal operasi</dt><dd className="mt-1 font-semibold">{operationDateLabel || "Belum diisi"}</dd></div>
                          <div><dt className="text-slate-400">HKA Post-Op</dt><dd className="mt-1 font-semibold">{caseData.postOpHka != null ? `${caseData.postOpHka}°` : "Belum diisi"}</dd></div>
                          <div className="col-span-2">
                            <dt className="text-slate-400">Implan aktual</dt>
                            <dd className="mt-1 flex flex-wrap gap-1.5">
                              {actualComponents.length ? actualComponents.map((label, index) => (
                                <span key={index} className="rounded-md bg-slate-800 px-2 py-1.5 font-semibold">{label}</span>
                              )) : caseData.actualSizeNum ?? "Belum diisi"}
                            </dd>
                          </div>
                        </dl>
                        {postOpNotes && <p className="mt-3 whitespace-pre-wrap break-words border-t border-slate-700 pt-3 text-xs text-slate-300">{postOpNotes}</p>}
                      </>
                    ) : <p className="mt-2 text-xs text-slate-400">Belum ada hasil Post-Op.</p>}
                  </section>
                )}
                {activeTab === "compare" && (
                  <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-3 sm:p-4">
                    <h3 className="text-sm font-bold">Rencana Pre-Op dan hasil Post-Op</h3>
                    {sizeMatch ? (
                      <>
                        <p className="mt-1 text-xs text-slate-300">{sizeMatch.matchedCount} dari {sizeMatch.total} komponen sesuai</p>
                        <table className="mt-3 w-full table-fixed border-collapse text-left text-xs">
                          <thead className="text-slate-400">
                            <tr><th scope="col" className="w-[34%] pb-2">Komponen</th><th scope="col">Pre-Op</th><th scope="col">Post-Op</th><th scope="col">Status</th></tr>
                          </thead>
                          <tbody>
                            {sizeMatch.comparisons.map((item) => (
                              <tr key={item.key} className="border-t border-slate-700 align-top">
                                <th scope="row" className="break-words py-2 pr-2 font-medium">{item.label}</th>
                                <td className="break-words py-2 pr-2 text-blue-300">{item.planned}</td>
                                <td className="break-words py-2 pr-2">{item.actual}</td>
                                <td className={`py-2 ${item.matched ? "text-emerald-300" : "text-amber-300"}`}>{item.matched ? "Sesuai" : "Berbeda"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </>
                    ) : hasPostOp ? (
                      <dl className="mt-3 grid grid-cols-2 gap-3">
                        <InfoRow label="Rencana Pre-Op" value={caseData.implantLabel || caseData.preOpSizeNum || "Belum diisi"} />
                        <InfoRow label="Hasil Post-Op" value={caseData.actualImplantLabel || caseData.actualSizeNum || "Belum diisi"} />
                        {operationDateLabel && <InfoRow label="Tanggal operasi" value={operationDateLabel} />}
                        {caseData.postOpHka != null && <InfoRow label="HKA Post-Op" value={`${caseData.postOpHka}°`} />}
                      </dl>
                    ) : <p className="mt-2 text-xs text-slate-400">Isi hasil Post-Op untuk membandingkan ukuran implan.</p>}
                  </section>
                )}
                {activeTab !== "overview" && (
                <section className="overflow-hidden rounded-lg border border-slate-700 bg-black">
                  {activeTab === "compare" && imageOptions.length >= 2 ? (
                    <div>
                      <div className="flex items-center gap-1.5 border-b border-slate-800 bg-[#08111f] p-1.5 sm:gap-2 sm:p-2">
                        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 sm:gap-2">
                          {[
                            { value: compareSlotA, setValue: setCompareSlotA },
                            { value: compareSlotB, setValue: setCompareSlotB },
                          ].map((slot, slotIndex) => (
                            <select
                              key={slotIndex}
                              value={slot.value}
                              aria-label={`Foto perbandingan ${slotIndex + 1}`}
                              onChange={(event) => slot.setValue(Number(event.target.value))}
                              className="min-h-10 w-full min-w-0 rounded border border-slate-700 bg-[#101c2d] px-2 py-1.5 text-xs font-semibold text-slate-200"
                            >
                              {imageOptions.map((option, index) => (
                                <option key={`${option.label}-${index}`} value={index}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setCompareFullscreen(true)}
                          className="flex min-h-8 shrink-0 items-center gap-1 rounded border border-violet-600/40 bg-violet-600/15 px-2.5 text-[9px] font-black text-violet-300 hover:bg-violet-600/25 sm:min-h-9 sm:px-3"
                          aria-label="Bandingkan dalam layar penuh"
                          title="Perbesar ke layar penuh"
                        >
                          <Maximize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          <span className="hidden sm:inline">Layar Penuh</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-slate-700">
                        {[compareSlotA, compareSlotB].map((slotValue, slotIndex) => {
                          const option = imageOptions[slotValue] || imageOptions[slotIndex] || imageOptions[0];
                          return (
                            <button
                              key={slotIndex}
                              type="button"
                              onClick={() => onLightbox(option.src, caseData.patientName, option.label === "Pre-Op" ? caseData.id : null)}
                              className="relative h-44 min-w-0 overflow-hidden sm:h-[400px]"
                            >
                              <img src={option.src} alt={option.label} className="h-full w-full object-contain" />
                              <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[9px] font-black ${option.label.startsWith("Pre-Op") ? "bg-slate-950/80" : "bg-emerald-600/90"}`}>
                                {option.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : activeTab === "compare" ? (
                    <div className="grid min-h-[240px] place-items-center p-5 text-center sm:min-h-[320px] sm:p-8">
                      <div>
                        <ImageIcon className="mx-auto mb-2 h-5 w-5 text-slate-500" />
                        <strong className="block text-xs sm:text-sm">Belum cukup foto untuk dibandingkan</strong>
                        <p className="mt-1.5 text-[9px] text-slate-400 sm:mt-2 sm:text-[11px]">Butuh minimal 2 foto (Pre-Op dan/atau Post-Op).</p>
                      </div>
                    </div>
                  ) : activeTab === "plan" ? (
                    <div className="space-y-3 bg-[#0b1727] p-4 sm:p-5">
                      <PlanningSummary summary={caseData.planningSummary} />
                      {preOpSrc && <button type="button" onClick={() => onLightbox(preOpSrc, caseData.patientName, caseData.id)} className="block w-full rounded-lg border border-slate-700 bg-[#08111f]">
                        <img src={preOpSrc} alt="Snapshot kanvas rencana" className="mx-auto max-h-72 object-contain" />
                      </button>}
                    </div>
                  ) : activeTab === "history" ? (
                    <div className="bg-[#0b1727] p-4 sm:p-5">
                      <h3 className="text-base font-bold">Riwayat kasus</h3>
                      <p className="mt-1 text-xs text-slate-400">Waktu pembaruan terakhir untuk setiap bagian yang tercatat.</p>
                      <ol className="mt-4 space-y-2">
                        {caseHistory.map(({ label, date }) => (
                          <li key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-700 px-3 py-2.5 text-xs">
                            <span className="font-semibold">{label}</span>
                            <time dateTime={date} className="text-slate-300">{formatDate(date)}</time>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : activeTab === "report" ? (
                    <div className="space-y-3 bg-[#0b1727] p-4 sm:p-5">
                      <h3 className="text-base font-bold">Laporan kasus</h3>
                      <ActionButton icon={FileText} title="Laporan Pre-Op (PDF)" subtitle="Rencana dan pengukuran sebelum operasi" onClick={() => { onPreOpReport(caseData); onClose(); }} />
                      <ActionButton icon={Download} title="Laporan Lengkap PDF" subtitle="Pre-Op, Post-Op, dan perbandingan" onClick={() => { onFullReport(caseData); onClose(); }} />
                    </div>
                  ) : (
                    <div className="relative grid min-h-[240px] place-items-center sm:min-h-[440px]">
                      {displayImage ? <button type="button" onClick={() => onLightbox(displayImage, caseData.patientName, activeTab === "preop" && preOpSrc && activeImageInTab === 0 ? caseData.id : null)} className="absolute inset-0"><img src={displayImage} alt="Preview X-ray" className="h-full w-full object-contain" /></button> : <div className="text-center text-slate-600"><ImageIcon className="mx-auto mb-2" /><p className="text-xs">Belum ada gambar {activeTab === "postop" ? "Post-Op" : ""}</p></div>}
                      <span className="absolute left-2 top-2 rounded-full border border-slate-600 bg-slate-950/80 px-2 py-0.5 text-[8px] font-black sm:left-3 sm:top-3 sm:px-3 sm:py-1 sm:text-[9px]">{activeTab === "postop" ? "Post-Op" : "Pre-Op"}</span>
                      {displayImage && <button type="button" onClick={() => onLightbox(displayImage, caseData.patientName, activeTab === "preop" && preOpSrc && activeImageInTab === 0 ? caseData.id : null)} className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-md bg-slate-950/80 text-white sm:bottom-3 sm:right-3 sm:h-10 sm:w-10 sm:rounded-lg" aria-label="Perbesar gambar"><Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /></button>}
                    </div>
                  )}
                  {firstImageInTab < lastImageInTab && (activeTab === "preop" || isPostTab) && <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800 bg-[#08111f] p-1.5 sm:gap-2 sm:p-2">{imageOptions.slice(firstImageInTab, lastImageInTab).map((option, offset) => {
                    const index = firstImageInTab + offset;
                    return <button key={option.label} type="button" aria-pressed={activeImageInTab === index} onClick={() => setActiveImage(index)} className={`relative h-11 w-12 shrink-0 overflow-hidden rounded border-2 sm:h-14 sm:w-16 ${activeImageInTab === index ? "border-violet-500" : "border-slate-700"}`}><img src={option.src} alt={option.label} className="h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[6px] font-black sm:text-[7px]">{option.label.replace("Post-Op ", "POST ").replace("Pre-Op Foto ", "PRE ").replace("Pre-Op", "PRE")}</span></button>;
                  })}</div>}
                </section>
                )}

                {activeTab === "preop" && (
                  <>
                    <section className="rounded-lg border border-slate-700 bg-[#0b1727] p-4">
                      <h3 className="text-sm font-bold">Data templating</h3>
                      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <InfoRow label="Gambar sumber" value={caseData.imageName || "—"} />
                        <InfoRow label="Pengukuran" value={caseData.measurementCount ?? 0} />
                        <InfoRow label="Template" value={caseData.templateCount ?? 0} />
                      </dl>
                      {Array.isArray(caseData.hkaSummary) && caseData.hkaSummary.length > 0 && (
                        <ul aria-label="Ringkasan HKA Pre-Op" className="mt-3 space-y-1 border-t border-slate-700 pt-3 text-xs">
                          {caseData.hkaSummary.map((item, index) => (
                            <li key={index}>
                              <span className="text-slate-400">{item?.side === "left" ? "Kiri · " : item?.side === "right" ? "Kanan · " : ""}</span>
                              {item?.label || (Number.isFinite(item?.absoluteDeviation) ? `${item.absoluteDeviation}°` : "Belum lengkap")}
                            </li>
                          ))}
                        </ul>
                      )}
                      {caseData.cupAssessment && (
                        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-700 pt-3">
                          <InfoRow label="Inklinasi cup" value={caseData.cupAssessment.inclination != null ? `${caseData.cupAssessment.inclination}°` : null} />
                          <InfoRow label="Anteversi cup" value={caseData.cupAssessment.anteversion != null ? `${caseData.cupAssessment.anteversion}°` : null} />
                        </dl>
                      )}
                    </section>
                    <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2 sm:rounded-lg sm:p-3">
                      <div className="mb-2 flex items-center justify-between sm:mb-3"><h3 className="text-[10px] font-black sm:text-xs">Hasil Templating (Pre-Op)</h3><button type="button" onClick={() => onEdit(caseData.id)} className="flex min-h-8 items-center gap-1 rounded-md border border-slate-600 px-2.5 text-[8px] font-black text-slate-300 sm:min-h-9 sm:px-3 sm:text-[9px]"><Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> Edit</button></div>
                      <div className="grid grid-cols-2 gap-1.5 sm:gap-2 xl:grid-cols-4">{(components.length ? components : ["Belum ada implant"]).map((component, index) => <div key={`${component}-${index}`} className="min-w-0 rounded-md border border-slate-700 bg-[#101c2d] p-2 sm:p-3"><small className="text-[7px] uppercase text-slate-500 sm:text-[8px]">Komponen {index + 1}</small><strong className="mt-0.5 block break-words text-[10px] text-slate-100 sm:mt-1 sm:text-xs">{component}</strong></div>)}{caseData.preOpSizeNum != null && <div className="rounded-md border border-violet-500/30 bg-violet-500/10 p-2 sm:p-3"><small className="text-[7px] uppercase text-violet-300 sm:text-[8px]">Ukuran Primer</small><strong className="mt-0.5 block text-sm text-violet-300 sm:mt-1 sm:text-lg">{caseData.preOpSizeNum}</strong></div>}</div>
                    </section>

                    <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2 sm:rounded-lg sm:p-3">
                      <div className="mb-2 flex items-center justify-between sm:mb-3">
                        <h3 className="flex items-center gap-1.5 text-[10px] font-black sm:text-xs">
                          Foto Pre-Op Tambahan
                          <span className="font-normal normal-case text-slate-500">({(caseData.prePhotos || []).length}/10)</span>
                        </h3>
                        <button type="button" onClick={() => prePhotoInputRef.current?.click()} disabled={prePhotoBusy || (caseData.prePhotos || []).length >= 10}
                          className="flex min-h-8 items-center gap-1 rounded-md border border-violet-600/40 bg-violet-600/10 px-2.5 text-[8px] font-black text-violet-300 disabled:opacity-50 sm:min-h-9 sm:px-3 sm:text-[9px]">
                          {prePhotoBusy ? <Loader2 className="h-2.5 w-2.5 animate-spin sm:h-3 sm:w-3" /> : <ImagePlus className="h-2.5 w-2.5 sm:h-3 sm:w-3" />}
                          {prePhotoBusy ? "Menyimpan..." : "Tambah Foto"}
                        </button>
                        <input ref={prePhotoInputRef} type="file" accept="image/*" multiple className="hidden"
                          onChange={(e) => { handleAddPrePhotos(e.target.files); e.target.value = ""; }} />
                      </div>
                      {prePhotoStatus?.type === "saved" && (
                        <p className="mb-2 flex items-center gap-1.5 rounded-md border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-1.5 text-[9px] font-black text-emerald-300">
                          <CheckCircle2 className="h-3 w-3 shrink-0" /> Foto tersimpan.
                        </p>
                      )}
                      {prePhotoStatus?.type === "error" && (
                        <p role="alert" className="mb-2 flex items-center gap-1.5 rounded-md border border-red-600/30 bg-red-600/10 px-2.5 py-1.5 text-[9px] font-black text-red-300">
                          <AlertCircle className="h-3 w-3 shrink-0" /> {prePhotoStatus.message}
                        </p>
                      )}
                      {(caseData.prePhotos || []).length > 0 ? (
                        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                          {(caseData.prePhotos || []).map((photo, idx) => {
                            const src = snapshotSrc(photo);
                            return (
                              <div key={idx} className="group relative aspect-square overflow-hidden rounded-md border border-slate-700 bg-[#101c2d]">
                                <img src={src} alt={`Pre-Op Foto ${idx + 1}`} className="h-full w-full object-cover" />
                                <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/40 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                                  <button type="button" onClick={() => onLightbox(src, caseData.patientName, null)}
                                    aria-label={`Perbesar foto tambahan Pre-Op ${idx + 1}`}
                                    className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-slate-700">
                                    <ZoomIn className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                  </button>
                                  <button type="button" onClick={() => handleRemovePrePhoto(idx)}
                                    aria-label={`Hapus foto tambahan Pre-Op ${idx + 1}`}
                                    disabled={prePhotoBusy}
                                    className="grid h-8 w-8 place-items-center rounded-full bg-red-500/90 text-white disabled:opacity-50">
                                    <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {(caseData.prePhotos || []).length < 10 && (
                            <button type="button" onClick={() => prePhotoInputRef.current?.click()} disabled={prePhotoBusy}
                              className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed border-slate-700 bg-[#101c2d] text-slate-500 hover:bg-[#0f1a2a] disabled:opacity-50">
                              {prePhotoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                              <span className="text-[7px] font-bold">Tambah</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <button type="button" onClick={() => prePhotoInputRef.current?.click()} disabled={prePhotoBusy}
                          className="flex w-full flex-col items-center gap-1.5 rounded-md border-2 border-dashed border-slate-700 bg-[#101c2d] py-4 text-slate-500 hover:bg-[#0f1a2a] disabled:opacity-50">
                          {prePhotoBusy ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
                          <span className="text-[9px] font-bold">Tambahkan foto Pre-Op</span>
                        </button>
                      )}
                    </section>

                    <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2 sm:rounded-lg sm:p-3"><h3 className="mb-1.5 text-[10px] font-black sm:mb-2 sm:text-xs">Catatan</h3><p className="min-h-10 rounded-md border border-slate-700 bg-[#101c2d] p-2 text-[9px] leading-relaxed text-slate-400 sm:min-h-14 sm:p-3 sm:text-[10px]">{richTextToPlainText(caseData.notes) || "Belum ada catatan untuk kasus ini."}</p></section>
                  </>
                )}
                <details key={caseData.id} className="rounded-lg border border-slate-700 bg-[#0b1727] px-4">
                  <summary className="cursor-pointer py-3 text-sm font-semibold">Tindakan lainnya</summary>
                  <div className="grid gap-2 pb-3 sm:grid-cols-2">
                  {actionError && <p role="alert" className="text-xs text-red-300">{actionError}</p>}
                  {onOpenInTemplating && <ActionButton icon={ImageIcon} title={opening ? "Memuat gambar..." : "Buka di Templating"} subtitle="Gunakan foto aktif" accent="primary" disabled={!displayImage || opening} onClick={openActiveImage} />}
                  {onLoadAsLayer && displayImage && <ActionButton icon={Layers} title="Layer Perbandingan" subtitle="Tambahkan foto aktif sebagai overlay" onClick={() => { onLoadAsLayer(displayImage, `${caseData.patientName || "Kasus"} - Perbandingan`); onClose(); }} />}
                  <ActionButton icon={Download} title="Unduh X-ray" subtitle="Simpan gambar yang sedang ditampilkan" onClick={exportXray} disabled={!displayImage || exporting} />
                  {onCompare && <ActionButton icon={ArrowLeftRight} title="Bandingkan Kasus" subtitle="Buka mode perbandingan" onClick={() => { onCompare(caseData); onClose(); }} />}
                  {onDelete && <ActionButton icon={Trash2} title="Hapus Kasus" subtitle="Buka konfirmasi penghapusan" accent="danger" onClick={() => onDelete(caseData)} />}
                  </div>
                </details>
            </main>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
      )}
    </>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PatientCaseManager(props) {
  return <CaseAccessGate isOpen={props.isOpen} onClose={props.onClose}><PatientCaseManagerContent {...props} /></CaseAccessGate>;
}

function PatientCaseManagerContent({ isOpen, onClose, openNewCase, currentSession, onLoadAsLayer, onOpenInTemplating, onOpenProject, onNavigate }) {
  const [cases, setCases] = useState([]);
  const lastLocalEditRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncOk, setSyncOk] = useState(false);
  const [cloudError, setCloudError] = useState("");
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all"); // "all" | "pending" | "done"
  const [filterProc, setFilterProc] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [page, setPage] = useState(1);
  const [showIncompleteAlert, setShowIncompleteAlert] = useState(true);
  const [showSaveForm, setShowSaveForm] = useState(Boolean(openNewCase));
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [linkedProjectId, setLinkedProjectId] = useState(null);
  const [caseDetailMinimized, setCaseDetailMinimized] = useState(false);
  const [editingCaseId, setEditingCaseId] = useState(null);
  const [editCaseMinimized, setEditCaseMinimized] = useState(false);
  const [postOpMinimized, setPostOpMinimized] = useState(false);
  const [postOpCase, setPostOpCase] = useState(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [preOpReportCase, setPreOpReportCase] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [lightboxName, setLightboxName] = useState(null);
  const [lightboxCaseId, setLightboxCaseId] = useState(null);
  const [compareCases, setCompareCases] = useState(null);
  const [backupDialogOpen, setBackupDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [retryCaseId, setRetryCaseId] = useState(null);
  const [fullReportCase, setFullReportCase] = useState(null);
  const [importMsg, setImportMsg] = useState(""); // "ok:N" | "err:msg" | ""
  const backupInputRef = useRef(null);
  const hasCloud = Boolean(APPS_SCRIPT_URL);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (deleteTarget) {
        if (!deleting && !loading && !syncing) setDeleteTarget(null);
        return;
      }
      onClose?.();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, deleteTarget, deleting, loading, syncing]);

  useEffect(() => {
    if (!isOpen) { setCloudError(""); setSyncOk(false); return; }
    const cached = loadCases();
    if (cached.length > 0) setCases(cached);
    if (!hasCloud) return;
    // Skip cloud fetch for 60s after a local edit to avoid overwriting unsaved changes
    if (Date.now() - lastLocalEditRef.current < 60_000) return;

    let cancelled = false;
    const editAtStart = lastLocalEditRef.current;
    setLoading(true);
    void (async () => {
      try {
        const items = (await apiListCases()) || [];
        if (cancelled || editAtStart !== lastLocalEditRef.current) return;
        let merged = mergeCloudAndLocalCases(cached, items.map(mapCloudCase));
        const result = await syncPendingCases(merged, items);
        merged = result.cases;
        if (result.synced > 0) {
          const refreshed = (await apiListCases()) || [];
          merged = mergeCloudAndLocalCases(merged, refreshed.map(mapCloudCase));
        }
        if (cancelled || editAtStart !== lastLocalEditRef.current) return;
        if (result.failures.length > 0) {
          setCloudError(`${result.failures.length} kasus lokal belum berhasil disinkronkan: ${result.failures[0].error}`);
        } else if (result.synced > 0) {
          setSyncOk(true);
          setTimeout(() => setSyncOk(false), 3000);
        }
        if (!cancelled) {
          setCases(merged);
          saveCases(merged);
        }
      } catch (error) {
        if (!cancelled) setCloudError(error.message || "Gagal memuat kasus dari cloud.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, hasCloud]);

  useEffect(() => {
    if (!selectedCaseId) return;
    let cancelled = false;
    readCaseProject(selectedCaseId).then((project) => {
      if (!cancelled) setLinkedProjectId(project ? selectedCaseId : null);
    }).catch(() => {
      if (!cancelled) setLinkedProjectId(null);
    });
    return () => { cancelled = true; };
  }, [selectedCaseId]);

  // Unique procedure labels for filter dropdown
  const procOptions = Array.from(new Set(cases.map(c => (c.procedure || "").split("(")[0].trim()).filter(Boolean)));

  // Cases that lack post-op data, grouped by days since templating
  const incompleteCases = cases.filter(c => !c.actualImplantLabel && !c.actualSizeNum);
  const pendingCloudCases = cases.filter(needsCaseSync);
  const incompleteSince7d = incompleteCases.filter(c => {
    const d = (Date.now() - new Date(c.savedAt).getTime()) / 86400000;
    return d >= 7;
  });

  const q = search.trim().toLowerCase();
  const filtered = cases
    .filter((c) => {
      const matchSearch = !q ||
        c.patientName?.toLowerCase().includes(q) ||
        c.procedure?.toLowerCase().includes(q) ||
        c.imageName?.toLowerCase().includes(q) ||
        String(c.patientRecordId || "").toLowerCase().includes(q) ||
        String(c.plannedOperationDate || "").slice(0, 10).includes(q) ||
        String(c.savedAt || "").slice(0, 10).includes(q) ||
        String(c.operationDate || "").slice(0, 10).includes(q);
      const matchStatus =
        filterStatus === "all" ? true :
        filterStatus === "pending" ? (!c.actualImplantLabel && !c.actualSizeNum) :
        filterStatus === "done" ? Boolean(c.actualImplantLabel || c.actualSizeNum) :
        true;
      const matchProc = filterProc === "all" ? true :
        (c.procedure || "").toLowerCase().includes(filterProc.toLowerCase());
      return matchSearch && matchStatus && matchProc;
    })
    .sort((a, b) => {
      if (sortOrder === "oldest") return new Date(a.savedAt) - new Date(b.savedAt);
      if (sortOrder === "name") return (a.patientName || "").localeCompare(b.patientName || "", "id");
      return new Date(b.savedAt) - new Date(a.savedAt);
    });

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedCases = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, filterStatus, filterProc, sortOrder]);

  const handleSave = useCallback(
    async (formData) => {
      setSyncing(true);
      setSyncOk(false);
      setCloudError("");
      setShowSaveForm(false);

      let snapshot = null;
      try {
        snapshot = currentSession?.snapshotFn?.() || null;
      } catch {}

      // Build structured label from component sizes (e.g. "Femoral: 4 · Tibial: 3 · Insert PE: 10 mm")
      const procType = getProcType(formData.procedure);
      const structuredLabel = buildStructuredLabel(procType, formData.preOpSizes);
      // Canvas layer label as supplementary context
      const canvasLabel = buildImplantLabel(currentSession);
      const implantLabel = structuredLabel || canvasLabel;
      // preOpSizeNum: primary component from form, or auto-extracted from canvas
      const primaryKey = procType ? PREOP_COMPONENTS[procType]?.primary?.key : null;
      const primaryVal = primaryKey ? formData.preOpSizes?.[primaryKey] : null;
      const primarySelection = parseSizeSelection(primaryVal);
      const preOpSizeNum = primarySelection?.kind === "single"
        ? primarySelection.value
        : String(primaryVal ?? "").trim() === "" ? buildPreOpSizeNum(currentSession) : null;

      const preOpComponents = buildPreOpComponents(formData.preOpSizes);
      const caseData = {
        id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        patientName: formData.patientName || "Tanpa Nama",
        patientRecordId: formData.patientRecordId,
        operativeSide: formData.operativeSide,
        plannedOperationDate: formData.plannedOperationDate,
        procedure: formData.procedure || "",
        notes: formData.notes || "",
        imageName: currentSession?.imageName || "",
        measurementCount: currentSession?.measurementCount || 0,
        templateCount: currentSession?.templateCount || 0,
        hkaSummary: (currentSession?.hkaSummary || []).slice(0, 4),
        implantLabel,
        preOpSizeNum,
        preOpComponents,
        planningSummary: currentSession?.planningSummary
          ? { ...currentSession.planningSummary, sizes: preOpComponents }
          : null,
        snapshot,
        snapshotUrl: null,
        savedAt: new Date().toISOString(),
        _cloud: false,
        source: "zakzav-templating",
        // Cup Assessment
        cupAssessment: currentSession?.cupAssessment || null,
        // Post-op fields start empty
        operationDate: "",
        actualImplantLabel: "",
        actualSizeNum: null,
        postOpHka: null,
        postOpNotes: "",
        postOpPhotos: [],
        postOpUpdatedAt: "",
        // Pre-op reference photos beyond the single auto-captured snapshot
        // (e.g. extra view angles) — added after creation via CaseDetailModal.
        prePhotos: [],
      };

      if (hasCloud) {
        try {
          const result = await apiCreateCase(buildCloudCreatePayload(caseData));
          caseData.snapshotUrl = result.snapshotUrl || null;
          caseData.snapshot = caseData.snapshotUrl || snapshot;
          caseData._cloud = true;
          setSyncOk(true);
          setTimeout(() => setSyncOk(false), 3000);
        } catch (err) {
          setCloudError(err.message || "Gagal menyimpan ke cloud, tersimpan lokal.");
        }
      }

      if (currentSession?.projectFn) {
        try {
          await saveCaseProject(caseData.id, await currentSession.projectFn());
        } catch {
          setCloudError("Kasus dibuat. Proyek belum tertaut. Gunakan Tautkan kanvas ke kasus untuk mencoba lagi.");
        }
      }

      const updated = [caseData, ...cases].slice(0, 200);
      setCases(updated);
      if (!saveCases(updated) && !caseData._cloud) {
        setCloudError("Penyimpanan browser penuh. Kasus masih aktif di memori, tetapi belum tersimpan permanen.");
      }
      setSelectedCaseId(caseData.id);
      setSyncing(false);
    },
    [cases, currentSession, hasCloud],
  );

  function openDelete(caseData) {
    setDeleteError("");
    setDeleteTarget(caseData);
  }

  async function handleDelete() {
    if (!deleteTarget || deleting || syncing || loading) return;
    setDeleting(true);
    setDeleteError("");
    const { id } = deleteTarget;
    const targetCase = cases.find((item) => item.id === id);
    try {
      if (hasCloud && targetCase?._cloud) await apiDeleteCase(id);
      lastLocalEditRef.current = Date.now();
      const updated = cases.filter((item) => item.id !== id);
      setCases(updated);
      void Promise.allSettled([removeCaseDraft(id), removeCaseProject(id)]);
      if (!saveCases(updated)) {
        setCloudError("Daftar kasus belum dapat diperbarui di penyimpanan browser.");
      }
      setSelectedCaseId((current) => current === id ? null : current);
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(error.message || "Gagal menghapus kasus dari cloud.");
    } finally {
      setDeleting(false);
    }
  }

  const handleUpdate = useCallback(
    async (id, updatedFields) => {
      const target = cases.find((item) => item.id === id);
      if (!target) return;

      updatedFields = { ...updatedFields, preOpUpdatedAt: new Date().toISOString() };
      const pendingEdit = hasCloud ? { ...target._pendingEdit, ...updatedFields } : undefined;
      const edited = { ...target, ...updatedFields, _pendingEdit: pendingEdit };
      const updated = cases.map((item) => item.id === id ? edited : item);
      lastLocalEditRef.current = Date.now();
      setCases(updated);
      const cached = saveCases(updated);
      setEditingCaseId(null);
      setSyncOk(false);
      setCloudError(cached ? "" : "Perubahan belum tersimpan di penyimpanan browser.");
      if (!hasCloud) return;

      setSyncing(true);
      try {
        const remoteCases = edited._cloud ? [] : (await apiListCases()) || [];
        const result = await syncPendingCases([edited], remoteCases);
        if (result.failures.length) throw new Error(result.failures[0].error);
        const [syncedCase] = result.cases;
        lastLocalEditRef.current = Date.now();
        setCases((current) => {
          const synced = current.map((item) => {
            if (item.id !== id || item._pendingEdit !== pendingEdit) return item;
            return {
              ...item,
              _cloud: true,
              _pendingEdit: undefined,
              snapshot: syncedCase.snapshot,
              snapshotUrl: syncedCase.snapshotUrl,
            };
          });
          saveCases(synced);
          return synced;
        });
        setCloudError("");
        setSyncOk(true);
        setTimeout(() => setSyncOk(false), 2500);
      } catch (error) {
        setCloudError(cached
          ? `Perubahan tersimpan di browser dan menunggu sinkronisasi. ${error.message}`
          : `Perubahan masih di memori. Coba sinkronkan kembali. ${error.message}`);
      } finally {
        setSyncing(false);
      }
    },
    [cases, hasCloud],
  );

  const handlePrePhotosChange = useCallback(
    async (id, nextPrePhotos) => {
      // Optimistic local update — jangan simpan dataURL ke localStorage
      // (terlalu besar, bisa corrupt), hanya Drive URLs (http/https) yang
      // di-persist. In-memory tetap punya dataURL untuk tampil sesi ini.
      const prePhotosUpdatedAt = new Date().toISOString();
      const updated = cases.map((c) => (c.id === id ? { ...c, prePhotos: nextPrePhotos, prePhotosUpdatedAt } : c));
      setCases(updated);
      saveCases(updated.map((c) => ({
        ...c,
        prePhotos: (c.prePhotos || []).filter((p) => typeof p === "string" && p.startsWith("http")),
      })));

      if (!hasCloud) return { ok: true };
      try {
        const targetCase = updated.find((item) => item.id === id);
        let remote = null;
        if (targetCase?._cloud) {
          remote = await apiUpdateCase(id, { prePhotos: nextPrePhotos });
        } else if (targetCase) {
          await apiCreateCase(buildCloudCreatePayload(targetCase));
          remote = await apiUpdateCase(id, buildCloudUpdatePayload(targetCase));
        }
        let savedPrePhotos = nextPrePhotos;
        if (remote?.prePhotosJson) {
          try { savedPrePhotos = JSON.parse(remote.prePhotosJson); } catch {}
        }
        setCases((prev) => {
          const next = prev.map((item) =>
            item.id === id ? { ...item, prePhotos: savedPrePhotos, prePhotosUpdatedAt: remote?.prePhotosUpdatedAt || prePhotosUpdatedAt, _cloud: true } : item
          );
          saveCases(next.map((c) => ({
            ...c,
            prePhotos: (c.prePhotos || []).filter((p) => typeof p === "string" && p.startsWith("http")),
          })));
          return next;
        });
        setSyncOk(true);
        setTimeout(() => setSyncOk(false), 2500);
        return { ok: true };
      } catch (err) {
        // These toasts render in the main list view, which sits BEHIND
        // CaseDetailModal (z-[9990]) — invisible while the photo gallery
        // is open. Also return the result so the modal can show its own
        // inline feedback instead of silently looking like nothing happened.
        setCloudError(`Gagal upload foto ke cloud: ${err.message}`);
        setTimeout(() => setCloudError(""), 4000);
        return { ok: false, error: err.message || "Gagal upload foto ke cloud." };
      }
    },
    [cases, hasCloud],
  );

  function handleReplaceSnapshot(id, dataUrl) {
    if (!cases.some((item) => item.id === id)) return false;
    const updated = cases.map((item) => item.id === id
      ? { ...item, snapshot: dataUrl, _localSnapshotOverride: true }
      : item);
    if (!saveCases(updated)) return false;
    lastLocalEditRef.current = Date.now();
    setCases(updated);
    return true;
  }

  function handleExportBackup() {
    const payload = { version: 2, exportedAt: new Date().toISOString(), cases };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zakzav-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function handleImportBackup(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incoming = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.cases)
        ? parsed.cases
        : null;
      if (!incoming || !incoming.every(isBackupCase)) throw new Error("Format data kasus tidak valid.");
      const existingIds = new Set(cases.map((c) => c.id));
      const seenIncomingIds = new Set();
      const newCases = incoming.filter((c) => {
        if (!c || typeof c !== "object" || !c.id || existingIds.has(c.id) || seenIncomingIds.has(c.id)) return false;
        seenIncomingIds.add(c.id);
        return true;
      });
      const merged = [...newCases.map((item) => ({ ...item, _restoredBackup: true })), ...cases];
      if (merged.length > 200) throw new Error("Daftar kasus melebihi batas 200 kasus.");
      if (!saveCases(merged)) throw new Error("Penyimpanan browser penuh. Backup belum dipulihkan.");
      lastLocalEditRef.current = Date.now();
      setCases(merged);
      setImportMsg(`ok:${newCases.length}`);
    } catch (e) {
      setImportMsg(`err:${e.message || "Gagal membaca file"}`);
    }
    setTimeout(() => setImportMsg(""), 4000);
  }

  const selectedCase = cases.find((c) => c.id === selectedCaseId);
  const editCaseData = cases.find((c) => c.id === editingCaseId) ?? null;

  function openCompareCases() {
    const firstCase = selectedCase || cases[0];
    if (!firstCase || cases.length < 2) return;
    setCompareCases([firstCase]);
  }

  useEffect(() => { setCaseDetailMinimized(false); }, [selectedCaseId]);
  useEffect(() => { setEditCaseMinimized(false); }, [editingCaseId]);
  useEffect(() => { setPostOpMinimized(false); }, [postOpCase?.id]);

  const handleRefresh = useCallback((caseId = null) => {
    if (!hasCloud || loading || syncing || deleting) return;
    const editAtStart = lastLocalEditRef.current;
    setLoading(true);
    setRetryCaseId(caseId);
    setCloudError("");
    apiListCases()
      .then(async (items) => {
        if (editAtStart !== lastLocalEditRef.current) return;
        const remoteItems = items || [];
        let merged = mergeCloudAndLocalCases(cases, remoteItems.map(mapCloudCase));
        const candidates = caseId ? merged.filter((item) => item.id === caseId) : merged;
        const result = await syncPendingCases(candidates, remoteItems);
        merged = caseId
          ? merged.map((item) => item.id === caseId ? result.cases[0] || item : item)
          : result.cases;
        if (result.synced > 0) {
          const refreshed = (await apiListCases()) || [];
          merged = mergeCloudAndLocalCases(merged, refreshed.map(mapCloudCase));
        }
        if (editAtStart !== lastLocalEditRef.current) return;
        setCases(merged);
        saveCases(merged);
        if (result.failures.length) {
          throw new Error(`${result.failures.length} kasus gagal disinkronkan: ${result.failures[0].error}`);
        }
        setSyncOk(true);
        setTimeout(() => setSyncOk(false), 2500);
      })
      .catch((error) => setCloudError(error.message || "Gagal memuat data dari cloud."))
      .finally(() => {
        setLoading(false);
        setRetryCaseId(null);
      });
  }, [cases, hasCloud, loading, syncing, deleting]);

  if (typeof document === "undefined") return null;

  const content = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Kasus Pasien"
            data-glass-tone="dark"
            className="flex h-[100dvh] w-full overflow-hidden border border-slate-700 bg-[#08111f] text-slate-100 shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:h-auto sm:max-h-[94dvh] sm:max-w-[1440px] sm:rounded-xl"
            initial={{ y: 60, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 40, scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
          >
            <aside className="hidden w-16 shrink-0 flex-col border-r border-slate-800 bg-[#07111e] lg:flex 2xl:w-[200px]">
              <div className="flex items-center justify-center gap-3 border-b border-slate-800 px-2 py-3 2xl:justify-start 2xl:px-5 2xl:py-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600 text-lg font-black">Z</span>
                <div className="hidden 2xl:block"><strong className="block text-base text-white">ZakZav</strong><small className="text-[9px] text-slate-500">Plan. Measure. Compare.</small></div>
              </div>
              <nav className="flex flex-1 flex-col gap-1 p-2 2xl:p-3" aria-label="Navigasi kasus">
                <button type="button" aria-label="Dashboard" title="Dashboard" onClick={onClose} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white 2xl:justify-start 2xl:px-3 2xl:text-xs"><Home size={17} />Dashboard</button>
                <button type="button" aria-label="Kasus Pasien" title="Kasus Pasien" className="flex min-h-11 items-center justify-center gap-3 rounded-lg bg-violet-600/25 px-0 text-[0] font-black text-violet-200 ring-1 ring-violet-500/30 2xl:justify-start 2xl:px-3 2xl:text-xs"><FolderOpen size={17} />Kasus Pasien<span className="ml-auto hidden rounded-full border border-violet-400/50 px-2 py-0.5 text-[9px] 2xl:inline">{cases.length}</span></button>
                <button type="button" aria-label="Template" title="Template" disabled={!onNavigate} onClick={() => onNavigate?.("templates")} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40 2xl:justify-start 2xl:px-3 2xl:text-xs"><LayoutTemplate size={17} />Template</button>
                <button type="button" aria-label="Pengukuran" title="Pengukuran" disabled={!onNavigate} onClick={() => onNavigate?.("measurements")} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40 2xl:justify-start 2xl:px-3 2xl:text-xs"><Activity size={17} />Pengukuran</button>
                <button type="button" aria-label="Implant Library" title="Implant Library" disabled={!onNavigate} onClick={() => onNavigate?.("implants")} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40 2xl:justify-start 2xl:px-3 2xl:text-xs"><Layers size={17} />Implant Library</button>
                <button type="button" aria-label="Bandingkan kasus" title="Bandingkan kasus" disabled={cases.length < 2} onClick={openCompareCases} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35 2xl:justify-start 2xl:px-3 2xl:text-xs"><ArrowLeftRight size={17} />Bandingkan</button>
                <button type="button" aria-label="Laporan" title="Laporan" disabled={!selectedCase && !cases[0]} onClick={() => setFullReportCase(selectedCase || cases[0])} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35 2xl:justify-start 2xl:px-3 2xl:text-xs"><FileText size={17} />Laporan</button>
                <button type="button" aria-label="Backup Data" title="Backup Data" onClick={() => setBackupDialogOpen(true)} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white 2xl:justify-start 2xl:px-3 2xl:text-xs"><Archive size={17} />Backup Data</button>
              </nav>
              <div className="hidden border-t border-slate-800 p-4 2xl:block">
                <div className="flex items-center gap-2"><UserProfileBadge /><div className="min-w-0"><strong className="block truncate text-[11px] text-slate-200">zakzav</strong><small className="text-[9px] text-slate-500">Clinical workspace</small></div></div>
                <button type="button" onClick={onClose} className="mt-3 flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-[10px] font-semibold text-slate-500 hover:bg-slate-800 hover:text-slate-200"><LogOut size={15} />Kembali ke workspace</button>
              </div>
            </aside>
            <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            {/* header */}
            <div className="grid shrink-0 grid-cols-[36px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 border-b border-slate-700/80 bg-[#0b1627] px-3 py-2.5 sm:px-5 sm:grid-cols-[36px_minmax(120px,1fr)_auto]">
              {/* Icon */}
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-600">
                <FolderOpen className="h-4 w-4 text-white" aria-hidden="true" />
              </div>

              {/* Title + meta */}
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-black text-white leading-tight">Kasus Pasien</span>
                  {incompleteCases.length > 0 && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-500 px-1.5 py-0.5 text-[7px] font-black text-white leading-none">
                      {incompleteCases.length} belum Post-Op
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[9px] leading-tight text-slate-400">
                  <span className="whitespace-nowrap">{cases.length} kasus</span>
                  <span className="shrink-0">·</span>
                  <span className="truncate">{hasCloud ? "Google Sheets" : "Lokal"}</span>
                  {hasCloud && (
                    loading || syncing
                      ? <Loader2 className="h-2.5 w-2.5 animate-spin text-purple-300" />
                      : syncOk
                        ? <CheckCircle2 className="h-2.5 w-2.5 text-green-400" />
                        : <Cloud className="h-2.5 w-2.5 text-purple-400" />
                  )}
                  {!hasCloud && <CloudOff className="h-2.5 w-2.5 text-purple-500/60" />}
                </div>
              </div>

              {/* Action group */}
              <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-1.5 sm:col-span-1">
                {hasCloud && pendingCloudCases.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleRefresh()}
                    disabled={loading || syncing}
                    className="flex min-h-9 items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 text-[9px] font-black text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-40"
                    title="Sinkronkan kasus dan perubahan tertunda ke Google Sheets"
                  >
                    {loading || syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>{pendingCloudCases.length} menunggu sinkronisasi</span>
                  </button>
                )}
                {/* Utility — hidden on mobile */}
                <div className="hidden sm:flex items-center gap-1">
                  <ThemeToggle />
                  {hasCloud && (
                    <button
                      type="button"
                      onClick={() => handleRefresh()}
                      disabled={loading || syncing}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-purple-200 hover:bg-white/15 disabled:opacity-40 transition"
                      title="Sinkronkan kasus lokal lalu refresh dari cloud"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setBackupDialogOpen(true)}
                  aria-label="Backup kasus"
                  title="Backup dan pulihkan kasus"
                  className="grid h-9 w-9 place-items-center rounded-full bg-white/8 text-purple-200 hover:bg-white/15 sm:h-7 sm:w-7"
                >
                  <Archive className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleImportBackup(file);
                    event.target.value = "";
                  }}
                />

                {/* Separator */}
                <div className="hidden sm:block h-4 w-px mx-1 bg-purple-400/20" />

                {/* Analitik */}
                {(() => {
                  const isUnlocked = (() => { try { return sessionStorage.getItem("zakzav_analytics_auth_v1") === "1"; } catch { return false; } })();
                  return (
                    <button
                      type="button"
                      onClick={() => setAnalyticsOpen(true)}
                      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-violet-400/20 bg-violet-600/20 text-violet-300 transition hover:bg-violet-600/30 sm:h-7 sm:w-7"
                      title={isUnlocked ? "Analitik Kasus" : "Analitik Kasus (terkunci)"}
                    >
                      <BarChart2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      {!isUnlocked && (
                        <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1a0d2e] ring-1 ring-purple-900/60">
                          <Lock className="h-2 w-2 text-violet-400" />
                        </span>
                      )}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => { setShowSaveForm(true); setCloudError(""); }}
                  disabled={syncing}
                  className="flex min-h-10 items-center gap-1 rounded-md bg-violet-600 px-3 py-2 text-white transition hover:bg-violet-500 disabled:opacity-50 sm:px-5"
                  title="Simpan kasus"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap text-xs font-bold">Kasus Baru</span>
                </button>

                {/* Profile */}
                <UserProfileBadge className="ml-0.5" />

                {/* Close */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup daftar kasus"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/8 text-purple-200/70 hover:bg-white/15 hover:text-white transition sm:h-7 sm:w-7"
                >
                  <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="space-y-4 px-3 py-4 sm:px-5 sm:py-5 2xl:pr-[250px]">

                {/* Cloud error */}
                <AnimatePresence>
                  {cloudError && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <div className="min-w-0 flex-1"><p className="text-[10px] text-amber-200">{cloudError}</p>
                        {hasCloud && <button type="button" onClick={() => handleRefresh()} disabled={loading || syncing} className="mt-1 text-[9px] font-black text-amber-300 underline disabled:opacity-40">Coba lagi</button>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Backup import status */}
                <AnimatePresence>
                  {importMsg && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 ${
                        importMsg.startsWith("ok:")
                          ? "border-emerald-200 bg-emerald-50"
                          : "border-red-200 bg-red-50"
                      }`}
                    >
                      {importMsg.startsWith("ok:") ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <p className="text-[10px] text-emerald-700">
                            {importMsg.split(":")[1] === "0"
                              ? "Semua kasus sudah ada, tidak ada data baru."
                              : `${importMsg.split(":")[1]} kasus berhasil diimpor.`}
                          </p>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                          <p className="text-[10px] text-red-700">{importMsg.split(":").slice(1).join(":")}</p>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Notifikasi kasus belum lengkap */}
                <AnimatePresence>
                  {showIncompleteAlert && incompleteSince7d.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-black text-amber-700">
                          {incompleteSince7d.length} kasus belum ada data post-op (≥7 hari)
                        </p>
                        <button
                          type="button"
                          onClick={() => { setFilterStatus("pending"); setShowIncompleteAlert(false); }}
                          className="mt-0.5 text-[9px] font-black text-amber-600 underline underline-offset-2"
                        >
                          Lihat kasus
                        </button>
                      </div>
                      <button type="button" onClick={() => setShowIncompleteAlert(false)}
                        className="shrink-0 text-amber-400 hover:text-amber-600">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Search */}
              <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, ID, prosedur, gambar, atau tanggal"
                    className="min-h-11 w-full rounded-lg border border-slate-700 bg-[#0d192a] py-2 pl-10 pr-9 text-base text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-500 sm:text-xs"
                  />
                </div>

                {/* Filter chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "all", label: `Semua (${cases.length})` },
                    { id: "pending", label: `Belum Post-Op (${incompleteCases.length})` },
                    { id: "done", label: `Selesai (${cases.length - incompleteCases.length})` },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setFilterStatus(chip.id)}
                      aria-pressed={filterStatus === chip.id}
                      className={`min-h-9 rounded-md px-3 py-1.5 text-[9px] font-black transition ${
                        filterStatus === chip.id
                          ? "bg-violet-600 text-white"
                          : "border border-slate-700 bg-[#101c2d] text-slate-400 hover:border-violet-500 hover:text-slate-100"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                  {procOptions.length > 1 && (
                    <select
                      value={filterProc}
                      aria-label="Filter prosedur"
                      onChange={(e) => setFilterProc(e.target.value)}
                      className="ml-auto min-h-9 rounded-md border border-slate-700 bg-[#101c2d] py-1 pl-2.5 pr-6 text-base text-slate-300 outline-none focus:border-violet-500 sm:text-[9px]"
                    >
                      <option value="all">Semua Prosedur</option>
                      {procOptions.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  )}
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    aria-label="Urutkan kasus"
                    className={`${procOptions.length <= 1 ? "ml-auto" : ""} min-h-9 rounded-md border border-slate-700 bg-[#101c2d] py-1 pl-2.5 pr-6 text-base text-slate-300 outline-none focus:border-violet-500 sm:text-[9px]`}
                  >
                    <option value="newest">Terbaru</option>
                    <option value="oldest">Terlama</option>
                    <option value="name">Nama A-Z</option>
                  </select>
                </div>

                {/* Edit Case — handled as modal, rendered via portal below */}

                {/* Minimized restore chips */}
                <AnimatePresence>
                  {selectedCase && caseDetailMinimized && !editingCaseId && (
                    <motion.button
                      key="restore-detail"
                      type="button"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      onClick={() => setCaseDetailMinimized(false)}
                      className="flex w-full items-center gap-2 rounded-2xl border border-purple-200 bg-purple-50 px-3 py-2 text-[10px] font-black text-purple-700 hover:bg-purple-100"
                    >
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Detail: {selectedCase.patientName}</span>
                      <X className="ml-auto h-3 w-3 shrink-0 opacity-50" onClick={(e) => { e.stopPropagation(); setSelectedCaseId(null); setCaseDetailMinimized(false); }} />
                    </motion.button>
                  )}
                  {editingCaseId && editCaseMinimized && (
                    <motion.button
                      key="restore-edit"
                      type="button"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      onClick={() => setEditCaseMinimized(false)}
                      className="flex w-full items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700 hover:bg-amber-100"
                    >
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Edit: {editCaseData?.patientName}</span>
                      <X className="ml-auto h-3 w-3 shrink-0 opacity-50" onClick={(e) => { e.stopPropagation(); setEditingCaseId(null); setEditCaseMinimized(false); }} />
                    </motion.button>
                  )}
                  {postOpCase && postOpMinimized && (
                    <motion.button
                      key="restore-postop"
                      type="button"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      onClick={() => setPostOpMinimized(false)}
                      className="flex w-full items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] font-black text-emerald-700 hover:bg-emerald-100"
                    >
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Post-Op: {postOpCase.patientName}</span>
                      <X className="ml-auto h-3 w-3 shrink-0 opacity-50" onClick={(e) => { e.stopPropagation(); setPostOpCase(null); setPostOpMinimized(false); }} />
                    </motion.button>
                  )}
                </AnimatePresence>

                {/* Selected case — handled as modal portal below */}

                {/* Cases list */}
                {loading && cases.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span className="text-xs">Memuat dari Google Sheets...</span>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center">
                    {cases.length === 0 ? (
                      <>
                        <FolderOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                        <p className="text-sm font-black text-slate-400">Belum ada kasus tersimpan</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Klik "Simpan" untuk menyimpan sesi templating aktif sebagai kasus pasien
                        </p>
                      </>
                    ) : filterStatus !== "all" ? (
                      <>
                        <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                        <p className="text-xs text-slate-400">Tidak ada kasus dengan filter ini</p>
                        <button type="button" onClick={() => { setFilterStatus("all"); setFilterProc("all"); }}
                          className="mt-2 text-[10px] font-black text-purple-500 underline">Reset filter</button>
                      </>
                    ) : (
                      <>
                        <Search className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                        <p className="text-xs text-slate-400">
                          Tidak ada kasus yang cocok dengan "{search}"
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Skeleton saat loading awal dari cloud */}
                    {loading && cases.length === 0 ? (
                      <>
                        <div className="h-2.5 w-16 rounded-full bg-slate-200 animate-pulse" />
                        {Array.from({ length: 4 }).map((_, i) => (
                          <CaseCardSkeleton key={i} />
                        ))}
                      </>
                    ) : (
                      <>
                        <div className="hidden grid-cols-[30px_54px_minmax(96px,1.2fr)_minmax(84px,.9fr)_minmax(90px,1fr)_76px_82px_84px] gap-1.5 px-1.5 text-[8px] font-black uppercase tracking-wider text-slate-500 2xl:grid">
                          <span aria-hidden="true" /><span>Foto</span><span>Pasien</span><span>Prosedur</span><span>Implant / Ukuran</span><span>Status</span><span>Tanggal</span><span>Aksi</span>
                        </div>
                        <AnimatePresence>
                          {pagedCases.map((c) => (
                            <CaseCard
                              key={c.id}
                              c={c}
                              onSelect={(c) => {
                                setSelectedCaseId(c.id === selectedCaseId ? null : c.id);
                              }}
                              onDelete={() => openDelete(c)}
                              onRetrySync={hasCloud && needsCaseSync(c) ? handleRefresh : undefined}
                              syncBusy={loading || syncing || deleting}
                              syncActive={retryCaseId === c.id}
                              selected={c.id === selectedCaseId}
                              onUpdateSnapshot={handleReplaceSnapshot}
                            />
                          ))}
                        </AnimatePresence>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                          <p className="text-[9px] text-slate-500">
                            Menampilkan {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}-{Math.min(currentPage * pageSize, filtered.length)} dari {filtered.length} kasus
                          </p>
                          <div className="flex items-center gap-1" aria-label="Navigasi halaman">
                            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage === 1} className="grid h-9 w-9 place-items-center rounded-md border border-slate-700 bg-slate-800 text-slate-300 disabled:opacity-30" aria-label="Halaman sebelumnya"><ChevronLeft size={14} /></button>
                            {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => {
                              const start = Math.min(Math.max(1, currentPage - 2), Math.max(1, totalPages - 4));
                              const pageNumber = start + index;
                              return <button key={pageNumber} type="button" onClick={() => setPage(pageNumber)} className={`h-9 min-w-9 rounded-md border px-2 text-[10px] font-black ${currentPage === pageNumber ? "border-violet-500 bg-violet-600/20 text-violet-200" : "border-slate-700 bg-slate-800 text-slate-400"}`}>{pageNumber}</button>;
                            })}
                            <button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={currentPage === totalPages} className="grid h-9 w-9 place-items-center rounded-md border border-slate-700 bg-slate-800 text-slate-300 disabled:opacity-30" aria-label="Halaman berikutnya"><ChevronRight size={14} /></button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

              </div>
            </div>

            <aside className="absolute right-4 top-[112px] bottom-[58px] hidden w-[220px] overflow-y-auto rounded-lg border border-slate-700 bg-[#0b1727] p-3 shadow-xl 2xl:block">
              <div className="mb-5 flex items-center justify-between"><strong className="text-sm text-slate-100">Filter Kasus</strong><button type="button" onClick={() => { setFilterStatus("all"); setFilterProc("all"); }} className="text-[9px] text-slate-400 hover:text-white">Reset</button></div>
              <div className="space-y-2"><strong className="text-[11px] text-slate-300">Prosedur</strong>
                <button type="button" onClick={() => setFilterProc("all")} className={`flex min-h-9 w-full items-center gap-2 rounded px-2 text-left text-[10px] ${filterProc === "all" ? "bg-violet-600/20 text-violet-200" : "text-slate-400"}`}><span className={`grid h-4 w-4 place-items-center rounded border ${filterProc === "all" ? "border-violet-500 bg-violet-600" : "border-slate-600"}`}>{filterProc === "all" ? "✓" : ""}</span>Semua Prosedur</button>
                {procOptions.map((procedureName) => <button key={`side-${procedureName}`} type="button" onClick={() => setFilterProc(procedureName)} className={`flex min-h-9 w-full items-center gap-2 rounded px-2 text-left text-[10px] ${filterProc === procedureName ? "bg-violet-600/20 text-violet-200" : "text-slate-400"}`}><span className={`grid h-4 w-4 place-items-center rounded border ${filterProc === procedureName ? "border-violet-500 bg-violet-600" : "border-slate-600"}`}>{filterProc === procedureName ? "✓" : ""}</span>{procedureName}</button>)}
              </div>
              <div className="my-4 h-px bg-slate-800" />
              <div className="space-y-2"><strong className="text-[11px] text-slate-300">Status</strong>
                {[{ id: "all", label: "Semua Status" }, { id: "pending", label: "Planning / Belum Post-Op" }, { id: "done", label: "Post-Op Selesai" }].map((item) => <button key={`status-${item.id}`} type="button" onClick={() => setFilterStatus(item.id)} className={`flex min-h-9 w-full items-center gap-2 rounded px-2 text-left text-[10px] ${filterStatus === item.id ? "bg-violet-600/20 text-violet-200" : "text-slate-400"}`}><span className={`grid h-4 w-4 place-items-center rounded border ${filterStatus === item.id ? "border-violet-500 bg-violet-600" : "border-slate-600"}`}>{filterStatus === item.id ? "✓" : ""}</span>{item.label}</button>)}
              </div>
              <button type="button" className="mt-6 min-h-11 w-full rounded-md bg-violet-600 text-[10px] font-black text-white hover:bg-violet-500">Terapkan Filter</button>
            </aside>

            {/* footer */}
            <div className="shrink-0 border-t border-slate-700/80 bg-[#0b1627] px-3 py-2 sm:px-5">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-md border border-slate-700 bg-slate-800 py-2.5 text-xs font-black text-slate-300 transition hover:bg-slate-700"
              >
                Tutup
              </button>
            </div>
            </section>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {createPortal(content, document.body)}
      {/* ── Edit Case Modal — portal terpisah ── */}
      {createPortal(
        <EditCaseModal
          isOpen={Boolean(editingCaseId) && !editCaseMinimized}
          caseData={editCaseData}
          onSave={(fields) => handleUpdate(editingCaseId, fields)}
          onClose={() => { setEditingCaseId(null); setEditCaseMinimized(false); }}
          onMinimize={() => setEditCaseMinimized(true)}
        />,
        document.body
      )}
      {/* ── Case Detail Modal — portal terpisah ── */}
      {createPortal(
        <CaseDetailModal
          projectAvailable={Boolean(onOpenProject && selectedCaseId && linkedProjectId === selectedCaseId)}
          onOpenProject={onOpenProject && selectedCaseId ? async () => {
            const payload = await readCaseProject(selectedCaseId);
            if (!payload) throw new Error("Proyek tidak tersedia di perangkat ini.");
            await onOpenProject(payload);
          } : undefined}
          onLinkProject={selectedCaseId && currentSession?.projectFn ? async () => {
            if (linkedProjectId === selectedCaseId && !window.confirm("Ganti proyek yang tertaut dengan kanvas aktif?")) return;
            await saveCaseProject(selectedCaseId, await currentSession.projectFn());
            setLinkedProjectId(selectedCaseId);
          } : undefined}
          startTab={hasPostOpData(selectedCase) ? "compare" : "overview"}
          caseData={
            selectedCase &&
            !caseDetailMinimized &&
            !(editingCaseId && !editCaseMinimized) &&
            !(postOpCase && !postOpMinimized)
              ? selectedCase : null
          }
          onClose={() => { setSelectedCaseId(null); setCaseDetailMinimized(false); }}
          onMinimize={() => setCaseDetailMinimized(true)}
          onEdit={(id) => { setEditingCaseId(id); }}
          onPostOp={(c) => {
            if (postOpCase?.id !== c.id) setPostOpCase(c);
            setPostOpMinimized(false);
          }}
          onRestorePostOp={postOpMinimized && postOpCase?.id === selectedCaseId
            ? () => setPostOpMinimized(false)
            : undefined}
          onLoadAsLayer={onLoadAsLayer}
          onOpenInTemplating={onOpenInTemplating}
          onPreOpReport={(c) => setPreOpReportCase(c)}
          onFullReport={(c) => setFullReportCase(c)}
          onCompare={(c) => setCompareCases([c])}
          onDelete={openDelete}
          onLightbox={(src, name, caseId) => { setLightboxSrc(src); setLightboxName(name); setLightboxCaseId(caseId ?? null); }}
          onPrePhotosChange={handlePrePhotosChange}
        />,
        document.body
      )}
      <PostOpDataModal
        isOpen={Boolean(postOpCase) && !postOpMinimized}
        onClose={() => { setPostOpCase(null); setPostOpMinimized(false); }}
        onMinimize={() => setPostOpMinimized(true)}
        patientCase={postOpCase}
        onSaved={(id, updatedData) => {
          setPostOpCase(null);
          if (updatedData) {
            setCases(prev => {
              const next = prev.map(c => c.id === id ? { ...c, ...updatedData } : c);
              // Jangan simpan dataURL ke localStorage — terlalu besar, bisa corrupt
              // Hanya Drive URLs (http/https) yang di-persist
              saveCases(next.map(c => ({
                ...c,
                postOpPhotos: (c.postOpPhotos || []).filter(
                  p => typeof p === "string" && p.startsWith("http")
                ),
              })));
              return next; // In-memory tetap punya dataURL untuk tampil sesi ini
            });
          }
          // Refresh from cloud to get updated post-op data
          if (hasCloud) {
            apiListCases().then((items) => {
              if (items) {
                const mapped = items.map(mapCloudCase);
                setCases((current) => {
                  const merged = mergeCloudAndLocalCases(current, mapped);
                  saveCases(merged);
                  return merged;
                });
              }
            }).catch(() => {});
          }
        }}
      />
      <TemplatingAnalytics
        isOpen={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
        cases={cases}
      />
      <PreOpReportModal
        isOpen={Boolean(preOpReportCase)}
        onClose={() => setPreOpReportCase(null)}
        prefillCase={preOpReportCase}
        measurementRows={[]}
        templateInventoryRows={[]}
        hkaSets={[]}
        imageName={preOpReportCase?.imageName || ""}
      />
      <CaseFullReportModal
        isOpen={Boolean(fullReportCase)}
        onClose={() => setFullReportCase(null)}
        caseData={fullReportCase}
      />
      <CaseCompareModal
        isOpen={Boolean(compareCases)}
        onClose={() => setCompareCases(null)}
        cases={cases}
        initialCase={compareCases?.[0] || null}
      />
      {backupDialogOpen && createPortal(
        <div
          className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={(event) => { if (event.target === event.currentTarget) setBackupDialogOpen(false); }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            setBackupDialogOpen(false);
          }}
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="case-backup-title"
            className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#111c2b] p-4 text-slate-100 shadow-2xl"
          >
            <div className="mb-4 flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-300"><Settings size={18} /></div>
              <div className="min-w-0 flex-1">
                <h2 id="case-backup-title" className="text-sm font-bold">Backup data kasus</h2>
                <p className="mt-1 text-[11px] text-slate-400">{cases.length} kasus tersimpan. Pulihkan JSON menambahkan kasus berdasarkan ID baru.</p>
                <p className="mt-1 text-[11px] text-slate-400">Foto lokal yang tersedia disertakan dalam JSON. Foto Drive tersimpan sebagai tautan dan memerlukan akses Drive.</p>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setBackupDialogOpen(false)} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"><X size={17} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!cases.length} onClick={() => { setBackupDialogOpen(false); handleExportBackup(); }} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-40"><Download size={15} />Ekspor JSON</button>
              <button type="button" onClick={() => { setBackupDialogOpen(false); backupInputRef.current?.click(); }} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/20"><Upload size={15} />Pulihkan JSON</button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      <DeleteConfirmModal
        caseData={deleteTarget}
        busy={deleting || syncing || loading}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      {showSaveForm && (
        <SaveForm
          currentSession={currentSession}
          cases={cases}
          onSave={handleSave}
          onOpenExisting={(id) => {
            setShowSaveForm(false);
            setSelectedCaseId(id);
          }}
          onCancel={() => setShowSaveForm(false)}
        />
      )}
      <AnimatePresence>
        {lightboxSrc && (
          <ImagePreviewLightbox
            src={lightboxSrc}
            patientName={lightboxName}
            onClose={() => { setLightboxSrc(null); setLightboxName(null); setLightboxCaseId(null); }}
            onReplaceSnapshot={lightboxCaseId ? (dataUrl) => {
              if (!handleReplaceSnapshot(lightboxCaseId, dataUrl)) return false;
              setLightboxSrc(dataUrl);
              return true;
            } : undefined}
          />
        )}
      </AnimatePresence>
      <SyncingToast syncing={syncing} />
    </>
  );
}

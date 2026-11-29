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
  X as XIcon,
} from "lucide-react";
import PostOpDataModal from "./PostOpDataModal";
import TemplatingAnalytics from "./TemplatingAnalytics";
import PreOpReportModal from "./PreOpReportModal";
import CaseFullReportModal from "./CaseFullReportModal";
import CaseCompareModal from "./CaseCompareModal";
import ThemeToggle from "./ThemeToggle";
import UserProfileBadge from "./UserProfileBadge";
import CaseAccessGate from "./CaseAccessGate";
import RichTextEditor, { richTextToPlainText } from "./RichTextEditor";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT } from "@/lib/googleSheetImageUtils";
import { getCaseSizeMatch, normalizeSizeValue, parseSizeSelection } from "@/lib/preOpSizing.mjs";

const STORAGE_KEY = "zakzav_patient_cases_v1";
const APPS_SCRIPT_URL = DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT;

// ─── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteConfirmModal({ caseData, onConfirm, onCancel }) {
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
        onClick={onCancel}
        className="fixed inset-0 z-[99999] flex items-center justify-center p-6"
        style={{ background: "rgba(4,6,18,0.82)", backdropFilter: "blur(10px)" }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.88, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.88, y: 20 }}
          transition={{ type: "spring", damping: 24, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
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

            <p className="text-[22px] font-black leading-tight text-white">Hapus kasus ini?</p>
            <p className="mt-2 text-[11px] leading-relaxed" style={{ color: "#7c6e8a" }}>
              Data kasus, rencana templating, dan foto akan dihapus permanen dan tidak dapat dikembalikan.
            </p>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 rounded-2xl py-3 text-[13px] font-black text-white transition hover:brightness-110 active:scale-95"
                style={{ background: "#0f0c14" }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="flex-1 rounded-2xl py-3 text-[13px] font-black text-white transition hover:brightness-110 active:scale-95"
                style={{ background: "#dc2626", boxShadow: "0 4px 16px rgba(220,38,38,0.4)" }}
              >
                Ya, Hapus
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

function loadCases() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCases(cases) {
  try {
    // Strip large base64 snapshots before caching; snapshotUrl is enough
    const slim = cases.map((c) => {
      if (c._cloud && c.snapshot && c.snapshot.startsWith("data:")) {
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

function mergeCloudAndLocalCases(localCases, cloudCases) {
  const remoteIds = new Set(cloudCases.map((item) => item.id));
  const localOnly = localCases.filter(
    (item) => item?.id && !remoteIds.has(item.id) && !item._cloud,
  );
  return [...cloudCases, ...localOnly]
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
  if (session?.implant && !items.some((item) => item.id === session.implant.id)) items.push(session.implant);

  items.forEach((item) => {
    const description = `${item.label || ""} ${item.system || ""} ${item.role || ""}`.toLowerCase();
    const rawSize = item.size;
    const exactSize = typeof rawSize === "number" || Boolean(parseSizeSelection(rawSize));
    const labelSize = String(item.label || "").match(/\bsize\s*(\d+(?:\.\d+)?(?:\s*[-–—]\s*\d+(?:\.\d+)?)?)\b/i)?.[1];
    const size = exactSize ? normalizeSizeValue(rawSize) : labelSize ? normalizeSizeValue(labelSize) : "";
    if (!size) return;

    if (procType === "tka") {
      if (/\bfemoral\b/.test(description)) sizes.femoral = size;
      else if (/\b(tibial|tibia|baseplate|tray)\b/.test(description)) sizes.tibial = size;
      return;
    }

    if (procType === "tha" || procType === "hemi") {
      if (/\bstem\b/.test(description)) sizes.stem = size;
      else if (/\b(bipolar|head)\b/.test(description) && procType === "hemi") sizes.head = size;
      else if (/\b(cup|acetabular)\b/.test(description) && procType === "tha") sizes.cup = size;
      else if (/\bfemoral head\b/.test(description) && procType === "tha") sizes.head = size;
    }
  });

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
    snapshot: undefined,
    snapshotDataUrl,
    hkaSummary: Array.isArray(caseData?.hkaSummary) ? caseData.hkaSummary : [],
    hkaSummaryJson: JSON.stringify(caseData?.hkaSummary || []),
    preOpComponentsJson: JSON.stringify(caseData?.preOpComponents || {}),
    cupAssessmentJson: caseData?.cupAssessment ? JSON.stringify(caseData.cupAssessment) : "",
    postOpPhotosJson: JSON.stringify(caseData?.postOpPhotos || []),
    prePhotosJson: JSON.stringify(caseData?.prePhotos || []),
  };
}

function buildCloudUpdatePayload(caseData) {
  return {
    patientName: caseData?.patientName || "",
    procedure: caseData?.procedure || "",
    notes: caseData?.notes || "",
    implantLabel: caseData?.implantLabel || "",
    preOpSizeNum: caseData?.preOpSizeNum ?? null,
    preOpComponentsJson: JSON.stringify(caseData?.preOpComponents || {}),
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
  const remoteIds = new Set(remoteCases.map((item) => String(item?.id || "")));
  const nextCases = [];
  const failures = [];
  let synced = 0;

  for (const caseData of localCases) {
    if (!caseData?.id || caseData._cloud) {
      nextCases.push(caseData);
      continue;
    }
    try {
      let createResult = null;
      if (!remoteIds.has(String(caseData.id))) {
        createResult = await apiCreateCase(buildCloudCreatePayload(caseData));
        remoteIds.add(String(caseData.id));
      }
      if (
        caseData.operationDate || caseData.actualImplantLabel ||
        caseData.actualSizeNum != null || caseData.postOpHka != null ||
        caseData.postOpNotes || caseData.postOpPhotos?.length ||
        caseData.prePhotos?.length
      ) {
        await apiUpdateCase(caseData.id, buildCloudUpdatePayload(caseData));
      }
      nextCases.push({
        ...caseData,
        _cloud: true,
        snapshotUrl: createResult?.snapshotUrl || caseData.snapshotUrl || null,
        snapshot: createResult?.snapshotUrl || caseData.snapshotUrl || caseData.snapshot,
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
  let preOpComponents = {};
  try { preOpComponents = raw.preOpComponentsJson ? JSON.parse(raw.preOpComponentsJson) : {}; } catch {}
  return {
    id: raw.id,
    patientName: raw.patientName || "",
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

  // replace photo
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      setSrc(dataUrl);
      resetView();
      if (onReplaceSnapshot) onReplaceSnapshot(dataUrl);
    };
    reader.onerror = () => e.target && (e.target.value = "");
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
          <button onClick={onClose} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors">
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

          {/* ganti foto */}
          <div className="flex items-center gap-1.5">
            <span className="hidden text-[9px] text-slate-500 sm:block">Scroll / pinch untuk zoom · drag untuk geser</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-[10px] font-black text-white transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg,#0ea5e9,#0369a1)" }}
              title="Ganti foto snapshot"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Ganti Foto
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </div>
        </div>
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

function CaseCard({ c, onSelect, onDelete, selected, onUpdateSnapshot }) {
  const [showPreview, setShowPreview] = useState(false);
  const hkaList = c.hkaSummary || [];
  const thumbnail = snapshotSrc(c.snapshot || c.snapshotUrl || null);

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
        <button type="button" onClick={() => thumbnail ? setShowPreview(true) : onSelect(c)} className="h-12 min-w-0 overflow-hidden rounded bg-slate-950" aria-label="Preview X-ray">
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
                  title="Preview gambar"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/90 shadow-lg">
                    <ZoomIn className="h-3.5 w-3.5 text-white" />
                  </div>
                </button>
              </>
            ) : (
              <div className={`flex flex-col items-center justify-center gap-1 ${c.postOpPhotos?.length > 0 ? "flex-1" : "h-full w-full"}`} style={{ minHeight: 60 }}>
                <Activity className="h-6 w-6 text-slate-600" />
                <span className="text-[7px] text-slate-600">No image</span>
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
                  <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[7px] font-black text-teal-700">
                    📸 {c.postOpPhotos.length}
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
              title="Hapus kasus"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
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

function SaveForm({ currentSession, cases = [], onSave, onCancel }) {
  const [patientName, setPatientName] = useState("");
  const [nameFieldFocused, setNameFieldFocused] = useState(false);
  const [nameFieldHovered, setNameFieldHovered] = useState(false);
  const [procedure, setProcedure] = useState("Total Knee Arthroplasty (TKA)");
  const [notes, setNotes] = useState("");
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
              <p className="text-[13px] font-black" style={{ color: "var(--soft-text-hi)" }}>Simpan Kasus Baru</p>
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
              onClick={() => onSave({ patientName: patientName.trim(), procedure, notes: notes.trim(), preOpSizes })}
              disabled={!patientName.trim()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2.5 text-xs font-black text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-500 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Simpan Kasus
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

function CaseDetailModal({ caseData, onClose, onMinimize, onEdit, onPostOp, onLoadAsLayer, onOpenInTemplating, onPreOpReport, onFullReport, onCompare, onLightbox, onDelete, onPrePhotosChange }) {
  const [activeTab, setActiveTab] = useState("preop");
  const [activeImage, setActiveImage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState("");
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
  const [compareSlotA, setCompareSlotA] = useState(0);
  const [compareSlotB, setCompareSlotB] = useState(1);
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
    setActiveTab("preop");
    setActiveImage(0);
    setCompareSlotA(0);
    setCompareSlotB(1);
    setCompareFullscreen(false);
    setPrePhotoStatus(null);
  }, [caseData?.id]);

  // Reset both panes' zoom whenever the fullscreen compare opens or either
  // slot changes — a stale zoom/pan from the previous pair would be
  // disorienting.
  useEffect(() => {
    setCompareZooms([
      { scale: 1, x: 0, y: 0 },
      { scale: 1, x: 0, y: 0 },
    ]);
  }, [compareFullscreen, compareSlotA, compareSlotB]);

  if (!caseData) return null;

  const preOpSrc = snapshotSrc(caseData.snapshot || caseData.snapshotUrl || null);
  const prePhotoSources = (caseData.prePhotos || []).map(snapshotSrc).filter(Boolean);
  const postOpSources = (caseData.postOpPhotos || []).map(snapshotSrc).filter(Boolean);
  const hasPostOp = Boolean(caseData.actualImplantLabel || caseData.actualSizeNum != null || postOpSources.length);
  const sizeMatch = getCaseSizeMatch(caseData);
  const components = (caseData.implantLabel || "")
    .split(" · ")
    .map((item) => item.trim())
    .filter(Boolean);
  const anatomySide = caseData.cupAssessment?.side || caseData.hkaSummary?.[0]?.side || "-";
  const patientId = String(caseData.id || "-").replace(/^case-/, "").slice(0, 18);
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
  const selectedPostIndex = Math.max(0, Math.min(activeImage - preGroupCount, Math.max(postOpSources.length - 1, 0)));
  const displayImage = activeTab === "postop" ? postOpSources[selectedPostIndex] || null : activeTab === "preop" ? (shownImage && activeImage < preGroupCount ? shownImage : preOpSrc) : shownImage;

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
    } finally {
      setPrePhotoBusy(false);
    }
  }

  async function handleRemovePrePhoto(idx) {
    const next = (caseData.prePhotos || []).filter((_, i) => i !== idx);
    setPrePhotoStatus(null);
    const result = await onPrePhotosChange?.(caseData.id, next);
    reportPrePhotoResult(result);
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
    const source = displayImage || preOpSrc;
    if (!source) return;
    setExporting(true);
    try {
      let href = source;
      let extension = source.startsWith("data:image/png") ? "png" : "jpg";
      if (!source.startsWith("data:")) {
        const proxyUrl = source.startsWith("http")
          ? `/api/google-drive-image?src=${encodeURIComponent(source)}`
          : source;
        const response = await fetch(proxyUrl);
        const blob = await response.blob();
        href = URL.createObjectURL(blob);
        extension = blob.type.includes("png") ? "png" : "jpg";
      }
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `${(caseData.patientName || "xray").replace(/[^a-zA-Z0-9]/g, "-")}-xray.${extension}`;
      anchor.click();
      if (!source.startsWith("data:")) setTimeout(() => URL.revokeObjectURL(href), 1500);
    } finally {
      setExporting(false);
    }
  }

  const tabItems = [
    { id: "preop", label: "Pre-Op" },
    { id: "postop", label: "Post-Op" },
    { id: "compare", label: "Perbandingan" },
    { id: "report", label: "Laporan" },
    { id: "history", label: "Riwayat" },
  ];

  const InfoRow = ({ label, value }) => (
    <div className="grid grid-cols-[76px_1fr] gap-2 py-1 text-[9px] sm:grid-cols-[92px_1fr] sm:gap-3 sm:py-1.5 sm:text-[11px]">
      <span className="text-slate-400">{label}</span>
      <strong className="break-words font-semibold text-slate-100">{value || "-"}</strong>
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

          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-800 px-2 py-1.5 sm:px-5 sm:py-2" aria-label="Bagian detail kasus">
            {tabItems.map((item) => <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} className={`min-h-8 shrink-0 rounded-md border px-3 text-[9px] font-black transition sm:min-h-10 sm:px-4 sm:text-[10px] ${activeTab === item.id ? "border-violet-400 bg-violet-600 text-white" : "border-slate-700 bg-[#0c1727] text-slate-400 hover:text-white"}`}>{item.label}</button>)}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid min-h-full gap-2 p-2 sm:gap-3 sm:p-3 lg:grid-cols-[minmax(0,1fr)_310px] lg:p-4">
              <main className="min-w-0 space-y-2 sm:space-y-3">
                <section className="overflow-hidden rounded-lg border border-slate-700 bg-black">
                  {activeTab === "compare" && imageOptions.length >= 2 ? (
                    <div>
                      <div className="flex items-center gap-1.5 border-b border-slate-800 bg-[#08111f] p-1.5 sm:gap-2 sm:p-2">
                        <div className="grid flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
                          {[
                            { value: compareSlotA, setValue: setCompareSlotA, fallback: compareSlotB },
                            { value: compareSlotB, setValue: setCompareSlotB, fallback: compareSlotA },
                          ].map((slot, slotIndex) => (
                            <select
                              key={slotIndex}
                              value={slot.value}
                              onChange={(event) => slot.setValue(Number(event.target.value))}
                              className="w-full rounded border border-slate-700 bg-[#101c2d] px-2 py-1.5 text-[10px] font-black text-slate-200"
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
                          title="Perbesar ke layar penuh"
                        >
                          <Maximize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          <span className="hidden sm:inline">Layar Penuh</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 divide-y divide-slate-700 sm:min-h-[400px] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                        {[compareSlotA, compareSlotB].map((slotValue, slotIndex) => {
                          const option = imageOptions[slotValue] || imageOptions[slotIndex] || imageOptions[0];
                          return (
                            <button
                              key={slotIndex}
                              type="button"
                              onClick={() => onLightbox(option.src, caseData.patientName, option.label.startsWith("Pre-Op") ? caseData.id : null)}
                              className="relative min-h-[220px] overflow-hidden sm:min-h-0"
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
                  ) : activeTab === "history" ? (
                    <div className="grid min-h-[240px] place-items-center p-5 text-center sm:min-h-[320px] sm:p-8"><div><Clock className="mx-auto mb-2 h-5 w-5 text-violet-400 sm:mb-3 sm:h-6 sm:w-6" /><strong className="block text-xs sm:text-sm">Riwayat Kasus</strong><p className="mt-1.5 text-[9px] text-slate-400 sm:mt-2 sm:text-[11px]">Kasus dibuat atau terakhir diperbarui pada {formatDate(caseData.savedAt)}.</p></div></div>
                  ) : activeTab === "report" ? (
                    <div className="grid min-h-[240px] place-items-center p-5 text-center sm:min-h-[320px] sm:p-8"><div><FileText className="mx-auto mb-2 h-5 w-5 text-violet-400 sm:mb-3 sm:h-6 sm:w-6" /><strong className="block text-xs sm:text-sm">Laporan Templating</strong><p className="mt-1.5 text-[9px] text-slate-400 sm:mt-2 sm:text-[11px]">Gunakan Quick Actions untuk membuat laporan Pre-Op atau laporan lengkap.</p></div></div>
                  ) : (
                    <div className="relative grid min-h-[240px] place-items-center sm:min-h-[440px]">
                      {displayImage ? <button type="button" onClick={() => onLightbox(displayImage, caseData.patientName, activeTab === "preop" ? caseData.id : null)} className="absolute inset-0"><img src={displayImage} alt="Preview X-ray" className="h-full w-full object-contain" /></button> : <div className="text-center text-slate-600"><ImageIcon className="mx-auto mb-2" /><p className="text-xs">Belum ada gambar {activeTab === "postop" ? "Post-Op" : ""}</p></div>}
                      <span className="absolute left-2 top-2 rounded-full border border-slate-600 bg-slate-950/80 px-2 py-0.5 text-[8px] font-black sm:left-3 sm:top-3 sm:px-3 sm:py-1 sm:text-[9px]">{activeTab === "postop" ? "Post-Op" : "Pre-Op"}</span>
                      {displayImage && <button type="button" onClick={() => onLightbox(displayImage, caseData.patientName, activeTab === "preop" ? caseData.id : null)} className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-md bg-slate-950/80 text-white sm:bottom-3 sm:right-3 sm:h-10 sm:w-10 sm:rounded-lg" aria-label="Perbesar gambar"><Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /></button>}
                    </div>
                  )}
                  {availableImages.length > 0 && activeTab !== "history" && activeTab !== "report" && <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800 bg-[#08111f] p-1.5 sm:gap-2 sm:p-2">{imageOptions.map((option, index) => <button key={`${option.label}-${index}`} type="button" onClick={() => { setActiveImage(index); setActiveTab(index < preGroupCount ? "preop" : "postop"); }} className={`relative h-11 w-12 shrink-0 overflow-hidden rounded border-2 sm:h-14 sm:w-16 ${activeImage === index ? "border-violet-500" : "border-slate-700"}`}><img src={option.src} alt={option.label} className="h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[6px] font-black sm:text-[7px]">{option.label.replace("Post-Op ", "POST ").replace("Pre-Op Foto ", "PRE ").replace("Pre-Op", "PRE")}</span></button>)}</div>}
                </section>

                <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2 sm:rounded-lg sm:p-3">
                  <div className="mb-2 flex items-center justify-between sm:mb-3"><h3 className="text-[10px] font-black sm:text-xs">Hasil Templating (Pre-Op)</h3><button type="button" onClick={() => onEdit(caseData.id)} className="flex min-h-8 items-center gap-1 rounded-md border border-slate-600 px-2.5 text-[8px] font-black text-slate-300 sm:min-h-9 sm:px-3 sm:text-[9px]"><Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> Edit</button></div>
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2 xl:grid-cols-4">{(components.length ? components : ["Belum ada implant"]).slice(0, 4).map((component, index) => <div key={`${component}-${index}`} className="min-w-0 rounded-md border border-slate-700 bg-[#101c2d] p-2 sm:p-3"><small className="text-[7px] uppercase text-slate-500 sm:text-[8px]">Komponen {index + 1}</small><strong className="mt-0.5 block break-words text-[10px] text-slate-100 sm:mt-1 sm:text-xs">{component}</strong></div>)}{caseData.preOpSizeNum != null && <div className="rounded-md border border-violet-500/30 bg-violet-500/10 p-2 sm:p-3"><small className="text-[7px] uppercase text-violet-300 sm:text-[8px]">Ukuran Primer</small><strong className="mt-0.5 block text-sm text-violet-300 sm:mt-1 sm:text-lg">{caseData.preOpSizeNum}</strong></div>}</div>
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
                              <button type="button" onClick={() => onLightbox(src, caseData.patientName, caseData.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-700 sm:h-6 sm:w-6">
                                <ZoomIn className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              </button>
                              <button type="button" onClick={() => handleRemovePrePhoto(idx)}
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-red-500/90 text-white sm:h-6 sm:w-6">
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
                      <span className="text-[9px] font-bold">Tap untuk tambah foto pre-op lainnya</span>
                    </button>
                  )}
                </section>

                <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2 sm:rounded-lg sm:p-3"><h3 className="mb-1.5 text-[10px] font-black sm:mb-2 sm:text-xs">Catatan</h3><p className="min-h-10 rounded-md border border-slate-700 bg-[#101c2d] p-2 text-[9px] leading-relaxed text-slate-400 sm:min-h-14 sm:p-3 sm:text-[10px]">{richTextToPlainText(caseData.notes) || "Belum ada catatan untuk kasus ini."}</p></section>
              </main>

              <aside className="space-y-2 sm:space-y-3">
                <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2.5 sm:rounded-lg sm:p-4"><div className="mb-1.5 flex items-center justify-between sm:mb-2"><h3 className="text-xs font-black sm:text-sm">Informasi Pasien</h3><button type="button" onClick={() => onEdit(caseData.id)} className="flex min-h-8 items-center gap-1 rounded-md border border-slate-600 px-2.5 text-[8px] sm:min-h-9 sm:px-3 sm:text-[9px]"><Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> Edit</button></div><InfoRow label="Nama" value={caseData.patientName} /><InfoRow label="Umur" value={caseData.patientAge} /><InfoRow label="Jenis Kelamin" value={caseData.gender} /><InfoRow label="ID Pasien" value={patientId} /></section>
                <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2.5 sm:rounded-lg sm:p-4"><div className="mb-1.5 flex items-center justify-between sm:mb-2"><h3 className="text-xs font-black sm:text-sm">Detail Prosedur</h3><button type="button" onClick={() => onEdit(caseData.id)} className="flex min-h-8 items-center gap-1 rounded-md border border-slate-600 px-2.5 text-[8px] sm:min-h-9 sm:px-3 sm:text-[9px]"><Pencil className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> Edit</button></div><InfoRow label="Prosedur" value={caseData.procedure} /><InfoRow label="Templating" value={formatDate(caseData.savedAt)} /><InfoRow label="Sisi" value={anatomySide === "left" ? "Left (L)" : anatomySide === "right" ? "Right (R)" : anatomySide} /><InfoRow label="Status" value={hasPostOp ? "Post-Op" : "Planning"} /></section>
                {(hasPostOp || sizeMatch) && (
                  <section className={`rounded-md border p-2.5 sm:rounded-lg sm:p-3 ${sizeMatch?.matched ? "border-emerald-500/35 bg-emerald-500/[0.06]" : sizeMatch ? "border-amber-500/35 bg-amber-500/[0.06]" : "border-slate-700 bg-[#0b1727]"}`}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-[10px] font-black sm:text-xs">Kecocokan Pre-Op / Post-Op</h3>
                      {sizeMatch && <span className={`rounded-full px-2 py-0.5 text-[8px] font-black ${sizeMatch.matched ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                        {sizeMatch.matched ? "Sesuai" : `${sizeMatch.matchedCount}/${sizeMatch.total} sesuai`}
                      </span>}
                    </div>
                    {sizeMatch ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_12px] gap-1.5 px-2 text-[7px] font-bold uppercase tracking-wide text-slate-500 sm:text-[8px]">
                          <span>Komponen</span><span>Rencana</span><span>Aktual</span><span />
                        </div>
                        {sizeMatch.comparisons.map((item) => (
                          <div key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-1.5 rounded-md border border-slate-700/70 bg-slate-950/30 px-2 py-1.5 text-[8px] sm:text-[9px]">
                            <span className="truncate text-slate-400">{item.label}</span>
                            <span className="font-semibold text-blue-300">{item.planned}</span>
                            <span className="font-semibold text-slate-100">{item.actual}</span>
                            <span aria-label={item.matched ? "Sesuai" : "Berbeda"} className={item.matched ? "text-emerald-300" : "text-amber-300"}>{item.matched ? "✓" : "!"}</span>
                          </div>
                        ))}
                        <p className="text-[8px] text-slate-500">Urutan nilai: rencana → aktual. Rentang, misalnya 2-3, cocok dengan aktual 2 atau 3.</p>
                      </div>
                    ) : (
                      <p className="text-[9px] text-slate-400">Data Post-Op tersimpan. Belum ada komponen Pre-Op dan Post-Op yang dapat dibandingkan.</p>
                    )}
                  </section>
                )}
                <section className="rounded-md border border-slate-700 bg-[#0b1727] p-2.5 sm:rounded-lg sm:p-3"><h3 className="mb-2 text-xs font-black sm:mb-3 sm:text-sm">Quick Actions</h3><div className="space-y-1.5 sm:space-y-2">
                  {actionError && <p role="alert" className="text-xs text-red-300">{actionError}</p>}
                  {onOpenInTemplating && <ActionButton icon={ImageIcon} title={opening ? "Memuat gambar..." : "Buka di Templating"} subtitle="Gunakan foto aktif" accent="primary" disabled={!displayImage || opening} onClick={openActiveImage} />}
                  <ActionButton icon={ClipboardCheck} title={hasPostOp ? "Edit Data Post-Op" : "Input Data Post-Op"} subtitle="Tambahkan hasil post-operative" accent="success" onClick={() => onPostOp(caseData)} />
                  {onLoadAsLayer && displayImage && <ActionButton icon={Layers} title="Layer Perbandingan" subtitle="Tambahkan foto aktif sebagai overlay" onClick={() => { onLoadAsLayer(displayImage, `${caseData.patientName || "Kasus"} - Perbandingan`); onClose(); }} />}
                  <ActionButton icon={ImageIcon} title="Ekspor X-Ray (Gambar)" subtitle="Simpan sebagai PNG/JPG" onClick={exportXray} disabled={!shownImage || exporting} />
                  <ActionButton icon={FileText} title="Laporan Pre-Op (PDF)" subtitle="Generate laporan templating" onClick={() => { onPreOpReport(caseData); onClose(); }} />
                  <ActionButton icon={Download} title="Laporan Lengkap PDF" subtitle="Pre-Op, Post-Op, dan perbandingan" onClick={() => { onFullReport(caseData); onClose(); }} />
                  {onCompare && <ActionButton icon={BarChart2} title="Bandingkan Kasus" subtitle="Buka mode perbandingan" onClick={() => { onCompare(caseData); onClose(); }} />}
                  {onDelete && <ActionButton icon={Trash2} title="Hapus Kasus" subtitle="Kasus akan dipindahkan ke trash" accent="danger" onClick={() => { onDelete(caseData); onClose(); }} />}
                </div></section>
              </aside>
            </div>
          </div>

          <footer className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-[#0a1422] px-3 py-1.5 sm:px-4 sm:py-2"><strong className="text-[10px] sm:text-xs">ZakZav</strong><span className="hidden text-[9px] text-slate-500 sm:block">Plan Better. Treat Better.</span><button type="button" onClick={onClose} className="min-h-8 rounded-md border border-slate-700 bg-slate-800 px-4 text-[9px] font-black sm:min-h-9 sm:px-5 sm:text-[10px]">Tutup</button></footer>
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

function PatientCaseManagerContent({ isOpen, onClose, currentSession, onLoadAsLayer, onOpenInTemplating, onNavigate }) {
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
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState(null);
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
  const [fullReportCase, setFullReportCase] = useState(null);
  const [importMsg, setImportMsg] = useState(""); // "ok:N" | "err:msg" | ""
  const backupInputRef = useRef(null);
  const hasCloud = Boolean(APPS_SCRIPT_URL);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) { setCloudError(""); setSyncOk(false); return; }
    const cached = loadCases();
    if (cached.length > 0) setCases(cached);
    if (!hasCloud) return;
    // Skip cloud fetch for 60s after a local edit to avoid overwriting unsaved changes
    if (Date.now() - lastLocalEditRef.current < 60_000) return;

    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const items = (await apiListCases()) || [];
        let merged = mergeCloudAndLocalCases(cached, items.map(mapCloudCase));
        const result = await syncPendingCases(merged, items);
        merged = result.cases;
        if (result.synced > 0) {
          const refreshed = (await apiListCases()) || [];
          merged = mergeCloudAndLocalCases(merged, refreshed.map(mapCloudCase));
        }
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

  // Unique procedure labels for filter dropdown
  const procOptions = Array.from(new Set(cases.map(c => (c.procedure || "").split("(")[0].trim()).filter(Boolean)));

  // Cases that lack post-op data, grouped by days since templating
  const incompleteCases = cases.filter(c => !c.actualImplantLabel && !c.actualSizeNum);
  const pendingCloudCases = cases.filter((item) => !item._cloud);
  const incompleteSince7d = incompleteCases.filter(c => {
    const d = (Date.now() - new Date(c.savedAt).getTime()) / 86400000;
    return d >= 7;
  });

  const filtered = cases
    .filter((c) => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        c.patientName?.toLowerCase().includes(q) ||
        c.procedure?.toLowerCase().includes(q) ||
        c.imageName?.toLowerCase().includes(q);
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

      const caseData = {
        id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        patientName: formData.patientName || "Tanpa Nama",
        procedure: formData.procedure || "",
        notes: formData.notes || "",
        imageName: currentSession?.imageName || "",
        measurementCount: currentSession?.measurementCount || 0,
        templateCount: currentSession?.templateCount || 0,
        hkaSummary: (currentSession?.hkaSummary || []).slice(0, 4),
        implantLabel,
        preOpSizeNum,
        preOpComponents: buildPreOpComponents(formData.preOpSizes),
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
          const result = await apiCreateCase({
            ...caseData,
            snapshotDataUrl: snapshot,
            cupAssessmentJson: caseData.cupAssessment ? JSON.stringify(caseData.cupAssessment) : "",
            postOpPhotosJson: "[]",
            prePhotosJson: "[]",
          });
          caseData.snapshotUrl = result.snapshotUrl || null;
          caseData.snapshot = caseData.snapshotUrl || snapshot;
          caseData._cloud = true;
          setSyncOk(true);
          setTimeout(() => setSyncOk(false), 3000);
        } catch (err) {
          setCloudError(err.message || "Gagal menyimpan ke cloud, tersimpan lokal.");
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

  const handleDelete = useCallback(
    async (id) => {
      setSyncing(true);
      setCloudError("");
      const targetCase = cases.find((c) => c.id === id);
      if (hasCloud && targetCase?._cloud) {
        try {
          await apiDeleteCase(id);
        } catch (err) {
          setCloudError(err.message || "Gagal menghapus dari cloud.");
          setSyncing(false);
          return;
        }
      }
      const updated = cases.filter((c) => c.id !== id);
      setCases(updated);
      saveCases(updated);
      if (selectedCaseId === id) setSelectedCaseId(null);
      setSyncing(false);
    },
    [cases, selectedCaseId, hasCloud],
  );

  const handleUpdate = useCallback(
    async (id, updatedFields) => {
      // Update local state immediately (optimistic)
      const updated = cases.map((c) =>
        c.id === id ? { ...c, ...updatedFields } : c
      );
      setCases(updated);
      saveCases(updated);
      setEditingCaseId(null);
      lastLocalEditRef.current = Date.now();

      // Sync to cloud if configured
      if (hasCloud) {
        try {
          const targetCase = updated.find((item) => item.id === id);
          if (targetCase?._cloud) {
            await apiUpdateCase(id, updatedFields);
          } else if (targetCase) {
            await apiCreateCase(buildCloudCreatePayload(targetCase));
            if (
              targetCase.operationDate || targetCase.actualImplantLabel ||
              targetCase.actualSizeNum != null || targetCase.postOpHka != null ||
              targetCase.postOpNotes || targetCase.postOpPhotos?.length ||
              targetCase.prePhotos?.length
            ) {
              await apiUpdateCase(id, buildCloudUpdatePayload(targetCase));
            }
            const cloudUpdated = updated.map((item) =>
              item.id === id ? { ...item, _cloud: true } : item
            );
            setCases(cloudUpdated);
            saveCases(cloudUpdated);
          }
          setSyncOk(true);
          setTimeout(() => setSyncOk(false), 2500);
        } catch (err) {
          setCloudError(`Gagal update cloud: ${err.message}`);
          setTimeout(() => setCloudError(""), 4000);
        }
      }
    },
    [cases, hasCloud],
  );

  const handlePrePhotosChange = useCallback(
    async (id, nextPrePhotos) => {
      // Optimistic local update — jangan simpan dataURL ke localStorage
      // (terlalu besar, bisa corrupt), hanya Drive URLs (http/https) yang
      // di-persist. In-memory tetap punya dataURL untuk tampil sesi ini.
      const updated = cases.map((c) => (c.id === id ? { ...c, prePhotos: nextPrePhotos } : c));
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
            item.id === id ? { ...item, prePhotos: savedPrePhotos, _cloud: true } : item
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

  function handleExportBackup() {
    const slim = cases.map(({ snapshot, ...rest }) => rest);
    const payload = { version: 1, exportedAt: new Date().toISOString(), cases: slim };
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
      if (!incoming) throw new Error("Format file tidak valid.");
      const existingIds = new Set(cases.map((c) => c.id));
      const seenIncomingIds = new Set();
      const newCases = incoming.filter((c) => {
        if (!c || typeof c !== "object" || !c.id || existingIds.has(c.id) || seenIncomingIds.has(c.id)) return false;
        seenIncomingIds.add(c.id);
        return true;
      });
      const merged = [...newCases, ...cases].slice(0, 200);
      setCases(merged);
      saveCases(merged);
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

  const handleRefresh = useCallback(() => {
    if (!hasCloud || loading) return;
    setLoading(true);
    setCloudError("");
    apiListCases()
      .then(async (items) => {
        const remoteItems = items || [];
        let merged = mergeCloudAndLocalCases(cases, remoteItems.map(mapCloudCase));
        const result = await syncPendingCases(merged, remoteItems);
        merged = result.cases;
        if (result.synced > 0) {
          const refreshed = (await apiListCases()) || [];
          merged = mergeCloudAndLocalCases(merged, refreshed.map(mapCloudCase));
        }
        setCases(merged);
        saveCases(merged);
        if (result.failures.length) {
          throw new Error(`${result.failures.length} kasus gagal disinkronkan: ${result.failures[0].error}`);
        }
        setSyncOk(true);
        setTimeout(() => setSyncOk(false), 2500);
      })
      .catch((error) => setCloudError(error.message || "Gagal memuat data dari cloud."))
      .finally(() => setLoading(false));
  }, [cases, hasCloud, loading]);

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
                <button type="button" aria-label="Compare" title="Compare" disabled={cases.length < 2} onClick={openCompareCases} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35 2xl:justify-start 2xl:px-3 2xl:text-xs"><ClipboardCheck size={17} />Compare</button>
                <button type="button" aria-label="Laporan" title="Laporan" disabled={!selectedCase && !cases[0]} onClick={() => setFullReportCase(selectedCase || cases[0])} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35 2xl:justify-start 2xl:px-3 2xl:text-xs"><FileText size={17} />Laporan</button>
                <button type="button" aria-label="Backup Data" title="Backup Data" onClick={() => setBackupDialogOpen(true)} className="flex min-h-11 items-center justify-center gap-3 rounded-lg px-0 text-[0] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white 2xl:justify-start 2xl:px-3 2xl:text-xs"><Settings size={17} />Backup Data</button>
              </nav>
              <div className="hidden border-t border-slate-800 p-4 2xl:block">
                <div className="flex items-center gap-2"><UserProfileBadge /><div className="min-w-0"><strong className="block truncate text-[11px] text-slate-200">zakzav</strong><small className="text-[9px] text-slate-500">Clinical workspace</small></div></div>
                <button type="button" onClick={onClose} className="mt-3 flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-[10px] font-semibold text-slate-500 hover:bg-slate-800 hover:text-slate-200"><LogOut size={15} />Kembali ke workspace</button>
              </div>
            </aside>
            <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            {/* header */}
            <div className="grid shrink-0 grid-cols-[36px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 border-b border-slate-700/80 bg-[#0b1627] px-3 py-2.5 sm:px-5 2xl:grid-cols-[36px_minmax(160px,1fr)_minmax(220px,360px)_auto]">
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
                      {incompleteCases.length} pending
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

              <div className="relative hidden min-w-0 w-full 2xl:block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari pasien, prosedur, atau tanggal..." className="h-11 w-full rounded-lg border border-slate-700 bg-[#07111e] pl-10 pr-12 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-500" />
                <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-slate-800 px-2 py-1 text-[9px] text-slate-400">⌘ K</kbd>
              </div>

              {/* Action group */}
              <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-1.5 2xl:col-span-1">
                {hasCloud && pendingCloudCases.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={loading || syncing}
                    className="flex min-h-9 items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 text-[9px] font-black text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-40"
                    title="Kirim semua kasus lokal yang tertunda ke Google Sheets"
                  >
                    {loading || syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>{pendingCloudCases.length} lokal</span>
                  </button>
                )}
                {/* Utility — hidden on mobile */}
                <div className="hidden sm:flex items-center gap-1">
                  <ThemeToggle />
                  {hasCloud && (
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={loading}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-purple-200 hover:bg-white/15 disabled:opacity-40 transition"
                      title="Sinkronkan kasus lokal lalu refresh dari cloud"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    disabled={cases.length === 0}
                    title="Backup semua kasus ke file JSON"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-purple-200 hover:bg-white/15 disabled:opacity-30 transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    title="Restore kasus dari file JSON"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-purple-200 hover:bg-white/15 transition"
                  >
                    <Upload className="h-3.5 w-3.5" />
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) { handleImportBackup(f); e.target.value = ""; }
                    }}
                  />
                </div>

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

                {/* Simpan — icon only on mobile, icon+text on desktop */}
                <button
                  type="button"
                  onClick={() => { setShowSaveForm(true); setCloudError(""); }}
                  disabled={syncing}
                  className="flex min-h-10 items-center gap-1 rounded-md bg-violet-600 px-3 py-2 text-white transition hover:bg-violet-500 disabled:opacity-50 sm:px-5"
                  title="Simpan kasus"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline text-[10px] font-black">Kasus Baru</span>
                </button>

                {/* Profile */}
                <UserProfileBadge className="ml-0.5" />

                {/* Close */}
                <button
                  type="button"
                  onClick={onClose}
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
                        {hasCloud && <button type="button" onClick={handleRefresh} disabled={loading} className="mt-1 text-[9px] font-black text-amber-300 underline disabled:opacity-40">Coba lagi</button>}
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
              <div className="relative 2xl:hidden">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari pasien, prosedur, atau gambar..."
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
                              onSelect={(c) => setSelectedCaseId(c.id === selectedCaseId ? null : c.id)}
                              onDelete={(id) => setDeleteTarget(cases.find(c => c.id === id) || null)}
                              selected={c.id === selectedCaseId}
                              onUpdateSnapshot={(id, dataUrl) => {
                                setCases(prev => {
                                  const updated = prev.map(x => x.id === id ? { ...x, snapshot: dataUrl } : x);
                                  saveCases(updated);
                                  return updated;
                                });
                              }}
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
          onPostOp={(c) => { setPostOpCase(c); }}
          onLoadAsLayer={onLoadAsLayer}
          onOpenInTemplating={onOpenInTemplating}
          onPreOpReport={(c) => setPreOpReportCase(c)}
          onFullReport={(c) => setFullReportCase(c)}
          onCompare={(c) => setCompareCases([c])}
          onDelete={(c) => setDeleteTarget(c)}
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
          onKeyDown={(event) => { if (event.key === "Escape") setBackupDialogOpen(false); }}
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
                <p className="mt-1 text-[11px] text-slate-400">{cases.length} kasus tersimpan. Pulihkan JSON akan menambahkan kasus baru tanpa menimpa ID yang sudah ada.</p>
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
        onConfirm={() => { handleDelete(deleteTarget.id); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
      {showSaveForm && (
        <SaveForm
          currentSession={currentSession}
          cases={cases}
          onSave={handleSave}
          onCancel={() => setShowSaveForm(false)}
        />
      )}
      <AnimatePresence>
        {lightboxSrc && (
          <ImagePreviewLightbox
            src={lightboxSrc}
            patientName={lightboxName}
            onClose={() => { setLightboxSrc(null); setLightboxName(null); setLightboxCaseId(null); }}
            onReplaceSnapshot={(dataUrl) => {
              if (!lightboxCaseId) return;
              setCases(prev => {
                const updated = prev.map(c => c.id === lightboxCaseId ? { ...c, snapshot: dataUrl } : c);
                saveCases(updated);
                return updated;
              });
              setLightboxSrc(dataUrl);
            }}
          />
        )}
      </AnimatePresence>
      <SyncingToast syncing={syncing} />
    </>
  );
}

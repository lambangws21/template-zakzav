"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, ClipboardCheck, Save, Loader2, CheckCircle2,
  Ruler, Calendar, FileText, ArrowRight, Lock, Pencil,
  Camera, ImagePlus, Trash2, ZoomIn, Minus,
} from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT } from "@/lib/googleSheetImageUtils";
import { accuracyToneClasses, classifyImplantAccuracy } from "@/lib/implantAccuracy";
import { compareActualToSelection, getPrimarySizeSelection, parseSizeSelection } from "@/lib/preOpSizing.mjs";
import RichTextEditor from "./RichTextEditor";
import { readCaseDraft, removeCaseDraft, saveCaseDraft } from "@/lib/xray/caseWorkspaceStorage";

const APPS_SCRIPT_URL = DEFAULT_GOOGLE_SHEET_IMAGE_ENDPOINT;

async function apiUpdateCase(id, data) {
  const res = await authenticatedFetch("/api/google-sheet-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: APPS_SCRIPT_URL, action: "update_patient_case", id, data }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal menyimpan data post-op.");
  }
  return json.remote;
}

async function apiCreateCase(data) {
  const res = await authenticatedFetch("/api/google-sheet-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: APPS_SCRIPT_URL, action: "create_patient_case", data }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok || !json?.remote?.ok) {
    throw new Error(json?.remote?.error || json?.error || "Gagal membuat kasus di cloud.");
  }
  return json.remote;
}

// ─── Procedure detection ───────────────────────────────────────────────────────

function detectProcedure(procedureStr) {
  const p = String(procedureStr || "").toLowerCase();
  if (p.includes("uka") || p.includes("unicompartmental")) return "uka";
  if (p.includes("revision")) return "revision";
  if (p.includes("hemi")) return "hemi";
  if ((p.includes("tha") || p.includes("thr") || p.includes("hip")) && !p.includes("knee")) return "tha";
  if (p.includes("tka") || p.includes("tkr") || p.includes("knee")) return "tka";
  return "general";
}

// ─── Per-procedure template config ────────────────────────────────────────────

const PROC_CONFIG = {
  tka: {
    name: "Total Knee Arthroplasty",
    badge: "TKA/TKR",
    color: "blue",
    primary: { key: "femoral", label: "Femoral Component", unit: "size", hint: "Ukuran 1–8" },
    extras: [
      { key: "tibial",  label: "Tibial Component", unit: "size", hint: "Ukuran 1–8" },
      { key: "insert",  label: "Insert PE",         unit: "mm",   hint: "9 / 10 / 12 / 14 mm" },
      { key: "stem",    label: "Stem",              unit: "size", hint: "—", optional: true },
      { key: "patella", label: "Patella (opsional)", unit: "mm",  hint: "—", optional: true },
    ],
    hkaNote: "Koreksi varus/valgus post-TKA",
  },
  tha: {
    name: "Total Hip Arthroplasty",
    badge: "THA/THR",
    color: "purple",
    primary: { key: "cup", label: "Asetabular Cup", unit: "mm", hint: "44–66 mm" },
    extras: [
      { key: "head", label: "Femoral Head", unit: "mm",   hint: "22 / 28 / 32 / 36 mm" },
      { key: "stem", label: "Stem",         unit: "size", hint: "Ukuran 1–8" },
    ],
    hkaNote: "Offset / leg length discrepancy (opsional)",
  },
  hemi: {
    name: "Hemiarthroplasty",
    badge: "Hemi",
    color: "teal",
    primary: { key: "head", label: "Bipolar Head", unit: "mm", hint: "36 / 40 / 44 / 48 mm" },
    extras: [
      { key: "stem", label: "Stem", unit: "size", hint: "Ukuran 1–8" },
    ],
    hkaNote: "Opsional",
  },
  uka: {
    name: "Unicompartmental Knee (UKA)",
    badge: "UKA",
    color: "emerald",
    primary: { key: "femoral", label: "Femoral UKA", unit: "size", hint: "1 = A, 2 = B, 3 = C, 4 = D" },
    extras: [
      { key: "tibial", label: "Tibial UKA", unit: "size", hint: "1 = A, 2 = B, 3 = C" },
      { key: "stem",   label: "Stem",       unit: "size", hint: "—", optional: true },
    ],
    hkaNote: "Koreksi kompartemen medial/lateral",
  },
  revision: {
    name: "Revision Arthroplasty",
    badge: "Revision",
    color: "orange",
    primary: { key: "primary", label: "Komponen Primer", unit: "size", hint: "Ukuran" },
    extras: [
      { key: "augment", label: "Augment/Sleeve", unit: "size", hint: "Jika ada" },
      { key: "stem_ext", label: "Stem Extension", unit: "mm", hint: "Panjang mm", optional: true },
    ],
    hkaNote: "Koreksi deformitas",
  },
  general: {
    name: "Prosedur",
    badge: "Umum",
    color: "slate",
    primary: { key: "primary", label: "Ukuran Implan", unit: "size", hint: "Angka ukuran" },
    extras: [],
    hkaNote: "Opsional",
  },
};

const COLOR_MAP = {
  blue:    { badge: "bg-blue-100 text-blue-700",    border: "border-blue-200", ring: "focus:ring-blue-100 focus:border-blue-400",    bg: "bg-blue-50"    },
  purple:  { badge: "bg-purple-100 text-purple-700", border: "border-purple-200", ring: "focus:ring-purple-100 focus:border-purple-400", bg: "bg-purple-50" },
  teal:    { badge: "bg-teal-100 text-teal-700",    border: "border-teal-200",  ring: "focus:ring-teal-100 focus:border-teal-400",    bg: "bg-teal-50"    },
  emerald: { badge: "bg-emerald-100 text-emerald-700", border: "border-emerald-200", ring: "focus:ring-emerald-100 focus:border-emerald-400", bg: "bg-emerald-50" },
  orange:  { badge: "bg-orange-100 text-orange-700", border: "border-orange-200", ring: "focus:ring-orange-100 focus:border-orange-400", bg: "bg-orange-50" },
  slate:   { badge: "bg-slate-100 text-slate-700",  border: "border-slate-200",  ring: "focus:ring-slate-100 focus:border-slate-400",  bg: "bg-slate-50"   },
};

// Extract size number from label string
function extractNum(label) {
  const m = String(label || "").match(/\b(\d{1,3}(?:\.\d+)?)\b/);
  return m ? parseFloat(m[1]) : "";
}

// ─── Size Input Field ─────────────────────────────────────────────────────────

function SizeField({ label, ariaLabel, unit, hint, value, onChange, isPreOp, colorKey, optional }) {
  const cls = COLOR_MAP[colorKey] || COLOR_MAP.slate;
  return (
    <label className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-slate-500">
        <Ruler className={`h-2.5 w-2.5 ${isPreOp ? "text-blue-400" : "text-emerald-500"}`} />
        {label} {unit && unit !== "size" && <span className="font-normal normal-case text-slate-400">({unit})</span>}
        {optional && <span className="font-normal normal-case italic text-slate-400">– opsional</span>}
      </span>
      <input
        type={unit === "size" ? "text" : "number"}
        step={unit === "size" ? undefined : "0.5"}
        min={unit === "size" ? undefined : "0"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hint}
        aria-label={ariaLabel}
        className={`min-h-10 w-full rounded-xl border px-2.5 py-1.5 text-base sm:text-xs text-slate-800 outline-none transition focus:ring-2 ${
          isPreOp
            ? `border-blue-200 bg-blue-50/60 focus:ring-blue-100 focus:border-blue-400`
            : `${cls.border} ${cls.bg} ${cls.ring}`
        }`}
      />
    </label>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

function getInitialOperationDate(patientCase) {
  const savedDate = String(patientCase.operationDate || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(savedDate)) return savedDate;
  if (patientCase.postOpUpdatedAt || patientCase.actualImplantLabel ||
      patientCase.actualSizeNum != null || patientCase.postOpHka != null ||
      patientCase.postOpNotes || patientCase.postOpPhotos?.length) return "";

  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

export default function PostOpDataModal({ isOpen, onClose, onMinimize, patientCase, onSaved }) {
  const procType = useMemo(() => detectProcedure(patientCase?.procedure), [patientCase?.procedure]);
  const config = PROC_CONFIG[procType] || PROC_CONFIG.general;
  const cls = COLOR_MAP[config.color] || COLOR_MAP.slate;

  // Primary sizes
  const [actualPrimary, setActualPrimary] = useState("");
  const [preOpPrimary, setPreOpPrimary]   = useState("");
  // Extra component sizes: { key: value }
  const [extras, setExtras] = useState({});
  // Common fields
  const [operationDate, setOperationDate] = useState("");
  const [postOpHka, setPostOpHka]         = useState("");
  const [postOpNotes, setPostOpNotes]     = useState("");
  const [saving, setSaving]   = useState(false);
  const [done, setDone]       = useState(false);
  const [error, setError]     = useState("");
  const [postOpPhotos, setPostOpPhotos] = useState([]); // array of dataURL strings
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [draftCaseId, setDraftCaseId] = useState(null);
  const [draftStatus, setDraftStatus] = useState("");
  const draftBaseline = useRef("");
  const draftWrites = useRef(Promise.resolve());
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  useEffect(() => {
    setDraftCaseId(null);
    setDraftStatus("");
    if (!patientCase) return;
    let cancelled = false;
    setLightboxPhoto(null);
    setDone(false);
    setError("");

    const plannedPrimary = getPrimarySizeSelection(patientCase);
    setPreOpPrimary(plannedPrimary?.label || String(extractNum(patientCase.implantLabel) || ""));
    // Pre-fill extras from existing actualImplantLabel (best-effort parsing)
    const prefillExtras = {};
    const actualParts = String(patientCase.actualImplantLabel || "").split(" · ");
    config.extras.forEach((ex) => {
      const match = actualParts.find((p) =>
        p.toLowerCase().startsWith(ex.label.toLowerCase() + ":")
      );
      if (match) {
        const num = match.match(/:\s*([\d.]+)/);
        if (num) prefillExtras[ex.key] = num[1];
      }
    });
    const initial = {
      operationDate: getInitialOperationDate(patientCase),
      postOpHka: patientCase.postOpHka != null ? String(patientCase.postOpHka) : "",
      postOpNotes: patientCase.postOpNotes || "",
      postOpPhotos: patientCase.postOpPhotos || [],
      actualPrimary: patientCase.actualSizeNum != null ? String(patientCase.actualSizeNum) : "",
      extras: prefillExtras,
    };
    function applyDraft(draft, status) {
      if (cancelled) return;
      const fields = draft || initial;
      draftBaseline.current = JSON.stringify(fields);
      setOperationDate(fields.operationDate);
      setPostOpHka(fields.postOpHka);
      setPostOpNotes(fields.postOpNotes);
      setPostOpPhotos(fields.postOpPhotos);
      setActualPrimary(fields.actualPrimary);
      setExtras(fields.extras);
      setDraftStatus(status);
      setDraftCaseId(patientCase.id);
    }
    draftWrites.current.then(() => readCaseDraft(patientCase.id))
      .then((draft) => applyDraft(draft, draft ? "Draf dari perangkat ini dipulihkan." : ""))
      .catch(() => applyDraft(null, "Draf di perangkat ini belum dapat dimuat."));
    return () => { cancelled = true; };
  }, [patientCase, config]);

  useEffect(() => {
    if (!patientCase || draftCaseId !== patientCase.id || done) return;
    const fields = { operationDate, postOpHka, postOpNotes, postOpPhotos, actualPrimary, extras };
    const next = JSON.stringify(fields);
    if (next === draftBaseline.current) return;
    draftBaseline.current = next;
    let current = true;
    const write = draftWrites.current.then(() => saveCaseDraft(patientCase.id, fields));
    draftWrites.current = write.catch(() => {});
    write.then(() => {
      if (current) setDraftStatus("Draf tersimpan di perangkat ini.");
    }).catch(() => {
      if (current) setDraftStatus("Draf belum tersimpan. Periksa penyimpanan perangkat.");
    });
    return () => { current = false; };
  }, [patientCase, draftCaseId, done, operationDate, postOpHka, postOpNotes, postOpPhotos, actualPrimary, extras]);

  useEffect(() => {
    if (isOpen) dialogRef.current?.focus({ preventScroll: true });
  }, [isOpen]);

  const setExtra = (key, val) => setExtras((prev) => ({ ...prev, [key]: val }));

  const readFileAsDataUrl = useCallback((file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  }), []);

  // Kompres ke maks 1024px dan JPEG 78% — dari ~2MB jadi ~150-300KB
  const compressImage = useCallback((dataUrl) => new Promise((resolve) => {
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
    img.onerror = () => resolve(dataUrl); // fallback ke asli jika gagal
    img.src = dataUrl;
  }), []);

  const handlePhotoFiles = useCallback(async (files) => {
    const valid = Array.from(files).filter(f => f.type.startsWith("image/")).slice(0, 10);
    const results = await Promise.all(
      valid.map(async (f) => compressImage(await readFileAsDataUrl(f)))
    );
    setPostOpPhotos(prev => [...prev, ...results].slice(0, 10));
  }, [readFileAsDataUrl, compressImage]);

  const removePhoto = useCallback((idx) => {
    setPostOpPhotos(prev => prev.filter((_, i) => i !== idx));
  }, []);

  // Parse pre-op reference values for extras from structured implantLabel
  const preOpExtras = useMemo(() => {
    const result = {};
    const structured = patientCase?.preOpComponents || {};
    const parts = String(patientCase?.implantLabel || "").split(" · ");
    config.extras.forEach((ex) => {
      if (structured[ex.key] != null && String(structured[ex.key]).trim()) {
        result[ex.key] = String(structured[ex.key]).trim();
        return;
      }
      const match = parts.find((p) =>
        p.toLowerCase().startsWith(ex.label.toLowerCase() + ":")
      );
      if (match) {
        result[ex.key] = match.slice(match.indexOf(":") + 1).trim().replace(/\s*(mm|size)$/i, "");
      }
    });
    return result;
  }, [patientCase?.implantLabel, patientCase?.preOpComponents, config.extras]);

  // Build label string from all components
  const buildActualLabel = () => {
    const parts = [];
    if (actualPrimary !== "") {
      parts.push(`${config.primary.label}: ${actualPrimary}${config.primary.unit !== "size" ? ` ${config.primary.unit}` : ""}`);
    }
    config.extras.forEach(({ key, label, unit }) => {
      if (extras[key] !== undefined && extras[key] !== "") {
        parts.push(`${label}: ${extras[key]}${unit !== "size" ? ` ${unit}` : ""}`);
      }
    });
    return parts.join(" · ");
  };

  // Accuracy diff
  const primarySelection = getPrimarySizeSelection({
    ...patientCase,
    preOpComponents: {
      ...(patientCase?.preOpComponents || {}),
      ...(preOpPrimary ? { [config.primary.key]: preOpPrimary } : {}),
    },
  });
  const storedPrimarySelection = getPrimarySizeSelection(patientCase);
  const primaryComparison = actualPrimary !== ""
    ? compareActualToSelection(primarySelection, actualPrimary)
    : null;
  const primaryDiff = primaryComparison?.diff ?? null;
  const primaryMatches = primaryComparison?.inRange || (primaryDiff === 0);

  const getPreOpPayload = () => {
    const preOpComponents = { ...(patientCase?.preOpComponents || {}) };
    if (preOpPrimary.trim()) preOpComponents[config.primary.key] = preOpPrimary.trim();
    const parsedPreOp = parseSizeSelection(preOpPrimary);
    return {
      preOpComponents,
      preOpSizeNum: parsedPreOp?.kind === "single" ? parsedPreOp.value : null,
    };
  };

  const handleSave = async () => {
    if (draftCaseId !== patientCase.id || saving) return;
    if (actualPrimary === "" && !buildActualLabel()) {
      setError("Isi minimal ukuran implan actual.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const preOpPayload = getPreOpPayload();
      if (!patientCase._cloud) {
        await apiCreateCase({
          ...patientCase,
          snapshot: undefined,
          snapshotDataUrl:
            typeof patientCase.snapshot === "string" && patientCase.snapshot.startsWith("data:")
              ? patientCase.snapshot
              : "",
          hkaSummaryJson: JSON.stringify(patientCase.hkaSummary || []),
          preOpComponentsJson: JSON.stringify(preOpPayload.preOpComponents),
          cupAssessmentJson: patientCase.cupAssessment ? JSON.stringify(patientCase.cupAssessment) : "",
          postOpPhotosJson: JSON.stringify(patientCase.postOpPhotos || []),
        });
      }
      const remote = await apiUpdateCase(patientCase.id, {
        preOpComponentsJson: JSON.stringify(preOpPayload.preOpComponents),
        operationDate: operationDate || "",
        actualImplantLabel: buildActualLabel(),
        actualSizeNum: actualPrimary !== "" && Number.isFinite(Number(actualPrimary)) ? Number(actualPrimary) : null,
        ...preOpPayload,
        postOpHka: postOpHka !== "" ? Number(postOpHka) : null,
        postOpNotes: postOpNotes.trim(),
        postOpPhotos,
      });
      // Gunakan Drive URLs dari response jika tersedia, fallback ke dataURLs lokal
      let savedPhotos = postOpPhotos;
      if (remote?.postOpPhotosJson) {
        try { savedPhotos = JSON.parse(remote.postOpPhotosJson); } catch (_) {}
      }
      const clearDraft = draftWrites.current.then(() => removeCaseDraft(patientCase.id));
      draftWrites.current = clearDraft.catch(() => {});
      await draftWrites.current;
      setDone(true);
      if (onSaved) onSaved(patientCase.id, {
        preOpComponents: preOpPayload.preOpComponents,
        operationDate: operationDate || "",
        actualImplantLabel: buildActualLabel(),
        actualSizeNum: actualPrimary !== "" && Number.isFinite(Number(actualPrimary)) ? Number(actualPrimary) : null,
        ...preOpPayload,
        postOpHka: postOpHka !== "" ? Number(postOpHka) : null,
        postOpNotes: postOpNotes.trim(),
        postOpPhotos: savedPhotos,
        postOpUpdatedAt: remote?.postOpUpdatedAt || new Date().toISOString(),
        postOpPhotosUpdatedAt: remote?.postOpPhotosUpdatedAt ||
          (JSON.stringify(postOpPhotos) !== JSON.stringify(patientCase.postOpPhotos || [])
            ? new Date().toISOString() : patientCase.postOpPhotosUpdatedAt),
        _cloud: true,
      });
    } catch (err) {
      setError(err.message || "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === "undefined" || !patientCase) return null;

  const lightboxContent = lightboxPhoto && (
    <motion.div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setLightboxPhoto(null)}
    >
      <motion.div
        className="relative max-h-full max-w-full overflow-hidden rounded-3xl"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <img src={lightboxPhoto} alt="Foto Post-Op diperbesar" className="max-h-[85dvh] max-w-full rounded-3xl object-contain" />
        <button type="button" onClick={() => setLightboxPhoto(null)} aria-label="Tutup pratinjau Post-Op"
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80">
          <X className="h-4 w-4" />
        </button>
      </motion.div>
    </motion.div>
  );

  const content = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[220] flex items-end justify-center bg-slate-950/50 p-2 pb-[calc(env(safe-area-inset-bottom)+8px)] backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => { if (!saving && e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="post-op-form-title"
            aria-busy={saving}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              if (lightboxPhoto) setLightboxPhoto(null);
              else if (!saving) onClose();
            }}
            data-glass-tone="light"
            className="glass-panel w-full max-w-[min(100%,480px)] overflow-hidden rounded-t-[28px] rounded-b-[28px] border border-white/60 bg-[#f8fafc] shadow-[0_30px_80px_rgba(0,0,0,0.35)] sm:rounded-[28px]"
            initial={{ y: 60, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 40, scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
          >
            {/* Header */}
            <div className="flex items-center gap-3 bg-[#0f172a] px-5 py-4">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${cls.badge.replace("text-", "bg-").split(" ")[0].replace("bg-", "bg-").replace("100", "600")}`}
                style={{ backgroundColor: config.color === "blue" ? "#2563eb" : config.color === "purple" ? "#9333ea" : config.color === "teal" ? "#0d9488" : config.color === "emerald" ? "#059669" : config.color === "orange" ? "#ea580c" : "#475569" }}>
                <ClipboardCheck className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 id="post-op-form-title" className="text-sm font-black text-white">Data Post-Op</h2>
                  <span className={`rounded-full px-2 py-0.5 text-[8px] font-black ${cls.badge}`}>
                    {config.badge}
                  </span>
                </div>
                <p className="truncate text-[10px] text-slate-400">{patientCase.patientName}</p>
              </div>
              {onMinimize && (
                <button type="button" onClick={onMinimize} disabled={saving}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20"
                  aria-label="Minimalkan formulir Post-Op">
                  <Minus className="h-4 w-4" />
                </button>
              )}
              <button type="button" onClick={onClose} disabled={saving} aria-label="Tutup formulir Post-Op"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Pre-op reference bar */}
            {patientCase.implantLabel && (
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Pre-Op:</span>
                <span className="truncate text-[10px] text-slate-600">{patientCase.implantLabel}</span>
              </div>
            )}

            {/* Form */}
            <div className="relative max-h-[68dvh] overflow-y-auto">
              {/* Saving skeleton overlay */}
              {saving && (
                <div className="absolute inset-0 z-10 flex flex-col gap-3 bg-white/88 px-5 py-5 backdrop-blur-[2px]">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-500 shrink-0" />
                    <span className="text-xs font-black text-slate-600">Menyimpan data post-op...</span>
                  </div>
                  <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" style={{ animationDelay: `${i * 80}ms` }} />
                  ))}
                </div>
              )}
              <div className="space-y-4 px-5 py-4">

                {draftCaseId !== patientCase.id ? (
                  <p role="status" className="text-xs font-semibold text-slate-600">Memuat formulir Post-Op…</p>
                ) : done ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center gap-3 py-8 text-center"
                  >
                    <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                    <p className="text-sm font-black text-slate-800">Data Post-Op Tersimpan!</p>
                    <p className="text-[10px] text-slate-500">Data masuk ke analitik akurasi templating</p>
                    <button type="button" onClick={onClose}
                      className="mt-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-xs font-black text-white">
                      Tutup
                    </button>
                  </motion.div>
                ) : (
                  <>
                    {draftStatus && <p role="status" className="text-xs text-slate-600">{draftStatus}</p>}
                    <label className="flex flex-col gap-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        Tanggal operasi
                      </span>
                      <input
                        type="date"
                        value={operationDate}
                        onChange={(event) => setOperationDate(event.target.value)}
                        className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-800 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                      />
                    </label>

                    <div className="space-y-2 rounded-2xl border border-teal-200 bg-teal-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-teal-700">
                          <Camera className="h-3 w-3" />
                          Foto Post-Op
                          <span className="font-normal normal-case text-teal-500">({postOpPhotos.length}/10)</span>
                        </span>
                        <div className="flex gap-1.5">
                          <button type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="flex items-center gap-1 rounded-xl border border-teal-200 bg-white px-2.5 py-1.5 text-[9px] font-black text-teal-700 hover:bg-teal-50">
                            <Camera className="h-3 w-3" /> Kamera
                          </button>
                          <button type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center gap-1 rounded-xl border border-teal-200 bg-white px-2.5 py-1.5 text-[9px] font-black text-teal-700 hover:bg-teal-50">
                            <ImagePlus className="h-3 w-3" /> Galeri
                          </button>
                        </div>
                      </div>
                      <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden"
                        onChange={(e) => { handlePhotoFiles(e.target.files); e.target.value = ""; }} />
                      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
                        onChange={(e) => { handlePhotoFiles(e.target.files); e.target.value = ""; }} />
                      {postOpPhotos.length > 0 ? (
                        <div className="grid grid-cols-3 gap-1.5 min-[420px]:grid-cols-4">
                          {postOpPhotos.map((src, idx) => (
                            <div key={idx} className="group relative aspect-square overflow-hidden rounded-xl border border-teal-200 bg-white">
                              <img src={src} alt={`foto-${idx + 1}`} className="h-full w-full object-cover" />
                              <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/40 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                                <button type="button" onClick={() => setLightboxPhoto(src)}
                                  aria-label={`Perbesar foto Post-Op ${idx + 1}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-700 sm:h-6 sm:w-6">
                                  <ZoomIn className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                </button>
                                <button type="button" onClick={() => removePhoto(idx)}
                                  aria-label={`Hapus foto Post-Op ${idx + 1}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-red-500/90 text-white sm:h-6 sm:w-6">
                                  <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                          {postOpPhotos.length < 10 && (
                            <button type="button" onClick={() => fileInputRef.current?.click()}
                              className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-teal-200 bg-white text-teal-400 hover:bg-teal-50">
                              <ImagePlus className="h-4 w-4" />
                              <span className="text-[7px] font-bold">Tambah</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <button type="button" onClick={() => fileInputRef.current?.click()}
                          className="flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-teal-200 bg-white py-4 text-teal-400 hover:bg-teal-50">
                          <ImagePlus className="h-7 w-7" />
                          <span className="text-[9px] font-bold">Tambahkan foto Post-Op</span>
                        </button>
                      )}
                    </div>

                    {/* ── Implant section ── */}
                    <div className={`space-y-3 rounded-2xl border ${cls.border} ${cls.bg} p-4`}>
                      <p className="text-[9px] font-black uppercase tracking-widest"
                        style={{ color: config.color === "blue" ? "#1d4ed8" : config.color === "purple" ? "#7e22ce" : config.color === "teal" ? "#0f766e" : config.color === "emerald" ? "#047857" : config.color === "orange" ? "#c2410c" : "#334155" }}>
                        {config.name} — Actual vs Rencana Pre-Op
                      </p>

                      {/* Primary component: Pre-Op LOCKED reference | Actual editable */}
                      <div className="grid grid-cols-2 gap-2">
                        {/* Pre-op — locked from case record */}
                        <div className="flex flex-col gap-0.5">
                          <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-slate-500">
                            <Lock className="h-2.5 w-2.5 text-slate-400" />
                            {config.primary.label} Pre-Op
                          </span>
                          {storedPrimarySelection ? (
                            <div className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5">
                              <span className="text-sm font-black text-blue-700">{storedPrimarySelection.label}</span>
                              {config.primary.unit !== "size" && (
                                <span className="text-[9px] text-blue-400">{config.primary.unit}</span>
                              )}
                              <span className="ml-auto text-[8px] italic text-slate-400">rekam pre-op</span>
                            </div>
                          ) : (
                            <SizeField
                              label=""
                              unit={config.primary.unit}
                              hint={config.primary.hint}
                              value={preOpPrimary}
                              onChange={setPreOpPrimary}
                              isPreOp={true}
                              colorKey={config.color}
                            />
                          )}
                        </div>
                        {/* Actual — editable */}
                        <div className="flex flex-col gap-0.5">
                          <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-slate-500">
                            <Pencil className="h-2.5 w-2.5 text-emerald-500" />
                            {config.primary.label} Actual
                          </span>
                          <SizeField
                            label=""
                            ariaLabel={`Ukuran aktual ${config.primary.label}`}
                            unit={config.primary.unit}
                            hint={config.primary.hint}
                            value={actualPrimary}
                            onChange={setActualPrimary}
                            isPreOp={false}
                            colorKey={config.color}
                          />
                        </div>
                      </div>

                      {/* Accuracy badge */}
                      <AnimatePresence>
                        {primaryDiff !== null && primarySelection && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[10px] font-black ${primaryMatches ? "bg-emerald-50 text-emerald-700" : accuracyToneClasses(primaryDiff)}`}
                          >
                            {primaryMatches ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <ArrowRight className="h-3 w-3 shrink-0" />}
                            {primaryComparison?.inRange
                              ? `Sesuai rencana — aktual ${actualPrimary} berada dalam rentang ${primarySelection.label}`
                              : primaryDiff === 0
                                ? "Sesuai rencana — ukuran aktual sama"
                                : `Tidak sesuai — selisih ${primaryDiff > 0 ? "+" : ""}${primaryDiff.toFixed(1)} ${config.primary.unit}`}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Extra components */}
                      {config.extras.length > 0 && (
                        <div className={`grid gap-2 ${config.extras.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                          {config.extras.map((ex) => (
                            <div key={ex.key} className="flex flex-col gap-0.5">
                              <SizeField
                                label={ex.label}
                                unit={ex.unit}
                                hint={ex.hint}
                                value={extras[ex.key] ?? ""}
                                onChange={(v) => setExtra(ex.key, v)}
                                isPreOp={false}
                                colorKey={config.color}
                                optional={ex.optional}
                              />
                              {preOpExtras[ex.key] && (
                                <span className="flex items-center gap-0.5 pl-0.5 text-[8px] italic text-blue-400">
                                  <Lock className="h-2 w-2" />
                                  pre-op: {preOpExtras[ex.key]}{ex.unit !== "size" ? ` ${ex.unit}` : ""}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* HKA Post-Op */}
                    <label className="flex flex-col gap-1">
                      <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                        HKA Post-Op (°) — {config.hkaNote}
                      </span>
                      <input type="number" step="0.1" value={postOpHka} onChange={(e) => setPostOpHka(e.target.value)}
                        placeholder="Cth: 1.5"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-100" />
                    </label>

                    {/* Catatan */}
                    <label className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-3 w-3 text-slate-400" />
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Catatan Post-Op</span>
                      </div>
                      <RichTextEditor value={postOpNotes} onChange={setPostOpNotes}
                        placeholder="Temuan intraoperatif, alasan perubahan ukuran, dll..."
                        minHeightClass="min-h-[56px]" />
                    </label>

                    {error && (
                      <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[10px] text-red-600">{error}</p>
                    )}

                    <div className="flex gap-2 pb-1">
                      <button type="button" onClick={handleSave} disabled={saving}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-black text-white shadow-[0_3px_10px_rgba(5,150,105,0.3)] disabled:opacity-50">
                        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        {saving ? "Menyimpan..." : "Simpan Data Post-Op"}
                      </button>
                      <button type="button" onClick={onClose} disabled={saving}
                        className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-500">
                        Batal
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {createPortal(content, document.body)}
      <AnimatePresence>
        {lightboxPhoto && createPortal(lightboxContent, document.body)}
      </AnimatePresence>
    </>
  );
}

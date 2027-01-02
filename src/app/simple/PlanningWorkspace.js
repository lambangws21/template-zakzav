"use client";

import { PRACTICE_IMAGES } from "@/lib/xray/practiceImages";
import dynamic from "next/dynamic";
import ResectionLayerDragButton from "./ResectionLayerDragButton";
import { BoneCuttingIcon, ResectionHatchIcon } from "@/components/coronalPlanner/CoronalPlannerLauncher";
import { leftCupPreset } from "@/lib/leftCupPreset";
import { getCatalogComponentSizes } from "@/lib/preOpSizing.mjs";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  Bone,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  ClipboardList,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Focus,
  FlipHorizontal2,
  Footprints,
  HandGrab,
  ImagePlus,
  Layers,
  Link2,
  ListOrdered,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Menu,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Move,
  PanelLeftClose,
  PanelRightClose,
  PanelRightOpen,
  PencilLine,
  Play,
  Plus,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Search,
  Settings2,
  SlidersHorizontal,
  Sun,
  Moon,
  Redo2,
  Replace,
  Target,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import {
  capturePlanningInitial,
  completePlanningStep,
  formatPlanningValue,
  getCompletedPlanningSteps,
  resolvePlanningRows,
  measurementPresentation,
  selectPlanningLogRows,
  planningMeasurementName,
  matchesPlanningMeasurement,
  isPlanningMeasurementSelected,
} from "@/lib/planningWorkspace";
import { isImplantLibraryItemVisible } from "@/lib/digitalTemplating/implantLibrary";
import { HIP_LEGEND_ITEMS } from "@/lib/xray/pelvicAnalysis";
import { isGroupablePlanningKey } from "@/lib/xray/planningGroups";
import styles from "./PlanningWorkspace.module.css";
import MobileTkaLandmarkGuide, { LandmarkPointReview } from "./MobileTkaLandmarkGuide";
import CanvasOverlapPicker from "./CanvasOverlapPicker";
import PlanningGroupLog from "./PlanningGroupLog";
import { GuideContent } from "@/components/LandmarkGuide";
import RichTextEditor from "@/components/RichTextEditor";

const KNEE_COMPONENTS = [
  {
    key: "femoral",
    label: "Femoral",
    icon: "/Zakzav_Implant_Icons_512/08_Femur_TKA_512.png",
  },
  {
    key: "tibial",
    label: "Tibia",
    icon: "/Zakzav_Implant_Icons_512/09_Tibia_TKA_512.png",
  },
];

const OVERLAP_LABELS = {
  line: "Garis",
  angle: "Sudut",
  circle: "Lingkaran",
  guide: "Panduan",
  layer: "Layer",
  intersection: "Sudut antargaris",
};

const MOBILE_TOOL_LABELS = {
  ruler: "Ruler",
  line: "Garis",
  angle: "Sudut",
  interline: "Sudut antargaris",
  circle: "Lingkaran",
  cupAssessment: "Penilaian cup",
  hallux: "Hallux Valgus",
};

const MOBILE_OBJECT_TOOLS = [
  ["rotate", "Putar objek"],
  ["size", "Ubah skala"],
  ["centerLock", null],
  ["cut", "Potong bebas / Warp"],
  ["text", "Tambah teks"],
  ["shapeSquare", "Persegi"],
  ["shapeTriangle", "Segitiga"],
  ["delete", "Hapus pilihan"],
];

const MEASUREMENT_MODE_COLORS = {
  length: "#06b6d4",
  radius: "#22c55e",
  diameter: "#f59e0b",
};

const ANALYSIS_GUIDE_SUMMARIES = {
  hka: {
    purpose: "Tandai pusat head femur, lutut, dan talus.",
    result: "Hasil: mTFA dan MAD",
  },
  jla: {
    purpose: "Tandai kondilus femur dan plateau tibia.",
    result: "Hasil: mLDFA, mMPTA, dan JLCA",
  },
  fta: {
    purpose: "Tandai sumbu anatomi femur dan tibia pada AP.",
    result: "Hasil: femorotibial angle",
  },
  "hallux-valgus": {
    purpose: "Tandai sumbu M1/M2, falang, rim M1, dan TMT I.",
    result: "Hasil: HVA, IMA, DMAA, HIA, TMT, dan target koreksi",
  },
  axis: {
    purpose: "Tandai kanal proksimal dan distal.",
    result: "Hasil: anatomical axis",
  },
  pelvic: {
    purpose: "Tandai 16 titik pelvis dan femur bilateral.",
    result: "Hasil: garis pelvis, CCD, dan diameter head",
  },
  "ccd-right": {
    purpose: "Tandai pusat head, vertex neck-shaft, dan shaft kanan.",
    result: "Hasil: sudut CCD kanan",
  },
  "ccd-left": {
    purpose: "Tandai pusat head, vertex neck-shaft, dan shaft kiri.",
    result: "Hasil: sudut CCD kiri",
  },
  "fhd-right": {
    purpose: "Tandai pusat dan korteks head kanan.",
    result: "Hasil: diameter head kanan",
  },
  "fhd-left": {
    purpose: "Tandai pusat dan korteks head kiri.",
    result: "Hasil: diameter head kiri",
  },
  cup: {
    purpose: "Sesuaikan elips ke rim cup.",
    result: "Hasil: inklinasi dan anteversi",
  },
};

function getKneeComponent(item) {
  const signature =
    `${item?.id || ""} ${item?.label || ""} ${item?.system || ""}`.toLowerCase();
  return /\b(tibial|tibia)\b|(?:^|-)tib(?:-|$)/.test(signature)
    ? "tibial"
    : "femoral";
}

function getZimmerTemplateSource(item) {
  return item?.templateSource === "svg" ? "svg" : "ruler";
}

function getZimmerStemFamily(item) {
  const signature = `${item?.system || ""} ${item?.label || ""}`.toLowerCase();
  if (signature.includes("avenir")) return "Avenir Standard";
  if (/m\/?l taper|\bml taper\b/.test(signature)) return "M/L Taper";
  if (signature.includes("cpt cemented")) return "CPT Cemented";
  if (signature.includes("wagner sl")) return "Wagner SL";
  return String(item?.system || "Zimmer Stem")
    .replace(/\s+(AP|Lateral)\s*(\(SVG\))?$/i, "")
    .replace(/\s*\(SVG\)$/i, "");
}

function getCupType(item) {
  const signature = `${item?.system || ""} ${item?.label || ""}`.toLowerCase();
  return signature.includes("bipolar") ? "Bipolar" : "THR";
}

const PlanningCupControls = dynamic(() => import("./PlanningCupControls"), { ssr: false });
const PlanningThaOrientation = dynamic(() => import("./PlanningThaOrientation"), { ssr: false });
const PlanningTkaModelControls = dynamic(() => import("./PlanningTkaModelControls"), { ssr: false });
const PlanningThaRom = dynamic(() => import("./PlanningThaRom"), { ssr: false });
const PlanningStemOrientation = dynamic(() => import("./PlanningStemOrientation"), { ssr: false });
const PlanningTkaModelDialog = dynamic(() => import("./PlanningTkaModelDialog"), { ssr: false });
const WorkspaceCupSettings = dynamic(() => import("@/components/zakzav-cup/WorkspaceCupSettings"), { ssr: false });
const WorkspaceThaSettings = dynamic(() => import("@/components/zakzav-cup/WorkspaceThaSettings"), { ssr: false });

function Action({ icon: Icon, children, active, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`${styles.button} ${active ? styles.active : ""} ${className}`}
      data-planning-close={Icon === X ? "" : undefined}
      {...props}
    >
      {Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}

function MoveThaModels({ onMove, onDragging }) {
  const drag = useRef(null);

  useEffect(() => () => {
    if (drag.current) onDragging(false);
  }, [onDragging]);

  function finish(event) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    onDragging(false);
  }

  return (
    <Action icon={Move} className={styles.thaMoveHandle}
      aria-label="Geser semua implan THA" title="Seret untuk menggeser semua implan THA"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        onDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.id !== event.pointerId) return;
        const dx = event.clientX - current.x;
        const dy = event.clientY - current.y;
        if (dx || dy) onMove(dx, dy);
        current.x = event.clientX;
        current.y = event.clientY;
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onKeyDown={(event) => {
        const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!direction) return;
        event.preventDefault();
        event.stopPropagation();
        const step = event.shiftKey ? 10 : 1;
        onMove(direction[0] * step, direction[1] * step);
      }}>
      Geser semua
    </Action>
  );
}

function DistalFemurCutReference({ angle, estimated, resectionMm }) {
  const hasAngle = Number.isFinite(angle);
  const displayAngle = angle;
  const diagramAngle = hasAngle ? Math.max(-15, Math.min(15, angle)) : 0;
  const arcRadians = (diagramAngle * Math.PI) / 180;
  const arcEndX = 110 + 28 * Math.sin(arcRadians);
  const arcEndY = 76 - 28 * Math.cos(arcRadians);

  return (
    <details className={styles.distalCutGuide}>
      <summary>
        <span>Panduan distal femur</span>
        <strong>{hasAngle ? `${displayAngle.toFixed(1)}°` : "Perlu sumbu"}</strong>
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div className={styles.distalCutGuideBody}>
        <svg
          className={styles.distalCutDiagram}
          viewBox="0 0 220 112"
          role="img"
          aria-label="Skema hubungan sumbu mekanikal, sumbu intramedular, dan bidang potong distal femur"
        >
          <line x1="110" y1="10" x2="110" y2="91" className={styles.mechanicalAxis} />
          <g transform={`rotate(${diagramAngle} 110 76)`} opacity={hasAngle ? 1 : 0.3}>
            <line x1="110" y1="14" x2="110" y2="76" className={styles.intramedullaryAxis} />
          </g>
          <line x1="42" y1="76" x2="178" y2="76" className={styles.distalCutPlane} />
          {hasAngle && (
            <path
              d={`M110 48 A28 28 0 0 ${diagramAngle < 0 ? 0 : 1} ${arcEndX} ${arcEndY}`}
              className={styles.distalCutAngle}
            />
          )}
          <circle cx="110" cy="76" r="4" className={styles.distalCutPivot} />
          <text x="8" y="15">MEKANIKAL</text>
          <text x="139" y="29">IM / ANATOMIS</text>
          <text x="145" y="70">BIDANG CUT</text>
        </svg>
        <div className={styles.distalCutMetrics}>
          <span>
            {estimated ? "Sudut IM (estimasi AP)" : "Sudut mekanikal–IM"}
            <strong>{hasAngle ? `${displayAngle.toFixed(1)}°` : "Belum tersedia"}</strong>
          </span>
          <span>
            Preset reseksi distal
            <strong>{Number.isFinite(resectionMm) ? `${resectionMm} mm` : "9 mm"}</strong>
          </span>
        </div>
        <p>
          {estimated
            ? "AP tidak menampilkan pusat hip dan ankle. Sudut ini estimasi awal; sesuaikan dengan referensi klinis sebelum menerapkan cut."
            : "Pada long-leg, orientasi cut mengikuti sumbu mekanikal terukur; sudut IM ditampilkan sebagai acuan, bukan preset tetap 5°."}
        </p>
        <small>
          Celah 2,7 mm pada SVG adalah ilustrasi slot, bukan kedalaman reseksi atau ukuran pasien.
        </small>
      </div>
    </details>
  );
}

export function PlanningCorrectionControls({
  modes,
  mode,
  onMode,
  fields,
  onApply,
  canApply,
  editing,
  applyLabel,
}) {
  return (
    <div className={styles.controls}>
      <label>
        Resection
        <select value={mode} onChange={(e) => onMode(e.target.value)}>
          {modes.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.fieldGrid}>
        {fields.map((field) => (
          <label key={field.label} title={field.label}>
            {field.label}
            {field.options ? (
              <select
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
              >
                {field.options.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            ) : (
              <input
                type="number"
                value={field.value}
                min={field.min}
                max={field.max}
                step={field.step || 1}
                onChange={(e) => {
                  if (e.target.value !== "")
                    field.onChange(Number(e.target.value));
                }}
              />
            )}
          </label>
        ))}
      </div>
      <Action icon={Plus} onClick={onApply} disabled={!canApply}>
        {editing ? "Update guide" : applyLabel || "Buat dari line terpilih"}
      </Action>
    </div>
  );
}

export default function PlanningWorkspace({
  enabled,
  navigationRequest,
  children,
  bonePanel,
  layerBendControls,
  openBone,
  openCoronal,
  coronalActive = false,
  coronalPanel,
  coronalSummary,
  procedure,
  onProcedure,
  reference,
  session,
  onSession,
  measurements,
  imageName,
  practiceImage = false,
  practiceImageLoading = false,
  hasImage,
  calibrated,
  calibrationLabel,
  mmPerPixel,
  calibrationOpen,
  isPhoneViewport,
  tools,
  actions,
  analysisTools,
  analysisResults,
  focusedAnalysisMetric,
  onFocusAnalysisMetric,
  focusedHipSide,
  onFocusHipSide,
  onHipWizardStartChoice,
  openHipGuideSignal,
  correctionControls,
  catalog,
  selectedImplantId,
  onSelectImplant,
  onInsertImplant,
  layers,
  onSelectLayer,
  onScaleLayer,
  onUpdateLayer,
  onDuplicateLayer,
  onMoveLayer,
  onDragResectionLayer,
  individualLayerId,
  onIsolateLayer,
  annotations,
  guides,
  note,
  onNote,
  status,
  zoom,
  toolLabel,
  isDark,
  onToggleMeasurementLabel,
  onToggleMeasurementHidden,
  onToggleMeasurementGroupHidden,
  onRenameMeasurement,
  onSelectMeasurement,
  onDeleteMeasurement,
  onUpdateMeasurementColor,
  onUpdateMeasurement,
  alignmentPlan,
  alignmentCutInvalid = false,
  alignmentPreviewBusy = false,
  alignmentSettings,
  onAlignmentSetting,
  onCreateAlignmentPreview,
  onEditAlignmentLines,
  tkaSizePredictions = [],
  onAdjustTkaCutWidth,
  onUseTkaPrediction,
  alignmentMode,
  onAlignmentMode,
  customTargetHkaDeg,
  onCustomTargetHkaDeg,
  selectedLayerId,
  selectedGroupKeys,
  objectGroups,
  onSelectGroupMember,
  overlapChoices,
  onDismissOverlap,
  onSelectOverlap,
  onToggleOverlapGroup,
  selectedMeasurementId,
  onOpenAdvancedUi,
  onToggleDarkMode,
  accountControl,
}) {
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [stepExpanded, setStepExpanded] = useState(true);
  const [logOpen, setLogOpen] = useState(true);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  const [rightPanelWide, setRightPanelWide] = useState(false);
  const rightPanelContentId = useId();
  const [sheet, setSheet] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [focus, setFocus] = useState(false);
  const [toolbarOverride, setToolbarOverride] = useState(null);
  const focusExitRef = useRef(null);
  const focusEntryRef = useRef(null);
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => focusExitRef.current?.focus({ preventScroll: true }));
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setFocus(false);
      requestAnimationFrame(() => focusEntryRef.current?.focus({ preventScroll: true }));
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [focus]);
  const [metricEditor, setMetricEditor] = useState(null);
  const [isCompactLayout, setIsCompactLayout] = useState(false);
  const [dockLayersOpen, setDockLayersOpen] = useState(false);
  const [dockResultsOpen, setDockResultsOpen] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1199px)");
    const update = () => setIsCompactLayout(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [groupEditorOpen, setGroupEditorOpen] = useState(false);
  const [groupSelection, setGroupSelection] = useState([]);
  const [logTab, setLogTab] = useState("measurements");
  const groupMemberSelectionRef = useRef(null);
  useEffect(() => {
    if (navigationRequest?.target !== "measurements") return;
    setLogTab("measurements");
    setLogOpen(true);
    setFocus(false);
    if (window.matchMedia("(max-width: 1199px)").matches) setSheet("log");
  }, [navigationRequest]);
  const [showAllMeasurements, setShowAllMeasurements] = useState(false);
  const [measurementSearch, setMeasurementSearch] = useState("");
  const [measurementSearchOpen, setMeasurementSearchOpen] = useState(false);
  const searchVisible = measurementSearchOpen || Boolean(measurementSearch.trim());
  const [brand, setBrand] = useState("");
  const [system, setSystem] = useState("");
  const [component, setComponent] = useState("");
  const [kneeComponent, setKneeComponent] = useState("femoral");
  const [zimmerTemplateSource, setZimmerTemplateSource] = useState("ruler");
  const [zimmerStemFamily, setZimmerStemFamily] = useState("");
  const [cupType, setCupType] = useState("");
  const [guideItemId, setGuideItemId] = useState(null);
  const [dismissedGuideId, setDismissedGuideId] = useState(null);
  const [guideMinimized, setGuideMinimized] = useState(false);
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [guideVisualOpen, setGuideVisualOpen] = useState(false);
  const [splitGuideTop, setSplitGuideTop] = useState(null);
  const [resectionExpanded, setResectionExpanded] = useState(false);
  const [expandedPlanPanels, setExpandedPlanPanels] = useState({});
  const [normmedSizeChoices, setNormmedSizeChoices] = useState({});
  const [normmedInsertBusy, setNormmedInsertBusy] = useState(false);
  const [normmedInsertStatus, setNormmedInsertStatus] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [implantBrowserOpen, setImplantBrowserOpen] = useState(false);
  const [cupSettings, setCupSettings] = useState(null);
  const [tkaModelDialog, setTkaModelDialog] = useState(null);
  const [thaSettingsOpen, setThaSettingsOpen] = useState(false);
  const [thaCupId, setThaCupId] = useState(null);
  const [cupSettingsError, setCupSettingsError] = useState("");
  const [implantInsertBusy, setImplantInsertBusy] = useState(false);
  const [implantInsertError, setImplantInsertError] = useState("");
  const implantInsertPending = useRef(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [practiceSampleId, setPracticeSampleId] = useState("ap-left");
  const practiceSample = PRACTICE_IMAGES.find((sample) => sample.id === practiceSampleId) || PRACTICE_IMAGES[0];
  const [implantSearch, setImplantSearch] = useState("");
  const [implantPageSize, setImplantPageSize] = useState(24);
  const [objectEditorPosition, setObjectEditorPosition] = useState(null);
  const drag = useRef(null);
  const sheetSwiped = useRef(false);
  const splitGuideDragRef = useRef(null);
  const sheetRef = useRef(null);
  const objectEditorDragRef = useRef(null);
  const primaryWizardRef = useRef(null);
  const resectionListDragging = useRef(false);
  const previousAnalysisRef = useRef({ procedure, signature: "" });
  useEffect(() => {
    setObjectEditorPosition(null);
    objectEditorDragRef.current = null;
  }, [metricEditor]);
  const rows = useMemo(
    () => resolvePlanningRows(procedure, session, measurements),
    [procedure, session, measurements],
  );
  const displayedMeasurementRows = useMemo(() => {
    const clinicalRows = rows
      .filter((row) => Number.isFinite(row.value))
      .map((row) => ({ ...row, clinical: true }));
    const clinicalSourceIds = new Set(
      clinicalRows.map((row) => row.sourceId).filter(Boolean),
    );
    const supplementalRows = measurements
      .filter(
        (item) =>
          Number.isFinite(item.value) && !clinicalSourceIds.has(item.id),
      )
      .map((item) => ({
        key: `measurement:${item.id}`,
        name: item.name || item.metric || "Measurement",
        detail: item.metric
          ? `${item.metric} · hasil pengukuran aktif`
          : "Hasil pengukuran aktif pada canvas",
        unit: item.unit,
        value: item.value,
        initial: null,
        sourceId: item.id,
        sourceLineIds: Array.isArray(item.sourceLineIds)
          ? item.sourceLineIds
          : [],
        sourceShowLabel: item.sourceShowLabel !== false,
        sourceHidden: Boolean(item.sourceHidden),
        sourceIntersectionKey: item.sourceIntersectionKey || null,
        sourceAngleId: Number.isFinite(item.sourceAngleId)
          ? item.sourceAngleId
          : null,
        color: item.color || null,
        type: item.type || null,
        previewSrc: item.previewSrc || null,
        clinical: false,
      }));
    const measurementById = new Map(measurements.map((item) => [item.id, item]));
    return [...clinicalRows, ...supplementalRows].map((row) => {
      const sourceMeasurement = measurementById.get(row.sourceId);
      return {
        ...row,
        ...measurementPresentation(sourceMeasurement),
        measurementMode: sourceMeasurement?.measurementMode || null,
        sourceHkaId: sourceMeasurement?.sourceHkaId ?? null,
        estimated: Boolean(sourceMeasurement?.estimated),
        sourceKind: String(sourceMeasurement?.id || "").split(":")[0] || null,
      };
    });
  }, [measurements, rows]);
  const filteredMeasurementRows = useMemo(() => measurementSearch.trim()
    ? displayedMeasurementRows.filter((row) => matchesPlanningMeasurement(row, measurementSearch))
    : displayedMeasurementRows,
    [displayedMeasurementRows, measurementSearch]);
  const summaryMeasurementRows = useMemo(() => selectPlanningLogRows(
    displayedMeasurementRows, procedure, selectedMeasurementId, metricEditor,
  ), [displayedMeasurementRows, procedure, selectedMeasurementId, metricEditor]);
  const compactMeasurementLog = !showAllMeasurements && !measurementSearch.trim();
  const additionalMeasurementCount = displayedMeasurementRows.length - summaryMeasurementRows.length;
  const getPlannedValue = (row) => {
    const planned = alignmentPlan?.plannedMetrics?.[row.key];
    if (procedure === "tka" && Number.isFinite(planned)) return planned;
    return row.clinical && session.initial ? row.value : null;
  };
  const getPlanningStatus = (row) => {
    const planned = getPlannedValue(row);
    if (!Number.isFinite(planned))
      return { label: "Measured", tone: "measured" };
    const baseline = Number.isFinite(row.initial) ? row.initial : row.value;
    const tolerance = row.unit === "deg" ? 0.5 : 1;
    return Math.abs((baseline ?? planned) - planned) <= tolerance
      ? { label: "On target", tone: "target" }
      : { label: "Review", tone: "review" };
  };
  const renderMeasurementRow = (row, compact = false) => {
                    const planningStatus = getPlanningStatus(row);
                    const displayName = planningMeasurementName(row);
                    const planned = getPlannedValue(row);
                    return (
                      <li key={row.key} className={styles.measurementItem} data-selected={metricEditor === row.key || isPlanningMeasurementSelected(row, selectedMeasurementId)} data-kind={row.measurementKind} data-summary={compact === true} data-estimated={row.estimated === true}>
                        <button
                          type="button"
                          className={`${styles.measurementMain} ${row.previewSrc && compact !== true ? styles.measurementMainWithPreview : ""}`}
                          onClick={() => {
                            if (row.sourceId) onSelectMeasurement?.(row.sourceId);
                            if (isCompactLayout && /^(line|angle|circle):/.test(row.sourceId || "")) {
                              setExpanded(false);
                              setSheet("selection");
                              setMetricEditor(row.key);
                              return;
                            }
                            setMetricEditor((current) => current === row.key ? null : row.key);
                          }}
                          aria-expanded={metricEditor === row.key}
                          aria-label={`Edit ${displayName}, ${row.estimated ? "perkiraan " : ""}${formatPlanningValue(row.value, row.unit)}`}
                          title={row.detail}
                        >
                          <span className={styles.measurementItemName}>
                            <i style={{ background: row.color || "var(--pw-accent)" }} aria-hidden="true" />
                            <strong>{displayName}{compact === true && row.estimated ? <small className={styles.estimatedLabel}>Perkiraan</small> : null}</strong>
                          </span>
                          <b>{row.estimated && compact === true ? "≈ " : ""}{formatPlanningValue(row.value, row.unit)}</b>
                          {row.previewSrc && compact !== true ? (
                            <span className={styles.measurementPreview} aria-hidden="true">
                              <img src={row.previewSrc} alt="" />
                            </span>
                          ) : null}
                          {compact !== true && <span className={styles.measurementItemMeta}>
                            {row.sourceKind === "line" && (
                              <em className={styles.measurementModeBadge} data-mode={row.measurementMode || "length"}>
                                {row.measurementMode === "radius" ? "Radius" : row.measurementMode === "diameter" ? "Diameter" : "Length"}
                              </em>
                            )}
                            {Number.isFinite(planned) && (
                              <span>Awal {formatPlanningValue(row.initial, row.unit)} · Rencana {formatPlanningValue(planned, row.unit)}</span>
                            )}
                            <span className={styles.metricStatus} data-tone={planningStatus.tone}>
                              {row.estimated ? "Estimasi" : planningStatus.label === "Measured" ? "Terukur" : planningStatus.label === "On target" ? "Sesuai target" : "Tinjau"}
                            </span>
                          </span>}
                        </button>
                        {(row.sourceLineIds.length > 0 || row.sourceIntersectionKey || row.sourceAngleId || row.sourceHkaId) && (
                          <div className={styles.measurementItemActions}>
                            <Action
                              icon={row.sourceHidden ? EyeOff : Eye}
                              active={row.sourceHidden}
                              title={row.sourceHidden ? "Tampilkan di canvas" : "Sembunyikan dari canvas"}
                              aria-label={`${row.sourceHidden ? "Tampilkan" : "Sembunyikan"} ${displayName} di canvas`}
                              aria-pressed={row.sourceHidden}
                              onClick={() => onToggleMeasurementHidden?.(row)}
                            />
                            {(row.sourceLineIds.length > 0 || row.sourceIntersectionKey || row.sourceAngleId) && (
                              <Action
                                icon={Type}
                                active={!row.sourceShowLabel}
                                title={row.sourceShowLabel ? "Sembunyikan angka di canvas" : "Tampilkan angka di canvas"}
                                aria-label={`${row.sourceShowLabel ? "Sembunyikan" : "Tampilkan"} angka ${displayName} di canvas`}
                                aria-pressed={!row.sourceShowLabel}
                                onClick={() => onToggleMeasurementLabel?.(row)}
                              />
                            )}
                          </div>
                        )}
                      </li>
                    );

  };

  const getTogglableMeasurementRows = (rows) =>
    rows.filter(
      (row) =>
        (row.sourceLineIds && row.sourceLineIds.length > 0) ||
        row.sourceIntersectionKey ||
        Number.isFinite(row.sourceAngleId) ||
        row.sourceHkaId,
    );

  const toggleMeasurementGroupHidden = (rows) => {
    const togglable = getTogglableMeasurementRows(rows);
    if (!togglable.length) return;
    const allHidden = togglable.every((row) => row.sourceHidden);
    const nextHidden = !allHidden;
    if (onToggleMeasurementGroupHidden) {
      // Single state transaction covering every unique underlying line/
      // angle/intersection in the group — avoids the double-toggle bug
      // from calling the per-row toggle once per metric row (several
      // metrics, e.g. TKA angles, can share the same underlying object).
      onToggleMeasurementGroupHidden(togglable, nextHidden);
      return;
    }
    // Dedupe by source before falling back to per-row toggles so a shared
    // object isn't flipped more than once in this pass.
    const seen = new Set();
    togglable.forEach((row) => {
      const dedupeKey = row.sourceId || row.key;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      if (row.sourceHidden !== nextHidden) {
        onToggleMeasurementHidden?.(row);
      }
    });
  };

  const renderMetricEditorFor = (rowKey, inline = false) => {
    const row = displayedMeasurementRows.find((item) => item.key === rowKey);
    if (!row) return null;
    const sourceMeasurement = measurements.find(
      (item) => item.id === row.sourceId,
    );
    const editableMeasurementId = /^(line|angle|circle):/.test(
      sourceMeasurement?.id || "",
    )
      ? sourceMeasurement.id
      : null;
    const guideMeasurementId = /^guide:/.test(sourceMeasurement?.id || "")
      ? sourceMeasurement.id
      : null;
    const displayName = sourceMeasurement?.name || row.name || row.key;
    const activeMeasurementId = guideMeasurementId || editableMeasurementId;
    const isLineMeasurement = /^line:/.test(activeMeasurementId || "");
    if (activeMeasurementId) {
      const header = (
        <header
          className={
            inline
              ? styles.inlinePanelHeader
              : isLineMeasurement
                ? styles.objectSettingHeader
                : undefined
          }
          onPointerDown={
            inline
              ? undefined
              : (event) => {
                  if (!isLineMeasurement) return;
                  if (
                    event.target.closest("button, input, textarea, select")
                  )
                    return;
                  const panel = event.currentTarget.closest(
                    `.${styles.objectSettingModal}`,
                  );
                  const rect = panel?.getBoundingClientRect();
                  if (!rect) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  objectEditorDragRef.current = {
                    startX: event.clientX,
                    startY: event.clientY,
                    panelX: rect.left,
                    panelY: rect.top,
                    width: rect.width,
                    height: rect.height,
                  };
                }
          }
          onPointerMove={
            inline
              ? undefined
              : (event) => {
                  const current = objectEditorDragRef.current;
                  if (!current) return;
                  const maxX = Math.max(
                    8,
                    window.innerWidth - current.width - 8,
                  );
                  const maxY = Math.max(
                    8,
                    window.innerHeight - current.height - 8,
                  );
                  setObjectEditorPosition({
                    x: Math.max(
                      8,
                      Math.min(
                        maxX,
                        current.panelX + event.clientX - current.startX,
                      ),
                    ),
                    y: Math.max(
                      8,
                      Math.min(
                        maxY,
                        current.panelY + event.clientY - current.startY,
                      ),
                    ),
                  });
                }
          }
          onPointerUp={
            inline
              ? undefined
              : () => {
                  objectEditorDragRef.current = null;
                }
          }
          onPointerCancel={
            inline
              ? undefined
              : () => {
                  objectEditorDragRef.current = null;
                }
          }
        >
          {!inline && isLineMeasurement ? (
            <span className={styles.sheetHandle} aria-hidden="true" />
          ) : null}
          <div>
            <small>
              {isLineMeasurement ? "Object setting" : "Measurement"}
            </small>
            <div className={styles.measurementModalTitle}>
              <h2>{displayName}</h2>
              {isLineMeasurement ? (
                <em
                  className={styles.measurementModeBadge}
                  data-mode={sourceMeasurement?.measurementMode || "length"}
                >
                  {sourceMeasurement?.measurementMode === "radius"
                    ? "Radius"
                    : sourceMeasurement?.measurementMode === "diameter"
                      ? "Diameter"
                      : "Length"}
                </em>
              ) : null}
            </div>
          </div>
          <Action
            icon={X}
            aria-label="Tutup"
            onClick={() => setMetricEditor(null)}
          />
        </header>
      );
      const body = (
        <div className={styles.measurementModalBody}>
          {isLineMeasurement ? (
            <div className={styles.lineObjectSetting}>
              <label className={styles.objectNameField}>
                <input
                  key={`${row.key}:${displayName}`}
                  type="text"
                  aria-label="Nama line"
                  defaultValue={displayName}
                  maxLength={80}
                  onBlur={(event) =>
                    onRenameMeasurement?.(
                      editableMeasurementId,
                      event.target.value.trim() || displayName,
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
              </label>
              <div className={styles.measurementModeControl}>
                <div>
                  {[
                    ["length", "Length"],
                    ["radius", "Radius"],
                    ["diameter", "Diameter"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      data-active={
                        (sourceMeasurement?.measurementMode || "length") ===
                        value
                      }
                      onClick={() =>
                        onUpdateMeasurement?.(activeMeasurementId, {
                          measurementMode: value,
                          color: MEASUREMENT_MODE_COLORS[value],
                        })
                      }
                      style={{
                        "--measurement-mode-color":
                          MEASUREMENT_MODE_COLORS[value],
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.objectValueRow}>
                <span>
                  {(sourceMeasurement?.measurementMode || "length") ===
                  "radius"
                    ? "Radius"
                    : sourceMeasurement?.measurementMode === "diameter"
                      ? "Diameter"
                      : "Length"}
                  : <strong>{formatPlanningValue(row.value, row.unit)}</strong>
                </span>
                <div className={styles.valueStepper}>
                  <button
                    type="button"
                    aria-label="Kurangi panjang 1 mm"
                    disabled={sourceMeasurement?.locked || !calibrated}
                    onClick={() =>
                      onUpdateMeasurement?.(activeMeasurementId, {
                        lengthDeltaMm: -1,
                      })
                    }
                  >
                    <Minus size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Tambah panjang 1 mm"
                    disabled={sourceMeasurement?.locked || !calibrated}
                    onClick={() =>
                      onUpdateMeasurement?.(activeMeasurementId, {
                        lengthDeltaMm: 1,
                      })
                    }
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
              <label className={styles.lineWidthControl}>
                <span>
                  Line width
                  <strong>
                    {Number(sourceMeasurement?.strokeWidth || 2).toFixed(2)}px
                  </strong>
                </span>
                <input
                  type="range"
                  min="0.5"
                  max="8"
                  step="0.25"
                  value={sourceMeasurement?.strokeWidth || 2}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurement?.(activeMeasurementId, {
                      strokeWidth: Number(event.target.value),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className={styles.measurementVisibility}
                onClick={() => onToggleMeasurementHidden?.(sourceMeasurement)}
              >
                {sourceMeasurement?.sourceHidden ? (
                  <Eye size={14} />
                ) : (
                  <EyeOff size={14} />
                )}
                {sourceMeasurement?.sourceHidden
                  ? "Tampilkan line"
                  : "Sembunyikan line"}
              </button>
              <button
                type="button"
                className={styles.measurementVisibility}
                onClick={() => onToggleMeasurementLabel?.(sourceMeasurement)}
              >
                {sourceMeasurement?.sourceShowLabel ? (
                  <EyeOff size={14} />
                ) : (
                  <Eye size={14} />
                )}
                {sourceMeasurement?.sourceShowLabel
                  ? "Sembunyikan nama"
                  : "Tampilkan nama"}
              </button>
              <label className={styles.lineColorControl}>
                <span>Line color</span>
                <input
                  type="color"
                  value={
                    sourceMeasurement?.color ||
                    MEASUREMENT_MODE_COLORS[
                      sourceMeasurement?.measurementMode || "length"
                    ]
                  }
                  onChange={(event) =>
                    onUpdateMeasurementColor?.(
                      activeMeasurementId,
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          ) : (
            <div className={styles.measurementValueSummary}>
              <small>Nilai aktif</small>
              <strong>{formatPlanningValue(row.value, row.unit)}</strong>
            </div>
          )}
          {editableMeasurementId && !isLineMeasurement ? (
            <label className={styles.measurementNameField}>
              Nama info
              <input
                key={`${row.key}:${displayName}`}
                type="text"
                defaultValue={displayName}
                maxLength={80}
                onBlur={(event) =>
                  onRenameMeasurement?.(
                    editableMeasurementId,
                    event.target.value.trim() || displayName,
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </label>
          ) : null}
          {guideMeasurementId ? (
            <div className={styles.measurementFieldGrid}>
              <label>
                Sudut
                <input
                  type="number"
                  step="1"
                  value={sourceMeasurement?.angleDeg ?? 0}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurement?.(activeMeasurementId, {
                      angleDeg: Number(event.target.value),
                    })
                  }
                />
              </label>
              <label>
                Offset (px)
                <input
                  type="number"
                  step="1"
                  value={sourceMeasurement?.offsetPx ?? 0}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurement?.(activeMeasurementId, {
                      offsetPx: Number(event.target.value),
                    })
                  }
                />
              </label>
              <label>
                Panjang (px)
                <input
                  type="number"
                  min="10"
                  step="1"
                  value={sourceMeasurement?.lineLengthPx ?? 10}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurement?.(activeMeasurementId, {
                      lineLengthPx: Number(event.target.value),
                    })
                  }
                />
              </label>
            </div>
          ) : null}
          {!isLineMeasurement ? (
            <div className={styles.measurementAppearanceControls}>
              <label className={styles.lineWidthControl}>
                <span>
                  Ketebalan line
                  <strong>
                    {Number(sourceMeasurement?.strokeWidth || 2).toFixed(2)}px
                  </strong>
                </span>
                <input
                  type="range"
                  min="1"
                  max="8"
                  step="0.25"
                  value={sourceMeasurement?.strokeWidth || 2}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurement?.(activeMeasurementId, {
                      strokeWidth: Number(event.target.value),
                    })
                  }
                />
              </label>
              <label className={styles.lineColorControl}>
                <span>Warna line</span>
                <input
                  type="color"
                  value={sourceMeasurement?.color || "#38bdf8"}
                  disabled={sourceMeasurement?.locked}
                  onChange={(event) =>
                    onUpdateMeasurementColor?.(
                      activeMeasurementId,
                      event.target.value,
                    )
                  }
                />
              </label>
            </div>
          ) : null}
          {(sourceMeasurement?.sourceLineIds?.length ||
            sourceMeasurement?.sourceIntersectionKey ||
            Number.isFinite(sourceMeasurement?.sourceAngleId)) &&
          !isLineMeasurement ? (
            <>
              <button
                type="button"
                className={styles.measurementVisibility}
                onClick={() => onToggleMeasurementHidden?.(sourceMeasurement)}
              >
                {sourceMeasurement.sourceHidden ? (
                  <Eye size={15} />
                ) : (
                  <EyeOff size={15} />
                )}
                {sourceMeasurement.sourceHidden
                  ? "Tampilkan line"
                  : "Sembunyikan line"}
              </button>
              <button
                type="button"
                className={styles.measurementVisibility}
                onClick={() => onToggleMeasurementLabel?.(sourceMeasurement)}
              >
                {sourceMeasurement.sourceShowLabel ? (
                  <EyeOff size={15} />
                ) : (
                  <Eye size={15} />
                )}
                {sourceMeasurement.sourceShowLabel
                  ? "Sembunyikan nilai"
                  : "Tampilkan nilai"}
              </button>
            </>
          ) : null}
          <div
            className={`${styles.metricEditorActions} ${isLineMeasurement ? styles.objectSettingActions : ""}`}
          >
            {activeMeasurementId ? (
              <Action
                icon={MousePointer2}
                onClick={() => {
                  onSelectMeasurement?.(activeMeasurementId);
                  setMetricEditor(null);
                  if (isCompactLayout) setSheet(null);
                }}
              >
                Pilih di Canvas
              </Action>
            ) : null}
            {(guideMeasurementId || isLineMeasurement) && (
              <Action
                icon={sourceMeasurement?.locked ? LockOpen : Lock}
                onClick={() =>
                  onUpdateMeasurement?.(activeMeasurementId, {
                    locked: !sourceMeasurement?.locked,
                  })
                }
              >
                {sourceMeasurement?.locked ? "Buka Lock" : "Lock"}
              </Action>
            )}
            {isLineMeasurement ? (
              <Action
                icon={Target}
                onClick={() => {
                  setMetricEditor(null);
                  activate(actions.calibrate);
                }}
              >
                Calibrate
              </Action>
            ) : null}
            <Action
              icon={Trash2}
              className={styles.dangerAction}
              disabled={sourceMeasurement?.locked}
              onClick={() => {
                onDeleteMeasurement?.(activeMeasurementId);
                setMetricEditor(null);
              }}
            >
              Hapus
            </Action>
          </div>
        </div>
      );
      const footer = !isLineMeasurement ? (
        <footer>
          <Action onClick={() => setMetricEditor(null)}>Selesai</Action>
        </footer>
      ) : null;
      if (inline) {
        return (
          <div className={styles.inlinePanelWrap} data-open="true">
            <section
              className={styles.inlinePanel}
              role="region"
              aria-label={`Edit ${displayName}`}
            >
              {header}
              {body}
              {footer}
            </section>
          </div>
        );
      }
      return (
        <div
          className={`${styles.modalBackdrop} ${styles.measurementModalBackdrop} ${isLineMeasurement ? styles.objectSettingBackdrop : ""}`}
          role="presentation"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setMetricEditor(null);
          }}
        >
          <section
            className={`${styles.modalPanel} ${styles.measurementModal} ${isLineMeasurement ? styles.objectSettingModal : ""}`}
            role="dialog"
            aria-modal={isLineMeasurement ? "false" : "true"}
            aria-label={`Edit ${displayName}`}
            style={
              isLineMeasurement && objectEditorPosition
                ? {
                    left: objectEditorPosition.x,
                    top: objectEditorPosition.y,
                    right: "auto",
                    bottom: "auto",
                  }
                : undefined
            }
          >
            {header}
            {body}
            {footer}
          </section>
        </div>
      );
    }
    if (row.unit === "deg") {
      const degreeBody = (
        <div className={styles.degreeModalBody}>
          <div className={styles.degreeValue}>
            {formatPlanningValue(row.value, row.unit)}
          </div>
          {sourceMeasurement?.sourceIntersectionKey ? (
            <div className={styles.degreeModalActions}>
              <Action
                icon={sourceMeasurement.sourceHidden ? Eye : EyeOff}
                onClick={() => onToggleMeasurementHidden?.(sourceMeasurement)}
              >
                {sourceMeasurement.sourceHidden
                  ? "Tampilkan garis"
                  : "Sembunyikan garis"}
              </Action>
              <Action
                icon={sourceMeasurement.sourceShowLabel ? EyeOff : Eye}
                onClick={() => onToggleMeasurementLabel?.(sourceMeasurement)}
              >
                {sourceMeasurement.sourceShowLabel
                  ? "Sembunyikan nilai"
                  : "Tampilkan nilai"}
              </Action>
            </div>
          ) : null}
        </div>
      );
      const degreeHeader = (
        <header>
          <div>
            <small>Sudut terpilih</small>
            <h2>{displayName}</h2>
          </div>
          <Action
            icon={X}
            aria-label="Tutup"
            onClick={() => setMetricEditor(null)}
          />
        </header>
      );
      const degreeFooter = (
        <footer>
          <Action onClick={() => setMetricEditor(null)}>Selesai</Action>
        </footer>
      );
      if (inline) {
        return (
          <div className={styles.inlinePanelWrap} data-open="true">
            <section
              className={styles.inlinePanel}
              role="region"
              aria-label={`Nilai ${displayName}`}
            >
              {degreeHeader}
              {degreeBody}
              {degreeFooter}
            </section>
          </div>
        );
      }
      return (
        <div
          className={`${styles.modalBackdrop} ${styles.measurementModalBackdrop}`}
          role="presentation"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setMetricEditor(null);
          }}
        >
          <section
            className={`${styles.modalPanel} ${styles.measurementModal} ${styles.degreeModal}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Nilai ${displayName}`}
          >
            {degreeHeader}
            {degreeBody}
            {degreeFooter}
          </section>
        </div>
      );
    }
    const genericEditor = (
        <div className={styles.measurementModalBody}>
          <strong>{row.clinical ? row.key : row.name}</strong>
          <p>{row.detail}</p>
          {editableMeasurementId && (
            <label>
              Nama info
              <input
                key={`${row.key}:${displayName}`}
                type="text"
                defaultValue={displayName}
                maxLength={80}
                onBlur={(event) =>
                  onRenameMeasurement?.(
                    editableMeasurementId,
                    event.target.value.trim() || displayName,
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </label>
          )}
          {row.clinical && (
            <label>
              Sumber pengukuran
              <select
                value={session.bindings?.[row.key] || ""}
                onChange={(e) =>
                  onSession({
                    ...session,
                    bindings: { ...session.bindings, [row.key]: e.target.value },
                  })
                }
              >
                <option value="">Otomatis dari pengukuran berlabel</option>
                {measurements
                  .filter((m) => m.unit === row.unit)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {row.sourceLineIds.length > 1 && (
            <p>
              Hasil ini dihitung dari beberapa line. Ubah nama setiap line
              melalui item pengukuran sumbernya.
            </p>
          )}
        </div>
    );
    if (inline) {
      return (
        <div className={styles.inlinePanelWrap}>
          <section className={styles.inlinePanel} role="region" aria-label={`Edit ${displayName}`}>
            <header>
              <strong>{displayName}</strong>
              <Action icon={X} aria-label="Tutup" onClick={() => setMetricEditor(null)} />
            </header>
            {genericEditor}
          </section>
        </div>
      );
    }
    return (
      <div
        className={`${styles.modalBackdrop} ${styles.measurementModalBackdrop}`}
        role="presentation"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) setMetricEditor(null);
        }}
      >
        <section className={`${styles.modalPanel} ${styles.measurementModal}`} role="dialog" aria-modal="true" aria-label={`Edit ${displayName}`}>
          <header>
            <div><small>Pengukuran</small><h2>{displayName}</h2></div>
            <Action icon={X} aria-label="Tutup" onClick={() => setMetricEditor(null)} />
          </header>
          {genericEditor}
          <footer><Action onClick={() => setMetricEditor(null)}>Selesai</Action></footer>
        </section>
      </div>
    );
  };

  const { available, kneeComponentCounts, componentAvailable, brands, zimmerTemplateSourceCounts, canChooseZimmerSource, sourceAvailable, zimmerStemFamilies, cupTypes, systems, choices, visibleChoices } = useMemo(() => {
    const available = catalog.filter(
      (item) =>
        isImplantLibraryItemVisible(item) &&
        (procedure === "tka"
          ? item.type === "knee"
          : procedure === "foot"
            ? false
            : item.type !== "knee"),
    );
    const kneeComponentCounts = available.reduce(
      (result, item) => {
        if (procedure === "tka") result[getKneeComponent(item)] += 1;
        return result;
      },
      { femoral: 0, tibial: 0 },
    );
    const componentAvailable =
      procedure === "tka"
        ? available.filter((item) => getKneeComponent(item) === kneeComponent)
        : available;
    const brands = [...new Set(componentAvailable.map((item) => item.brand))];
    const templateSourceScope = componentAvailable.filter(
      (item) => !component || item.type === component,
    );
    const zimmerTemplateSourceCounts = templateSourceScope.reduce(
      (result, item) => {
        if (item.brand === "Zimmer") {
          result[getZimmerTemplateSource(item)] += 1;
        }
        return result;
      },
      { svg: 0, ruler: 0 },
    );
    const brandAvailable = componentAvailable.filter(
      (item) => !brand || item.brand === brand,
    );
    const canChooseZimmerSource =
      brand === "Zimmer" &&
      zimmerTemplateSourceCounts.svg > 0 &&
      (procedure === "tka" || component === "stem");
    const sourceAvailable = canChooseZimmerSource
      ? brandAvailable.filter(
          (item) => getZimmerTemplateSource(item) === zimmerTemplateSource,
        )
      : brandAvailable;
    const zimmerStemFamilies = [
      ...new Set(
        sourceAvailable
          .filter((item) => item.brand === "Zimmer" && item.type === "stem")
          .map(getZimmerStemFamily),
      ),
    ];
    const cupTypes = [
      ...new Set(
        sourceAvailable.filter((item) => item.type === "cup").map(getCupType),
      ),
    ];
    const categoryAvailable = sourceAvailable.filter(
      (item) =>
        (!zimmerStemFamily ||
          item.type !== "stem" ||
          item.brand !== "Zimmer" ||
          getZimmerStemFamily(item) === zimmerStemFamily) &&
        (!cupType || item.type !== "cup" || getCupType(item) === cupType),
    );
    const systems = [...new Set(categoryAvailable.map((item) => item.system))];
    const choices = categoryAvailable.filter(
      (item) =>
        (!system || item.system === system) &&
        (!component || item.type === component),
    );
    const query = implantSearch.trim().toLowerCase();
    const visibleChoices = choices.filter((item) => {
      if (!query) return true;
      return [item.label, item.brand, item.system, item.size, item.type]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
    return { available, kneeComponentCounts, componentAvailable, brands, zimmerTemplateSourceCounts, canChooseZimmerSource, sourceAvailable, zimmerStemFamilies, cupTypes, systems, choices, visibleChoices };
  }, [catalog, procedure, kneeComponent, component, brand, zimmerTemplateSource, zimmerStemFamily, cupType, system, implantSearch]);
  useEffect(() => {
    setImplantPageSize(24);
  }, [visibleChoices, implantBrowserOpen]);
  const mobileCatalogPage = isCompactLayout ? visibleChoices.slice(0, implantPageSize) : visibleChoices;
  const selectedImplant = choices.find((item) => item.id === selectedImplantId);
  const selectedLayer =
    layers.find((item) => item.id === selectedLayerId) || null;
  const selectedThaHead = selectedLayer?.implantLibraryItem?.id?.startsWith("tha-v5-head-");
  const selectedThaStem = selectedLayer?.implantLibraryItem?.id?.startsWith("tha-v5-stem-");
  const thaGroups = actions.thaGroups || [];
  const activeThaGroup = selectedLayer
    ? thaGroups.find((group) => group.memberIds.includes(selectedLayer.id) || group.cupId === selectedLayer.id)
    : thaGroups.length === 1 ? thaGroups[0] : null;
  const activeMeasurementRow = selectedMeasurementId
    ? displayedMeasurementRows.find(
        (row) =>
          isPlanningMeasurementSelected(row, selectedMeasurementId),
      ) || null
    : null;
  const overlapItems = (overlapChoices || []).flatMap((choice) => {
    const key = `${choice.kind}:${choice.id}`;
    const type = OVERLAP_LABELS[choice.kind];
    const item = choice.kind === "layer"
      ? layers.find((layer) => layer.id === choice.id)
      : measurements.find((measurement) => measurement.id === key);
    if (!item || item.sourceHidden) return [];
    const value = item.value != null ? formatPlanningValue(item.value, item.unit) : null;
    return [{
      ...choice,
      key,
      groupable: isGroupablePlanningKey(key),
      name: item.name || type,
      detail: value ? `${type} · ${value}` : type,
    }];
  });
  const overlapOpen = overlapItems.length > 1;
  const selectedGroupMemberKey = selectedLayer ? `layer:${selectedLayer.id}` : selectedMeasurementId;
  const selectGroupMember = (member) => {
    groupMemberSelectionRef.current = member.key === selectedGroupMemberKey ? null : member.key;
    onSelectGroupMember(member);
  };
  const hasSelection = Boolean(selectedLayer || activeMeasurementRow);
  useEffect(() => {
    setToolbarOverride(null);
  }, [selectedLayer?.id, activeMeasurementRow?.key, selectedGroupKeys.length, toolLabel]);
  const showWorkspaceSheet = Boolean(
    sheet &&
      !focus &&
      !overlapOpen &&
      (isCompactLayout
        ? sheet !== "selection" || hasSelection
        : sheet === "tools" || sheet === "more"),
  );
  useEffect(() => {
    if (focus) return;
    const requestedGroupMember = groupMemberSelectionRef.current;
    groupMemberSelectionRef.current = null;
    if (requestedGroupMember && requestedGroupMember === selectedGroupMemberKey && !selectedThaStem) {
      setMetricEditor(null);
      return;
    }
    const hasImplantControls = Boolean(selectedLayer?.cupConfig || selectedLayer?.tkaModelConfig || activeThaGroup);
    if (isCompactLayout) {
      if (resectionListDragging.current) { setSheet(null); return; }
      setMetricEditor(activeMeasurementRow?.sourceHkaId != null ? null : activeMeasurementRow?.key ?? null);
      if (hasSelection) {
        setExpanded(false);
        setSheet((current) => current === "log" && hasImplantControls ? current : "selection");
        if (hasImplantControls) setLogTab("implants");
      } else {
        setSheet((current) => current === "selection" ? null : current);
      }
      return;
    }
    setSheet((current) => current === "selection" ? null : current);
    setLogOpen(!selectedLayer || hasImplantControls);
    if (hasImplantControls) setLogTab("implants");
    // Select on the canvas without opening a blocking editor; the log still offers Edit.
    setMetricEditor(
      selectedLayer || activeMeasurementRow?.sourceHkaId != null || isGroupablePlanningKey(activeMeasurementRow?.sourceId)
        ? null
        : activeMeasurementRow?.key ?? null,
    );
  }, [activeMeasurementRow?.key, activeMeasurementRow?.sourceId, activeMeasurementRow?.sourceHkaId, isCompactLayout, hasSelection, selectedLayer?.id, activeThaGroup?.id, selectedGroupMemberKey, selectedThaStem]);
  const cupsOnCanvas = layers.filter((layer) => layer.cupConfig);
  const thaCup = cupsOnCanvas.find((layer) => layer.id === thaCupId)
    || (selectedLayer?.cupConfig ? selectedLayer : cupsOnCanvas.length === 1 ? cupsOnCanvas[0] : null);
  const canvasCupDiameter = thaCup && mmPerPixel > 0 && thaCup.physicalWidthMm > 0
    ? thaCup.cupConfig.size * thaCup.displayWidthPx * mmPerPixel / thaCup.physicalWidthMm
    : null;
  const cupScaleMatches = Number.isFinite(canvasCupDiameter) && Math.abs(canvasCupDiameter - thaCup.cupConfig.size) < 0.3;
  const canProceed = hasImage && calibrated && Boolean(session.side);
  const completedSteps = getCompletedPlanningSteps(session, canProceed);
  const firstIncompleteStep = reference.workflow.findIndex(
    (_, index) => !completedSteps.has(index),
  );
  const nextRequiredStep =
    firstIncompleteStep < 0
      ? reference.workflow.length - 1
      : firstIncompleteStep;
  const analysisSignature = analysisTools
    .map((item) => `${item.complete ? "1" : "0"}:${item.progress || ""}`)
    .join("|");
  const firstIncompleteAnalysis = analysisTools.findIndex(
    (item) => item.required !== false && !item.complete,
  );
  const runningAnalysisIndex = analysisTools.findIndex((item) => item.active);
  const activeAnalysisIndex =
    runningAnalysisIndex >= 0 ? runningAnalysisIndex : firstIncompleteAnalysis;
  const requiredAnalysisTools = analysisTools.filter(
    (item) => item.required !== false,
  );
  const requiredAnalysisDoneCount = requiredAnalysisTools.filter(
    (item) => item.complete,
  ).length;
  const activeAnalysisItem = analysisTools[activeAnalysisIndex] || null;
  const activeAnalysisItemId = activeAnalysisItem?.id || null;
  const activeAnalysisItemComplete = Boolean(activeAnalysisItem?.complete);
  const guideItem = coronalActive || procedure === "tka" ? null :
    analysisTools.find((item) => item.id === guideItemId) || null;
  const isSplitGuide = Boolean(
    guideItem?.guideView &&
    (guideItem.id === "hallux-valgus" ||
      guideItem.guideView === "ap_tka_long_leg" || guideItem.guideView === "ap_tka_knee" ||
      guideItem.guideView === "ap_pelvis_cartoon"),
  );
  const dismissedGuideItem =
    analysisTools.find((item) => item.id === dismissedGuideId) || null;
  const resumeGuideItem =
    dismissedGuideItem ||
    analysisTools.find((item) => item.active && !item.complete) ||
    activeAnalysisItem;
  const guideSteps = guideItem?.guideSteps || [];
  const guideDisplayIndex = guideItem?.correctionIndex ?? guideStepIndex;
  const guideStep =
    guideSteps[Math.min(guideDisplayIndex, Math.max(0, guideSteps.length - 1))] ||
    null;
  const guideSummary = ANALYSIS_GUIDE_SUMMARIES[guideItem?.id] || {
    purpose: guideItem?.instruction || "Ikuti landmark pada gambar X-ray.",
    result: "Hasil tersimpan ke Planning Log",
  };
  const liveGuideStep = guideItem?.liveProgress?.current;
  const prerequisites = !hasImage
    ? "Upload X-ray terlebih dahulu."
    : !session.side
      ? "Pilih sisi tubuh dan selesaikan kalibrasi terlebih dahulu."
      : "Selesaikan kalibrasi marker terlebih dahulu.";

  useEffect(() => {
    setBrand("");
    setSystem("");
    setComponent("");
    setKneeComponent("femoral");
    setZimmerTemplateSource("ruler");
    setZimmerStemFamily("");
    setCupType("");
    setLogOpen(true);
    setMetricEditor(null);
    setStepExpanded(true);
    setGuideItemId(null);
    setDismissedGuideId(null);
    setGuideVisualOpen(false);
    setSplitGuideTop(null);
  }, [procedure]);
  useEffect(() => {
    if (procedure !== "tka" || !selectedImplantId) return;
    const selectedCatalogItem = catalog.find(
      (item) => item.id === selectedImplantId && item.type === "knee",
    );
    if (selectedCatalogItem) {
      setKneeComponent(getKneeComponent(selectedCatalogItem));
    }
  }, [catalog, procedure, selectedImplantId]);
  // A knee already planned in Coronal Alignment or Reseksi Tulang does not need
  // the native guide opened on top; it stays available from the wizard button.
  const plannedElsewhere = procedure === "tka" && Boolean(session.coronalCases || session.bonePlans);
  useEffect(() => {
    if (!enabled || procedure !== "tka" || !hasImage || session.step === 0) {
      primaryWizardRef.current = null;
      return;
    }
    const key = [imageName, session.side, session.tkaImageMode].join("|");
    if (coronalActive) primaryWizardRef.current = key;
    if (session.step !== 1 || !canProceed || coronalActive || bonePanel || activeAnalysisItemComplete || primaryWizardRef.current === key) return;
    primaryWizardRef.current = key;
    setSheet(null);
    setWorkflowOpen(false);
    openCoronal?.();
  }, [enabled, procedure, hasImage, session.step, session.side, session.tkaImageMode, imageName, canProceed, coronalActive, bonePanel, activeAnalysisItemComplete, openCoronal]);
  useEffect(() => {
    const hipGuidePreview = procedure === "hip" && canProceed && session.step === 0;
    if (
      !enabled || procedure === "tka" || plannedElsewhere ||
      (session.step !== 1 && !hipGuidePreview) ||
      !activeAnalysisItem ||
      activeAnalysisItem.complete ||
      dismissedGuideId === activeAnalysisItem.id
    )
      return;
    setGuideItemId(activeAnalysisItem.id);
    const splitGuide = activeAnalysisItem.id === "hallux-valgus" ||
      activeAnalysisItem.guideView === "ap_tka_long_leg" || activeAnalysisItem.guideView === "ap_tka_knee" ||
      activeAnalysisItem.guideView === "ap_pelvis_cartoon";
    setGuideMinimized(!splitGuide);
    setGuideVisualOpen(splitGuide);
    setGuideStepIndex(0);
    if (splitGuide) setSheet(null);
  }, [activeAnalysisItem?.id, canProceed, dismissedGuideId, enabled, procedure, session.step]);
  useEffect(() => {
    // Coronal Alignment places its own landmarks. Keep the native guide available
    // from its resume button instead of letting it cover the canvas on close.
    if (!coronalActive || !activeAnalysisItem || activeAnalysisItem.complete) return;
    setDismissedGuideId(activeAnalysisItem.id);
    setGuideItemId(null);
  }, [coronalActive, activeAnalysisItem?.id, session.step]);
  useEffect(() => {
    // The effect above only auto-opens the guide for items that aren't
    // complete yet — "pelvic" already is by the time "Lanjutkan ke
    // Detailed" / "Tambahkan" (a missing line) gets clicked, so nothing
    // would otherwise reopen the reference-image panel for that add-on
    // sub-task. XrayCalibrationWorkspace.js bumps this counter to ask for
    // it explicitly; 0 (the initial value) is a no-op so this doesn't fire
    // on mount.
    if (!openHipGuideSignal) return;
    setGuideItemId("pelvic");
    setDismissedGuideId(null);
    setGuideMinimized(false);
    setGuideVisualOpen(true);
    setGuideStepIndex(0);
    setSheet(null);
  }, [openHipGuideSignal]);
  useEffect(() => {
    if (!Number.isFinite(liveGuideStep) || guideSteps.length === 0) return;
    setGuideStepIndex(Math.min(liveGuideStep, guideSteps.length - 1));
  }, [guideItemId, guideSteps.length, liveGuideStep]);
  useEffect(() => {
    if (guideItem?.complete && !guideItem.active && (!activeAnalysisItem || activeAnalysisItem.complete)) {
      setGuideItemId(null);
      setDismissedGuideId(null);
    }
  }, [guideItem?.id, guideItem?.complete, guideItem?.active, activeAnalysisItem?.id, activeAnalysisItem?.complete]);
  useEffect(() => {
    const previous = previousAnalysisRef.current;
    const analysisAdvanced =
      previous.procedure === procedure &&
      previous.signature &&
      previous.signature !== analysisSignature;
    previousAnalysisRef.current = { procedure, signature: analysisSignature };
    if (!enabled || procedure === "tka" || session.step !== 1 || !analysisAdvanced) return;
    setStepExpanded(true);
    setWorkflowOpen(true);
    const splitGuide = activeAnalysisItemId === "hallux-valgus" ||
      activeAnalysisItem?.guideView === "ap_tka_long_leg" || activeAnalysisItem?.guideView === "ap_tka_knee" ||
      activeAnalysisItem?.guideView === "ap_pelvis_cartoon";
    if (!(plannedElsewhere && !guideItemId) && activeAnalysisItemId && !activeAnalysisItemComplete && dismissedGuideId !== activeAnalysisItemId) {
      setGuideItemId(activeAnalysisItemId);
      setGuideMinimized(!splitGuide);
      setGuideVisualOpen(splitGuide);
    }
    if (!splitGuide && window.matchMedia("(max-width: 1199px)").matches) {
      setSheet("workflow");
    } else if (splitGuide) {
      setSheet(null);
    }
  }, [
    activeAnalysisItemComplete,
    activeAnalysisItemId,
    analysisSignature,
    dismissedGuideId,
    enabled,
    procedure,
    session.step,
  ]);
  useEffect(() => {
    if (
      !enabled ||
      session.step !== 0 ||
      !canProceed ||
      session.completedSteps?.includes(0)
    )
      return;
    const next = completePlanningStep(session, 0, 1);
    onSession(next);
    setStepExpanded(true);
    setWorkflowOpen(true);
    if (procedure !== "foot" && procedure !== "tka" && window.matchMedia("(max-width: 1199px)").matches) {
      setSheet("workflow");
    }
  }, [canProceed, enabled, onSession, session]);
  useEffect(() => {
    if (
      !enabled ||
      session.step !== 1 ||
      requiredAnalysisTools.length === 0 ||
      requiredAnalysisDoneCount !== requiredAnalysisTools.length ||
      session.completedSteps?.includes(1)
    )
      return;
    const initial = capturePlanningInitial(rows);
    if (!initial) return;
    onSession(completePlanningStep({ ...session, initial }, 1, 2));
    setStepExpanded(true);
    if (!coronalActive) setWorkflowOpen(true);
    setGuideItemId(null);
    if (!coronalActive && window.matchMedia("(max-width: 1199px)").matches) setSheet("workflow");
  }, [
    requiredAnalysisDoneCount,
    requiredAnalysisTools.length,
    enabled,
    onSession,
    rows,
    session,
  ]);
  useEffect(() => {
    if (!sheet) return;
    const handler = (event) => {
      if (event.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", handler);
    sheetRef.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", handler);
  }, [sheet]);

  const toggleGroupSelection = (key) => {
    setGroupSelection((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
  };

  const openGrouping = () => {
    onDismissOverlap();
    setGroupSelection(selectedGroupKeys);
    setGroupEditorOpen(true);
    setSheet(null);
    setMoreOpen(false);
  };

  useEffect(() => {
    if (!enabled || !hasImage || !actions.groupObjects) return;
    const handler = (event) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) ||
          event.altKey || event.shiftKey || event.key.toLowerCase() !== "g") return;
      if (event.target.closest?.("textarea, select, [contenteditable], input:not([type=checkbox])") ||
          event.target.closest?.("dialog[open]")) return;
      event.preventDefault();
      if (event.repeat) return;
      const keys = groupEditorOpen ? groupSelection : selectedGroupKeys;
      if (keys.length < 2) {
        if (!groupEditorOpen) openGrouping();
        return;
      }
      if (actions.groupObjects({ objectKeys: keys })) setGroupEditorOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [actions.groupObjects, enabled, hasImage, groupEditorOpen, groupSelection, selectedGroupKeys]);

  if (!enabled) return children;

  const activate = (action) => {
    setSheet(null);
    setMoreOpen(false);
    action?.();
  };
  const openReportExport = () => activate(() => setExportOpen(true));
  const runCalibrated = (action) => {
    setSheet(null);
    setMoreOpen(false);
    if (!hasImage) {
      actions.upload?.();
      return false;
    }
    if (!calibrated) {
      actions.calibrate?.();
      return false;
    }
    action?.();
    return true;
  };
  const selectImplantTemplate = (itemId) => {
    onSelectImplant(itemId);
    onSelectLayer?.(null);
  };
  const openPrimaryCoronal = (tab) => {
    setSheet(null);
    setWorkflowOpen(false);
    setGuideItemId(null);
    setDismissedGuideId(null);
    openCoronal?.(tab);
  };
  const startAnalysisTool = (item) => {
    if (procedure === "tka") {
      openPrimaryCoronal();
      return true;
    }
    if (!item) return false;
    return runCalibrated(() => {
      if (session.step !== 1) onSession({ ...session, step: 1 });
      if (item.complete) {
        setSheet(null);
        setGuideItemId(null);
        setDismissedGuideId(item.id);
        item.action?.();
        return;
      }
      // Match openAnalysisGuide: the floating guide panel takes over once a
      // tool is active, so the Workflow sheet underneath it closes instead
      // of both staying open and stacking on a small mobile screen.
      setSheet(null);
      setGuideItemId(item.id);
      setDismissedGuideId(null);
      setGuideMinimized(false);
      setGuideVisualOpen(Boolean(item.guideView));
      setSplitGuideTop(null);
      setGuideStepIndex(0);
      item.action?.();
    });
  };
  const openAnalysisGuide = (item) => {
    if (procedure === "tka") return openPrimaryCoronal();
    if (!item) return;
    if (!item.active) {
      startAnalysisTool(item);
      return;
    }
    setSheet(null);
    setGuideItemId(item.id);
    setDismissedGuideId(null);
    setGuideMinimized(false);
    setGuideVisualOpen(Boolean(item.guideView));
    setGuideStepIndex(item.liveProgress?.current || 0);
  };
  const dismissAnalysisGuide = () => {
    setDismissedGuideId(guideItem.id);
    setGuideItemId(null);
  };
  const resumeAnalysisGuide = () => {
    if (procedure === "tka") return openPrimaryCoronal();
    if (!resumeGuideItem) return;
    if (!dismissedGuideItem) {
      openAnalysisGuide(resumeGuideItem);
      return;
    }
    setSheet(null);
    setGuideItemId(resumeGuideItem.id);
    setDismissedGuideId(null);
    setGuideMinimized(false);
    setGuideVisualOpen(Boolean(resumeGuideItem.guideView));
    setGuideStepIndex(resumeGuideItem.liveProgress?.current || 0);
  };
  const startSplitGuideDrag = (event) => {
    if (event.button !== 0) return;
    const guide = event.currentTarget.closest("aside");
    const canvas = guide?.parentElement;
    if (!guide || !canvas) return;
    const canvasRect = canvas.getBoundingClientRect();
    const guideRect = guide.getBoundingClientRect();
    const figure = canvas.querySelector("[data-landmark-figure]");
    const guideHeight = Math.max(guideRect.height, figure?.getBoundingClientRect().height || 0);
    splitGuideDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTop: guideRect.top - canvasRect.top,
      maxTop: Math.max(0, canvasRect.height - guideHeight),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const moveSplitGuideDrag = (event) => {
    const current = splitGuideDragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    setSplitGuideTop(
      Math.max(0, Math.min(current.maxTop, current.startTop + event.clientY - current.startY)),
    );
  };
  const endSplitGuideDrag = (event) => {
    if (splitGuideDragRef.current?.pointerId === event.pointerId) {
      splitGuideDragRef.current = null;
    }
  };
  const revealWorkflow = () => {
    setWorkflowOpen(true);
    if (window.matchMedia("(max-width: 1199px)").matches) setSheet("workflow");
  };
  const finishStep = (index, patch = {}, nextStep = index + 1) => {
    onSession(completePlanningStep({ ...session, ...patch }, index, nextStep));
    setStepExpanded(true);
    revealWorkflow();
  };
  const saveInitial = () => {
    const initial = capturePlanningInitial(rows);
    if (initial) finishStep(1, { initial }, 2);
  };
  const changeStep = (index, toggle = false) => {
    if (index > 0 && hasImage && !calibrated) {
      runCalibrated();
      return;
    }
    const available =
      index === 0 ||
      completedSteps.has(index) ||
      (canProceed && index <= nextRequiredStep);
    if (!available) return;
    setStepExpanded((current) =>
      toggle && index === session.step ? !current : true,
    );
    onSession({ ...session, step: index });
  };
  const insertSelectedImplant = async () => {
    if (!selectedImplant || !calibrated || implantInsertPending.current) return;
    implantInsertPending.current = true;
    setImplantInsertBusy(true);
    setImplantInsertError("");
    try {
      const added = await onInsertImplant(selectedImplant.id);
      if (!added) {
        setImplantInsertError("Implant gagal dimuat. Coba lagi.");
        return;
      }
      setImplantBrowserOpen(false);
      finishStep(3, {}, 4);
    } catch {
      setImplantInsertError("Implant gagal dimuat. Coba lagi.");
    } finally {
      implantInsertPending.current = false;
      setImplantInsertBusy(false);
    }
  };

  const renderImplantList = (groupTha = false) => (
    <div className={styles.layerList}>
      {layers.length === 0 ? (
        <p className={styles.empty}>Belum ada implant atau potongan.</p>
      ) : (
        [
          ["hatch", "Arsiran reseksi"],
          ["crop", "Potongan"],
          ["implant", "Implant"],
        ].map(([kind, label]) => {
          const items = layers.filter((layer) => layer.kind === kind);
          if (!items.length) return null;

          const groupsByLayer = new Map();
          if (groupTha && kind === "implant") {
            for (const group of thaGroups) {
              const members = items.filter((layer) => group.memberIds.includes(layer.id) &&
                /^tha-v5-(liner|head-|stem-)/.test(layer.implantLibraryItem?.id || ""));
              if (members.length > 1) {
                for (const member of members) groupsByLayer.set(member.id, { group, members });
              }
            }
          }

          const renderLayer = (layer) => (
          <div key={layer.id} className={styles.layerRow} data-selected={layer.id === selectedLayerId}>
            <button
              type="button"
              className={styles.layerName}
              aria-pressed={layer.id === selectedLayerId}
              title={layer.name}
              onClick={() => {
                if (isCompactLayout) {
                  onSelectLayer(layer.id);
                  setExpanded(false);
                  const hasImplantControls = layer.cupConfig || layer.tkaModelConfig || thaGroups.some((group) => group.memberIds.includes(layer.id));
                  setSheet((current) => current === "log" && hasImplantControls ? current : "selection");
                } else {
                  activate(() => onSelectLayer(layer.id));
                }
              }}
            >
              <span>{layer.kind === "hatch" && <ResectionHatchIcon size={16}/>} {layer.name}</span>
              <small>
                {layer.size} / {layer.rotation}
                {layer.rotationLocked ? " / Sudut locked" : ""}
              </small>
            </button>
            <Action
              icon={layer.hidden ? EyeOff : Eye}
              aria-label={`${layer.hidden ? "Tampilkan" : "Sembunyikan"} ${layer.name}`}
              onClick={() => onUpdateLayer(layer.id, { hidden: !layer.hidden })}
            />
            <Action
              icon={layer.locked ? Lock : LockOpen}
              title="Lock scale"
              aria-label={`${layer.locked ? "Unlock scale" : "Lock scale"} ${layer.name}`}
              onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
            />
            {kind === "implant" && !groupsByLayer.has(layer.id) && (
              <Action
                icon={Replace}
                title={layer.tkaModelConfig ? `Ganti implan ${layer.name}` : `Ganti layer ${layer.name}`}
                aria-label={layer.tkaModelConfig ? `Ganti implan ${layer.name}` : `Ganti layer ${layer.name}`}
                className={styles.replaceLayerAction}
                disabled={!hasImage || !calibrated || (layer.tkaModelConfig ? actions.tkaModelBusy : !actions.implantLibrary)}
                onClick={() =>
                  activate(() => {
                    onSelectLayer(layer.id);
                    if (layer.tkaModelConfig) setTkaModelDialog({ layer });
                    else actions.implantLibrary?.();
                  })
                }
              >
                <span>{layer.tkaModelConfig ? "Ganti implan" : "Ganti layer"}</span>
              </Action>
            )}
            {layer.id === selectedLayerId && <div className={styles.layerStackActions} aria-label={`Urutan ${layer.name}`}>
              <Action icon={ChevronsUp} title="Paling depan" aria-label={`${layer.name}: paling depan`} onClick={() => onMoveLayer?.(layer.id, "front")} />
              <Action icon={ArrowUp} title="Naik satu layer" aria-label={`${layer.name}: naik satu layer`} onClick={() => onMoveLayer?.(layer.id, "up")} />
              <Action icon={ArrowDown} title="Turun satu layer" aria-label={`${layer.name}: turun satu layer`} onClick={() => onMoveLayer?.(layer.id, "down")} />
              <Action icon={ChevronsDown} title="Paling belakang" aria-label={`${layer.name}: paling belakang`} onClick={() => onMoveLayer?.(layer.id, "back")} />
            </div>}
          </div>
          );

          return <section key={kind} className={styles.layerGroup} aria-label={label}>
            <h3>{label}<span>{items.length}</span></h3>
            {items.map((layer) => {
              const entry = groupsByLayer.get(layer.id);
              if (!entry) return renderLayer(layer);
              if (layer.id !== entry.members[0].id) return null;
              const { group, members } = entry;
              return (
                <details className={styles.thaLayerGroup} key={`tha-layers-${group.id}`}>
                  <summary>
                    <span>Grup THA 3D</span>
                    <small>NMHSS {group.settings.stemSize} · Head Ø{group.settings.headSize} mm</small>
                  </summary>
                  {members.map(renderLayer)}
                </details>
              );
            })}
          </section>;
        })
      )}
    </div>
  );

  const showResectionAdjust = id => {
    onSelectLayer?.(id);
    if (isCompactLayout) {
      setExpanded(false);
      setSheet("selection");
    } else {
      setRightPanelCollapsed(false);
      setLogOpen(false);
    }
  };
  const dragFromResectionList = (id,phase,event)=>{
    if(phase==="start") {
      resectionListDragging.current=true;
      setSheet(null);
    }
    const accepted=onDragResectionLayer?.(id,phase,event);
    if(!accepted||phase==="end"||phase==="cancel")resectionListDragging.current=false;
    return accepted;
  };
  const resectionLayers = layers.filter(layer => layer.resectionBone);
  const activeResectionBone = selectedLayer?.resectionBone;
  const primaryResectionLayers = dockLayersOpen && (
    <div className={styles.primaryResectionLayers} aria-label="Layer tulang dan arsiran">
      <small className={styles.resectionHint}>Geser ke kanvas · klik 2× untuk individual</small>
      {["femur", "tibia", "combined"].map(bone => {
        const items = resectionLayers.filter(layer => layer.resectionBone === bone);
        if (!items.length) return null;
        return <section key={bone} data-bone={bone} data-related={activeResectionBone === bone}>
          <strong>{bone === "femur" ? "Femur" : bone === "tibia" ? "Tibia" : "Gabungan"}</strong>
          {items.sort((a,b) => Number(a.kind === "hatch") - Number(b.kind === "hatch")).map(layer => (
            <div key={layer.id} className={styles.primaryResectionRow} data-selected={selectedLayerId === layer.id} data-hidden={layer.hidden||undefined}>
              <ResectionLayerDragButton layer={layer} className={styles.resectionDragButton}
                selected={selectedLayerId===layer.id} onSelect={showResectionAdjust} onDrag={dragFromResectionList} onIsolate={onIsolateLayer}>
                {layer.kind === "hatch" ? <ResectionHatchIcon size={16}/> : <Bone size={15}/>}
                <span>{layer.kind === "hatch" ? "Arsiran" : "Real Cut"}
                  {individualLayerId===layer.id ? <small className={styles.resectionIndividual}>Individual</small> : layer.groupId ? <small className={styles.resectionIndividual}>Grup</small> : null}
                  {items.filter(item=>item.kind===layer.kind).length>1&&layer.resectionScope&&<small className={styles.resectionScope}>{layer.resectionScope.startsWith("left")?"Kiri":"Kanan"} · {layer.resectionScope.endsWith("-ap")?"AP":"Long Leg"}</small>}
                </span>
                <Move className={styles.resectionDragGrip} size={16} aria-hidden="true"/>
              </ResectionLayerDragButton>
              <Action icon={layer.hidden ? EyeOff : Eye} aria-label={(layer.hidden ? "Tampilkan " : "Sembunyikan ") + layer.name}
                onClick={() => onUpdateLayer(layer.id, {hidden: !layer.hidden})}/>
            </div>
          ))}
        </section>;
      })}
    </div>
  );
  const implantList = renderImplantList();
  const layerSection = <div className={styles.layerSection}>
    <div className={styles.sectionHeading}><strong>Layer</strong><span>{layers.length}</span></div>
    {implantList}
  </div>;

  const tkaModeSelector = procedure === "tka" && (
    <div className={styles.tkaImageMode} role="group" aria-label="Jenis foto TKA">
      {[["long-leg", "Long Leg"], ["ap", "AP Knee"]].map(([value, label]) => (
        <button key={value} type="button" aria-pressed={(session.tkaImageMode || "long-leg") === value}
          onClick={() => {
            if ((session.tkaImageMode || "long-leg") === value) return;
            setGuideItemId(null);
            setDismissedGuideId(null);
            onSession({ ...session, tkaImageMode: value, step: canProceed ? 1 : 0 });
          }}>{label}</button>
      ))}
    </div>
  );
  const workflow = (
    <>
      <div className={styles.panelHeading}>
        <div>
          <small>
            {procedure === "tka"
              ? "TOTAL KNEE ARTHROPLASTY"
              : procedure === "foot"
                ? "HALLUX VALGUS"
                : "TOTAL HIP ARTHROPLASTY"}
          </small>
          <h2>{reference.fullLabel}</h2>
        </div>
        <Action
          icon={PanelLeftClose}
          className={styles.desktopOnly}
          onClick={() => setWorkflowOpen(false)}
          aria-label="Tutup workflow"
        />
      </div>
      <div className={styles.workflowBody}>
        {tkaModeSelector}
        <ol className={styles.steps} aria-label="Planning workflow">
          {reference.workflow.map((item, index) => (
            <li key={item.title}>
              <button
                type="button"
                aria-current={session.step === index ? "step" : undefined}
                id={`workflow-step-${procedure}-${index}`}
                aria-expanded={session.step === index && stepExpanded}
                aria-controls={`workflow-content-${procedure}-${index}`}
                aria-disabled={
                  index > 0 &&
                  (!canProceed ||
                    (!completedSteps.has(index) && index > nextRequiredStep))
                }
                title={index > 0 && !canProceed ? prerequisites : item.title}
                onClick={() => changeStep(index, true)}
              >
                <span className={styles.stepNumber}>{index + 1}</span>
                <span>
                  {item.title}
                  <small>
                    {session.step === index
                      ? "In progress"
                      : completedSteps.has(index)
                        ? "Completed"
                        : index > 0 && (!canProceed || index > nextRequiredStep)
                          ? "Complete previous step"
                          : "Pending"}
                  </small>
                </span>
                {completedSteps.has(index) && session.step !== index && (
                  <Check size={18} />
                )}
                {index > 0 &&
                  (!canProceed ||
                    (!completedSteps.has(index) &&
                      index > nextRequiredStep)) && <Lock size={15} />}
                {session.step === index &&
                  (stepExpanded ? (
                    <ChevronDown size={14} />
                  ) : (
                    <ChevronRight size={14} />
                  ))}
              </button>
              {session.step === index && stepExpanded && (
                <div
                  className={styles.stepContent}
                  id={`workflow-content-${procedure}-${index}`}
                  role="region"
                  aria-labelledby={`workflow-step-${procedure}-${index}`}
                >
                  {session.step === 0 && (
                    <>
                      <div className={styles.buttonGrid}>
                        <Action
                          icon={ImagePlus}
                          onClick={() => activate(actions.upload)}
                        >
                          Upload X-ray
                        </Action>
                        <Action
                          icon={FileUp}
                          onClick={() => activate(actions.importJson)}
                        >
                          Buka proyek (JSON)
                        </Action>
                        <Action
                          icon={CloudUpload}
                          onClick={() => activate(actions.library)}
                        >
                          Buka Drive
                        </Action>
                      </div>
                      <p className={styles.fileName}>
                        {imageName || "Belum ada gambar"}
                      </p>
                      <fieldset className={styles.setupFields}>
                        <legend>Body side & calibration</legend>
                        <div className={styles.segment} aria-label="Body side">
                          {["left", "right"].map((side) => (
                            <Action
                              key={side}
                              active={session.side === side}
                              aria-pressed={session.side === side}
                              onClick={() =>
                                onSession(
                                  session.side === side
                                    ? session
                                    : {
                                        ...session,
                                        side,
                                        step: 0,
                                        bindings: {},
                                        initial: null,
                                        completedSteps: [],
                                      },
                                )
                              }
                            >
                              {side === "left" ? "L / Left" : "R / Right"}
                            </Action>
                          ))}
                        </div>
                        <Action
                          icon={Ruler}
                          className={
                            calibrated ? styles.success : styles.warning
                          }
                          disabled={!hasImage}
                          onClick={() => activate(actions.calibrate)}
                        >
                          {calibrated
                            ? "Skala terkalibrasi"
                            : "Kalibrasi marker"}
                        </Action>
                        <Action
                          icon={Layers}
                          disabled={!hasImage}
                          onClick={() => runCalibrated(actions.implantLibrary)}
                        >
                          Langsung ke Implant Template
                        </Action>
                      </fieldset>
                      {!canProceed && (
                        <p className={styles.prerequisite} role="status">
                          {prerequisites}
                        </p>
                      )}
                    </>
                  )}
                  {session.step === 1 && (
                    <>
                      <div className={styles.analysisHeading}>
                        <span>
                          {procedure === "tka"
                            ? "Coronal Alignment"
                            : procedure === "foot"
                              ? "Hallux Angle Analysis"
                              : "Pelvic Analysis"}
                        </span>
                        <strong>
                          {session.side === "left" ? "L / Left" : "R / Right"} ·{" "}
                          {requiredAnalysisDoneCount}/{requiredAnalysisTools.length} utama
                        </strong>
                      </div>
                      <ol className={styles.analysisSteps}>
                        {analysisTools.map((item, index) => {
                          const current =
                            Boolean(item.active) || guideItemId === item.id;
                          const available =
                            hasImage &&
                            Boolean(session.side) &&
                            item.available !== false;
                          const itemGuideSteps = item.guideSteps || [];
                          const completedLandmarks =
                            item.liveProgress?.current ??
                            (item.complete ? itemGuideSteps.length : 0);
                          const activeLandmark =
                            itemGuideSteps[
                              Math.min(
                                completedLandmarks,
                                Math.max(0, itemGuideSteps.length - 1),
                              )
                            ] || null;
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                disabled={!available}
                                aria-current={current ? "step" : undefined}
                                onClick={() => openAnalysisGuide(item)}
                              >
                                <span className={styles.analysisNumber}>
                                  {item.complete ? (
                                    <Check size={14} />
                                  ) : (
                                    index + 1
                                  )}
                                </span>
                                <span>
                                  <strong>{item.label}</strong>
                                  <small>{item.instruction}</small>
                                </span>
                                {(item.progress || item.required === false) && (
                                  <em>
                                    {item.progress || "Opsional"}
                                  </em>
                                )}
                                {!available && <Lock size={13} />}
                                {current && !item.complete && (
                                  <ArrowRight size={14} />
                                )}
                              </button>
                              {procedure !== "tka" && current &&
                                itemGuideSteps.length > 0 && (
                                  <div className={styles.inlineLandmarkWizard}>
                                    <div className={styles.inlineWizardStatus}>
                                      <span>
                                        {item.complete
                                          ? "Selesai"
                                          : `Titik ${Math.min(completedLandmarks + 1, itemGuideSteps.length)} dari ${itemGuideSteps.length}`}
                                      </span>
                                      <strong>
                                        {item.complete
                                          ? "Semua landmark tersimpan"
                                          : `${activeLandmark?.shortLabel || ""} · ${activeLandmark?.label || "Pilih landmark"}`}
                                      </strong>
                                    </div>
                                    {item.id === "pelvic" &&
                                      onHipWizardStartChoice &&
                                      completedLandmarks === 0 &&
                                      !item.complete && (
                                        <div className={styles.inlineWizardModeToggle}>
                                          <p>Mulai dengan:</p>
                                          {[
                                            { value: "normal", label: "Normal (14 titik)" },
                                            { value: "ddh", label: "DDH / Abnormal (26 titik)" },
                                          ].map((option) => (
                                            <button
                                              key={option.value}
                                              type="button"
                                              onClick={() => onHipWizardStartChoice(option.value)}
                                            >
                                              {option.label}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    <div
                                      className={styles.inlineWizardProgress}
                                      aria-hidden="true"
                                    >
                                      <span
                                        style={{
                                          width: `${itemGuideSteps.length ? (completedLandmarks / itemGuideSteps.length) * 100 : 0}%`,
                                        }}
                                      />
                                    </div>
                                    <ol
                                      className={styles.inlineLandmarkSteps}
                                      aria-label={`Urutan landmark ${item.label}`}
                                    >
                                      {itemGuideSteps.map((step, stepIndex) => {
                                        const state =
                                          stepIndex < completedLandmarks ||
                                          item.complete
                                            ? "done"
                                            : stepIndex === completedLandmarks
                                              ? "active"
                                              : "pending";
                                        const canFocusPoint =
                                          state === "done" &&
                                          !item.complete &&
                                          Boolean(item.onFocusPoint);
                                        return (
                                          <li
                                            key={step.id}
                                            data-state={state}
                                            data-focusable={canFocusPoint || undefined}
                                            role={canFocusPoint ? "button" : undefined}
                                            tabIndex={canFocusPoint ? 0 : undefined}
                                            onClick={
                                              canFocusPoint
                                                ? () => item.onFocusPoint(stepIndex)
                                                : undefined
                                            }
                                            onKeyDown={
                                              canFocusPoint
                                                ? (event) => {
                                                    if (event.key === "Enter" || event.key === " ") {
                                                      event.preventDefault();
                                                      item.onFocusPoint(stepIndex);
                                                    }
                                                  }
                                                : undefined
                                            }
                                            aria-label={
                                              canFocusPoint
                                                ? `Perbesar dan edit ulang titik ${step.shortLabel}`
                                                : undefined
                                            }
                                            ref={
                                              state === "active"
                                                ? (el) =>
                                                    el?.scrollIntoView({
                                                      block: "nearest",
                                                      behavior: "smooth",
                                                    })
                                                : undefined
                                            }
                                          >
                                            <span>
                                              {state === "done" ? (
                                                <Check size={10} />
                                              ) : (
                                                stepIndex + 1
                                              )}
                                            </span>
                                            <div>
                                              <strong>{step.shortLabel}</strong>
                                              <small>{step.label}</small>
                                            </div>
                                          </li>
                                        );
                                      })}
                                    </ol>
                                  </div>
                                )}
                            </li>
                          );
                        })}
                      </ol>
                      {procedure === "tka" && <Action icon={Scissors} disabled={!hasImage || !session.side}
                        onClick={() => openPrimaryCoronal("Simulasi")}>Rencana potongan</Action>}
                      <div className={styles.analysisBypass}>
                        <span>
                          Analysis bersifat opsional untuk templating cepat.
                        </span>
                        <Action
                          icon={Layers}
                          disabled={!hasImage}
                          onClick={() => runCalibrated(actions.implantLibrary)}
                        >
                          Buka Implant Template
                        </Action>
                      </div>
                      <Action
                        icon={Target}
                        disabled={!rows.some((row) => row.value !== null)}
                        onClick={saveInitial}
                      >
                        {session.initial
                          ? "Rekam ulang Initial"
                          : "Rekam Initial"}
                      </Action>
                      {session.initial && (
                        <p className={styles.saved}>
                          <Check size={14} />
                          Initial tersimpan
                        </p>
                      )}
                    </>
                  )}
                  {session.step === 2 && (
                    <>
                      {procedure === "tka" && (
                        <section className={styles.tkaPlanSummary}>
                          <header>
                            <span>Coronal Alignment</span>
                            <strong>{coronalSummary?.progress.complete ? "Landmark lengkap" : "Landmark belum lengkap"}</strong>
                          </header>
                          <div className={styles.tkaCutGrid}>
                            {coronalSummary?.metrics.filter(row => ["aLDFA", "aMPTA", "mFCL", "lFCL", "mTCL", "lTCL"].includes(row.metric)).map(row => (
                              <div key={row.metric}><span>{row.label}</span><strong>{row.value.toFixed(1)} {row.unit === "deg" ? "°" : row.unit}</strong></div>
                            ))}
                          </div>
                          <Action icon={Scissors} onClick={() => openPrimaryCoronal("Simulasi")}>Rencana potongan</Action>
                          <Action icon={BoneCuttingIcon} aria-label="Reseksi Tulang" title="Reseksi Tulang" onClick={openBone}>{isCompactLayout ? "Reseksi" : "Reseksi Tulang"}</Action>
                        </section>
                      )}
                      <Action
                        icon={SlidersHorizontal}
                        onClick={() => {
                          setLogTab("measurements");
                          if (sheet) setSheet("log");
                          else setLogOpen(true);
                        }}
                      >
                        Correction Settings
                      </Action>
                      <div className={styles.buttonGrid}>
                        <Action
                          icon={SlidersHorizontal}
                          onClick={() => activate(actions.properties)}
                        >
                          Properties
                        </Action>
                        <Action
                          icon={Layers}
                          onClick={() => runCalibrated(actions.freeCut)}
                        >
                          Free Cut
                        </Action>
                      </div>
                      {guides.map((guide) => (
                        <div className={styles.logNote} key={guide.id}>
                          {guide.label}
                          <strong>{guide.angle}</strong>
                        </div>
                      ))}
                    </>
                  )}
                  {session.step === 3 &&
                    (procedure === "foot" ? (
                      <div className={styles.controls}>
                        <p>
                          Pilih Hallux Valgus Angles untuk membuat ulang correction
                          lines. Setiap axis dan sudut dapat diedit langsung dari
                          canvas atau Planning Log.
                        </p>
                        <Action
                          icon={Target}
                          onClick={() => startAnalysisTool(analysisTools[0])}
                        >
                          Buat ulang correction lines
                        </Action>
                        <Action
                          icon={SlidersHorizontal}
                          onClick={() => activate(actions.properties)}
                        >
                          Object settings
                        </Action>
                      </div>
                    ) : (
                    <div className={styles.controls}>
                      {procedure === "tka" && (
                        <div
                          className={styles.kneeComponentTabs}
                          role="tablist"
                          aria-label="Knee implant component"
                        >
                          {KNEE_COMPONENTS.map((item) => (
                            <button
                              type="button"
                              key={item.key}
                              data-active={kneeComponent === item.key}
                              role="tab"
                              aria-selected={kneeComponent === item.key}
                              onClick={() => {
                                setKneeComponent(item.key);
                                setBrand("");
                                setSystem("");
                                const firstItem = available.find(
                                  (implant) =>
                                    getKneeComponent(implant) === item.key,
                                );
                                if (firstItem)
                                  selectImplantTemplate(firstItem.id);
                              }}
                            >
                              <img src={item.icon} alt="" />
                              <span>
                                <strong>{item.label}</strong>
                                <small>
                                  {kneeComponentCounts[item.key] || 0} template
                                </small>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      <label>
                        Manufacturer
                        <select
                          value={brand}
                          onChange={(e) => {
                            setBrand(e.target.value);
                            setSystem("");
                          }}
                        >
                          <option value="">Semua produsen</option>
                          {brands.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Product
                        <select
                          value={system}
                          onChange={(e) => setSystem(e.target.value)}
                        >
                          <option value="">Semua produk</option>
                          {systems.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      {procedure === "hip" && (
                        <label>
                          Component
                          <select
                            value={component}
                            onChange={(e) => setComponent(e.target.value)}
                          >
                            <option value="">Cup & Stem</option>
                            <option value="cup">Cup</option>
                            <option value="stem">Stem</option>
                          </select>
                        </label>
                      )}
                      <label>
                        Template / Size
                        <select
                          value={selectedImplant?.id || ""}
                          onChange={(e) =>
                            selectImplantTemplate(e.target.value)
                          }
                        >
                          <option value="">Pilih template</option>
                          {choices.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {selectedImplant && (
                        <div className={styles.implantPreview}>
                          <img
                            src={selectedImplant.imageSrc}
                            alt={selectedImplant.label}
                          />
                          <span>
                            {selectedImplant.system}
                            <strong>Size {selectedImplant.size}</strong>
                          </span>
                        </div>
                      )}
                      <Action
                        icon={Plus}
                        disabled={!calibrated || !selectedImplant || implantInsertBusy}
                        onClick={insertSelectedImplant}
                      >
                        {implantInsertBusy ? "Memuat..." : "Tambah implan"}
                      </Action>
                      {implantInsertError && <p role="alert">{implantInsertError}</p>}
                      <Action
                        icon={Layers}
                        onClick={() => activate(actions.implantLibrary)}
                      >
                        Library & layer settings
                      </Action>
                    </div>
                    ))}
                  {session.step === 4 &&
                    (procedure === "foot" ? (
                      <label className={styles.fieldLabel}>
                        Catatan correction planning
                        <RichTextEditor
                          value={note}
                          onChange={onNote}
                          minHeightClass="min-h-[80px]"
                        />
                      </label>
                    ) : (
                      implantList
                    ))}
                  {session.step === 5 && (
                    <>
                      <label className={styles.fieldLabel}>
                        Catatan teknik & rencana
                        <RichTextEditor
                          value={note}
                          onChange={onNote}
                          minHeightClass="min-h-[80px]"
                        />
                      </label>
                      <div className={styles.buttonGrid}>
                        <Action
                          icon={FileText}
                          onClick={openReportExport}
                          disabled={!hasImage}
                        >
                          Ekspor laporan
                        </Action>
                        <Action
                          icon={Save}
                          onClick={actions.saveLocal}
                          disabled={!hasImage}
                        >
                          Simpan proyek
                        </Action>
                        <Action
                          icon={FileUp}
                          onClick={actions.importJson}
                        >
                          Buka proyek (JSON)
                        </Action>
                        <Action
                          icon={CloudUpload}
                          onClick={() => activate(actions.saveCloud)}
                          disabled={!hasImage}
                        >
                          Google Drive
                        </Action>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.stepFooter}>
        <Action
          icon={ChevronLeft}
          aria-label="Langkah sebelumnya"
          disabled={session.step === 0}
          onClick={() => changeStep(session.step - 1)}
        />
        <Action
          icon={session.step === 5 ? FileText : ArrowRight}
          disabled={
            !canProceed ||
            (session.step === 1 && !session.initial) ||
            session.step === 3
          }
          onClick={() =>
            session.step === 5
              ? openReportExport()
              : finishStep(session.step)
          }
        >
          {session.step === 5
            ? "Ekspor laporan"
            : session.step === 3
              ? "Masukkan implant"
              : "Selesai & Lanjut"}
        </Action>
      </div>
    </>
  );

  const activeCupControls = selectedLayer?.cupConfig && (
    <PlanningCupControls
      key={selectedLayer.id}
      layer={selectedLayer}
      busy={actions.cupPresetBusy}
      calibrated={calibrated}
      mmPerPixel={mmPerPixel}
      onApply={actions.addLeftCupPreset}
      onAppearanceChange={(patch) => onUpdateLayer(selectedLayer.id, patch)}
      onFlip={() => onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX })}
      onDuplicate={() => actions.duplicateCupLayer(selectedLayer.id)}
      onOpenSettings={() => openCupSettings(selectedLayer)}
    />
  );

  const showThaRom = activeThaGroup && procedure === "hip";
  const thaOrientation = showThaRom && !selectedLayer?.cupConfig && (
    selectedThaStem || selectedThaHead ? (
      <PlanningStemOrientation
        key={`tha-stem-${activeThaGroup.id}`}
        group={activeThaGroup}
        calibrated={calibrated}
        mmPerPixel={mmPerPixel}
        onChange={actions.queueStemOrientation}
        onRetry={actions.queueStemOrientation}
      />
    ) : (
      <PlanningThaOrientation
        key={`tha-orientation-${JSON.stringify([activeThaGroup.id, activeThaGroup.settings])}`}
        group={activeThaGroup}
        calibrated={calibrated}
        onApply={actions.updateThaOrientation}
      />
    )
  );

  const log = (
    <>
      <div className={styles.panelHeading}>
        <div>
          <small>
            {session.side
              ? `${session.side.toUpperCase()} SIDE`
              : "BODY SIDE BELUM DIPILIH"}
          </small>
          <h2>Planning Log</h2>
        </div>
        <div className={styles.panelHeadingActions}>
          <Action
            icon={ImagePlus}
            disabled={!hasImage || !actions.addPhoto}
            onClick={() => activate(actions.addPhoto)}
            aria-label="Tambah foto ke canvas"
            title="Tambah foto ke canvas"
          />
        </div>
      </div>
      <div className={styles.logBody}>
        <div
          className={styles.logTabs}
          role="tablist"
          aria-label="Planning log sections"
        >
          {[
            ["measurements", "Ukuran", Ruler, displayedMeasurementRows.length],
            ["implants", "Layer", Layers, layers.length],
            ["groups", "Grup", Link2, objectGroups.length],
            ["texts", "Teks", PencilLine, annotations.length],
            ["crops", "Potongan", ImagePlus, layers.filter((item) => item.kind === "crop").length],
          ].map(([key, label, TabIcon, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`planning-tab-${key}`}
              aria-controls="planning-log-content"
              aria-selected={logTab === key}
              onClick={() => {
                setLogTab(key);
                setMetricEditor(null);
              }}
            >
              <TabIcon size={14} aria-hidden="true" />
              <span>{label}</span>
              <small>{count}</small>
            </button>
          ))}
        </div>
        <div
          id="planning-log-content"
          role="tabpanel"
          aria-labelledby={`planning-tab-${logTab}`}
        >
          {logTab === "measurements" && (
            <>
              <div className={styles.measurementLogHeader}>
                <strong>{compactMeasurementLog ? "Pengukuran inti" : "Pengukuran"}</strong>
                {displayedMeasurementRows.length > 0 && !measurementSearch.trim() && (additionalMeasurementCount > 0 || showAllMeasurements) && (
                  <button type="button" aria-pressed={showAllMeasurements} onClick={() => setShowAllMeasurements((current) => !current)}>
                    {showAllMeasurements ? "Ringkas" : `Semua (+${additionalMeasurementCount})`}
                  </button>
                )}
              </div>
              {(!isCompactLayout || searchVisible) && (
                <label className={styles.logSearch}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Cari pengukuran"
                    placeholder="Cari pengukuran…"
                    autoFocus={isCompactLayout && measurementSearchOpen}
                    value={measurementSearch}
                    onChange={(event) => setMeasurementSearch(event.target.value)}
                  />
                </label>
              )}
              <div
                className={styles.measurementScroll}
                role="region"
                aria-label="Measurement values"
                tabIndex={0}
              >
                {compactMeasurementLog ? (
                  <ul className={styles.measurementList}>
                    {summaryMeasurementRows.map((row) => renderMeasurementRow(row, true))}
                    {!summaryMeasurementRows.length && <li className={styles.logEmpty}>Belum ada hasil pengukuran.</li>}
                  </ul>
                ) : <>
                {filteredMeasurementRows.length > 0 && (
                  <div className={styles.measurementTableHead} aria-hidden="true">
                    <span>Pengukuran</span><span>Nilai</span><span>Tipe</span>
                  </div>
                )}
                {["tka", "hip", "foot"].map((group) => {
                  const grouped = filteredMeasurementRows.filter((row) => row.landmarkGroup === group);
                  if (!grouped.length) return null;
                  const groupTogglable = getTogglableMeasurementRows(grouped);
                  const groupAllHidden = groupTogglable.length > 0 && groupTogglable.every((row) => row.sourceHidden);
                  const groupLabel = group === "tka" ? "TKA" : group === "hip" ? "HIP" : "Hallux";
                  const interlineRows = grouped.filter((row) => row.measurementKind === "interline");
                  const directRows = grouped.filter((row) => row.measurementKind !== "interline");
                  return (
                    <details key={group} className={styles.measurementGroup} data-landmark={group} open={showAllMeasurements || Boolean(measurementSearch.trim())}>
                      <summary>
                        <span className={styles.measurementGroupLabel}>
                          Landmark {groupLabel} <span>{grouped.length}</span>
                        </span>
                        {groupTogglable.length > 0 && (
                          <Action
                            icon={groupAllHidden ? EyeOff : Eye}
                            active={groupAllHidden}
                            className={styles.measurementGroupVisibility}
                            title={groupAllHidden ? `Tampilkan semua landmark ${groupLabel}` : `Sembunyikan semua landmark ${groupLabel}`}
                            aria-label={`${groupAllHidden ? "Tampilkan" : "Sembunyikan"} semua landmark ${groupLabel} di canvas`}
                            aria-pressed={groupAllHidden}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              toggleMeasurementGroupHidden(grouped);
                            }}
                          />
                        )}
                      </summary>
                      <ul className={styles.measurementList}>{directRows.map((row) => renderMeasurementRow(row))}</ul>
                      {interlineRows.length > 0 && (
                        <details className={styles.measurementGroup} data-landmark="interline" open={showAllMeasurements || Boolean(measurementSearch.trim())}>
                          <summary>
                            <span className={styles.measurementGroupLabel}>
                              Interline <span>{interlineRows.length}</span>
                            </span>
                          </summary>
                          <ul className={styles.measurementList}>{interlineRows.map((row) => renderMeasurementRow(row))}</ul>
                        </details>
                      )}
                    </details>
                  );
                })}
                <ul className={styles.measurementList}>
                  {filteredMeasurementRows.filter((row) => !row.landmarkGroup).map((row) => renderMeasurementRow(row))}
                  {filteredMeasurementRows.length === 0 && (
                    <li className={styles.logEmpty}>{measurementSearch.trim() ? "Pengukuran tidak ditemukan." : "Belum ada hasil pengukuran."}</li>
                  )}
                </ul>
                </>}
              </div>
              {metricEditor && (!isCompactLayout || metricEditor !== activeMeasurementRow?.key) && renderMetricEditorFor(metricEditor)}
              {!session.initial && (
                <Action
                  icon={Target}
                  disabled={!rows.some((r) => r.value !== null)}
                  onClick={saveInitial}
                >
                  Rekam Initial
                </Action>
              )}
              <details
                className={`${styles.logSection} ${styles.correctionSection}`}
              >
                <summary className={styles.correctionSummary}>
                  <h2>
                  {procedure === "tka"
                    ? "Correction Settings"
                    : procedure === "foot"
                      ? "Hallux Correction Lines"
                      : "Femoral Resection"}
                  </h2>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className={styles.correctionBody}>
                  {procedure === "tka" && (
                    <DistalFemurCutReference
                      angle={alignmentSettings?.femoralValgusAngleDeg}
                      estimated={alignmentSettings?.estimatedAp}
                      resectionMm={alignmentSettings?.femoralResectionMm ?? 9}
                    />
                  )}
                  {correctionControls}
                </div>
              </details>
            </>
          )}
          {logTab === "implants" && (
            <section className={styles.logSection}>
              <h2>Selected Implants & Fragments</h2>
              {activeCupControls}
              {procedure === "tka" && selectedLayer?.tkaModelConfig && (
                <PlanningTkaModelControls key={selectedLayer.id} layer={selectedLayer} actions={actions} calibrated={calibrated} />
              )}
              {thaOrientation}
              {showThaRom && <PlanningThaRom key={`tha-rom-${activeThaGroup.id}`} group={activeThaGroup} />}
              {selectedLayer?.cupConfig && procedure === "hip" && !activeThaGroup && (
                <Action icon={Plus} onClick={() => setThaSettingsOpen(true)}>Liner + Head + Stem 3D</Action>
              )}
              {renderImplantList(true)}
              <div className={styles.buttonGrid}>
                <Action
                  icon={Plus}
                  disabled={procedure !== "hip" && !hasImage}
                  onClick={() => startImplantBrowser()}
                >
                  Pilih Implant
                </Action>
                <Action
                  icon={ImagePlus}
                  disabled={!hasImage || !actions.addPhoto}
                  onClick={() => activate(actions.addPhoto)}
                >
                  Tambah Foto
                </Action>
              </div>
            </section>
          )}
          {logTab === "groups" && (
            <section className={styles.logSection} aria-label="Grup objek">
              <PlanningGroupLog
                groups={objectGroups}
                memberLabels={OVERLAP_LABELS}
                selectedKey={selectedGroupMemberKey}
                onSelectMember={selectGroupMember}
                onRename={actions.renameGroup}
                onToggleHidden={actions.toggleGroupHidden}
                onUngroup={(group) => actions.groupObjects({
                  objectKeys: group.members.map((member) => member.key),
                  mode: "ungroup",
                })}
              />
            </section>
          )}
          {logTab === "texts" && (
            <section className={styles.logSection}>
              <h2>Custom Texts</h2>
              {annotations.length ? (
                annotations.map((item) => (
                  <p key={item.id} className={styles.logNote}>
                    {item.text}
                  </p>
                ))
              ) : (
                <p className={styles.empty}>Belum ada anotasi.</p>
              )}
            </section>
          )}
          {logTab === "crops" && (
            <section className={styles.logSection}>
              <h2>Image Crops & Resections</h2>
              {layers
                .filter((item) => item.kind === "crop")
                .map((item) => (
                  <button
                    type="button"
                    className={styles.cropRow}
                    key={item.id}
                    onClick={() => activate(() => onSelectLayer(item.id))}
                  >
                    {item.name}
                    <span>{item.size}</span>
                  </button>
                ))}
              {guides.length ? (
                guides.map((item) => (
                  <p key={item.id} className={styles.logNote}>
                    {item.label}
                    <strong>{item.angle}</strong>
                  </p>
                ))
              ) : (
                <p className={styles.empty}>Belum ada guide reseksi.</p>
              )}
            </section>
          )}
        </div>
      </div>
      <div className={styles.stepFooter}>
        <Action
          icon={FileText}
          disabled={!hasImage}
          onClick={openReportExport}
        >
          Ekspor laporan
        </Action>
      </div>
    </>
  );

  const toolById = (id) => tools.find((item) => item.id === id);
  const calibrationRequiredToolIds = new Set([
    "ruler",
    "line",
    "angle",
    "interline",
    "circle",
    "cupAssessment",
    "hallux",
    "cut",
  ]);
  const runTool = (id) => {
    const item = toolById(id);
    if (!item || item.disabled) return;
    if (calibrationRequiredToolIds.has(id)) runCalibrated(item.action);
    else activate(item.action);
  };
  const measurementToolActive =
    tools.some((item) => Object.hasOwn(MOBILE_TOOL_LABELS, item.id) && item.active) ||
    analysisTools.some((item) => item.active);
  const toolbarContext = selectedLayer ? "layer" : activeMeasurementRow ? "measurement" :
    measurementToolActive && (canProceed || actions.hasMeasurementDraft) ? "drawing" : "planning";
  const toolbarContextKey = toolbarContext === "layer" ? `layer:${selectedLayer.id}:${selectedGroupKeys.length}`
    : toolbarContext === "measurement" ? `measurement:${activeMeasurementRow.key}`
    : toolbarContext === "drawing" ? `drawing:${toolLabel}` : "planning";
  const showAdaptiveToolbar = toolbarContext !== "planning" && toolbarOverride !== toolbarContextKey;

  function toggleFullCanvas() {
    if (focus) {
      setFocus(false);
      requestAnimationFrame(() => focusEntryRef.current?.focus({ preventScroll: true }));
    } else if (hasImage) {
      setMoreOpen(false);
      setFocus(true);
    }
  }

  function openContextProperties() {
    if (!hasSelection) return;
    setExpanded(false);
    const isImplant = Boolean(selectedLayer?.cupConfig || selectedLayer?.tkaModelConfig || activeThaGroup);
    if (isImplant) {
      setLogTab("implants");
      setLogOpen(true);
    } else {
      setLogOpen(false);
      if (activeMeasurementRow) setMetricEditor(activeMeasurementRow.key);
    }
    if (isCompactLayout) setSheet(isImplant ? "log" : "selection");
    else {
      setSheet(null);
      setRightPanelCollapsed(false);
    }
  }
  const openWorkflow = (step = session.step) => {
    changeStep(step);
    setSheet("workflow");
    setMoreOpen(false);
  };
  const openTools = () => {
    onDismissOverlap();
    setFocus(false);
    setExpanded(false);
    setSheet((current) => current === "tools" ? null : "tools");
    setMoreOpen(false);
  };
  const openPlanningLog = () => {
    onDismissOverlap();
    setFocus(false);
    setExpanded(false);
    if (window.matchMedia("(max-width: 1199px)").matches) {
      setSheet("log");
    } else {
      setSheet(null);
      setLogOpen(true);
      setRightPanelCollapsed(false);
    }
    setMoreOpen(false);
  };
  const openMoreSheet = () => {
    onDismissOverlap();
    setFocus(false);
    setExpanded(false);
    setMoreOpen(false);
    setSheet((current) => current === "more" ? null : "more");
  };
  const startImplantBrowser = () => {
    if (procedure !== "hip" && (!hasImage || !calibrated)) {
      runCalibrated();
      return;
    }
    const initialImplant =
      selectedImplant || choices[0] || available[0] || null;
    if (initialImplant && initialImplant.id !== selectedImplantId && !selectedLayer?.cupConfig) {
      selectImplantTemplate(initialImplant.id);
    }
    setImplantInsertError("");
    setImplantBrowserOpen(true);
    setMoreOpen(false);
    setSheet(null);
  };
  const selectBodySide = (side) => {
    onSession(
      session.side === side
        ? session
        : {
            ...session,
            side,
            step: 0,
            bindings: {},
            initial: null,
            completedSteps: [],
          },
    );
  };

  const quickTools = [
    { id: "move", label: "Select", icon: MousePointer2 },
    { id: "pan", label: "Move", icon: Move },
    { id: "rotate", label: "Rotate", icon: RotateCw },
    { id: "line", label: "Line", icon: PencilLine },
  ];

  const moreMenu = (
    <div className={styles.moreMenu}>
      {isCompactLayout && (
        <section className={styles.mobileObjectTools}>
          <strong>Edit objek</strong>
          {MOBILE_OBJECT_TOOLS.map(([id, label]) => {
            const item = toolById(id);
            if (!item) return null;
            const Icon = item.icon;
            return (
              <button
                key={id}
                type="button"
                disabled={item.disabled}
                aria-pressed={item.active}
                onClick={() => runTool(id)}
              >
                <Icon size={16} aria-hidden="true" />
                {label || item.label}
              </button>
            );
          })}
        </section>
      )}
      <section>
        <strong>Tampilan</strong>
        <button type="button" disabled={!hasImage} onClick={toggleFullCanvas}><Maximize2 size={16} /> Canvas penuh</button>
        {actions.replaceLegacyPracticeImage && (
          <button type="button" disabled={practiceImageLoading} onClick={() => { setSheet(null); setMoreOpen(false); actions.replaceLegacyPracticeImage(); }}>
            <ImagePlus size={16} /> Ganti X-ray asli
          </button>
        )}
        <button type="button" onClick={() => activate(actions.compare)}>
          <Layers size={16} />
          Bandingkan
        </button>
        <button type="button" onClick={() => activate(actions.fit)}>
          <Focus size={16} />
          Muat ke layar
        </button>
        <button type="button" onClick={() => activate(actions.zoomReset)}>
          <RotateCw size={16} />
          Reset tampilan
        </button>
        <button type="button" onClick={() => runTool("flip")}>
          <ArrowLeft size={16} />
          Balik X-ray
        </button>
      </section>
      <section>
        <strong>Alat</strong>
        <button type="button" onClick={() => activate(actions.calibrate)}>
          <Ruler size={16} />
          Kalibrasi
        </button>
        <button type="button" disabled={procedure !== "hip" && (!hasImage || !calibrated)} onClick={startImplantBrowser}>
          <Plus size={16} />
          Pilih Implant
        </button>
        <button
          type="button"
          onClick={() => procedure === "tka" ? openPrimaryCoronal() : runCalibrated(() => openWorkflow(1))}
        >
          <Target size={16} />
          {procedure === "tka" ? "Coronal Alignment" : "Alur landmark"}
        </button>
        {procedure !== "tka" && <button
          type="button"
          disabled={!analysisTools.some((item) => item.id === "hka")}
          onClick={() =>
            openAnalysisGuide(analysisTools.find((item) => item.id === "hka"))
          }
        >
          <Target size={16} />
          HKA
        </button>}
        <button type="button" onClick={() => activate(actions.tkaApproach)}>
          <Bone size={16} />
          Approach TKA
        </button>
        <button
          type="button"
          disabled={!hasImage || !actions.groupObjects}
          onClick={openGrouping}
        >
          <Link2 size={16} />
          Kelompokkan Objek
        </button>
        {!isCompactLayout && (
          <button type="button" onClick={() => runCalibrated(actions.freeCut)}>
            <SlidersHorizontal size={16} />
            Potong Bebas / Warp
          </button>
        )}
      </section>
      <section>
        <strong>File</strong>
        <button type="button" className={styles.fileShortcut} data-file-action="xray" onClick={() => activate(actions.upload)}>
          <span className={styles.fileShortcutIcon} aria-hidden="true"><ImagePlus size={16} /></span>
          <span>Buka X-ray</span>
        </button>
        <button
          type="button"
          className={styles.fileShortcut}
          data-file-action="json"
          onClick={() => activate(actions.importJson)}
        >
          <span className={styles.fileShortcutIcon} aria-hidden="true"><FileUp size={16} /></span>
          <span>Buka proyek (JSON)</span>
        </button>
        <button
          type="button"
          disabled={!hasImage || !actions.addPhoto}
          onClick={() => activate(actions.addPhoto)}
        >
          <ImagePlus size={16} />
          Tambah Foto ke Canvas
        </button>
        <button
          type="button"
          disabled={!hasImage}
          onClick={() => activate(actions.saveLocal)}
        >
          <Save size={16} />
          Simpan proyek
        </button>
        <button
          type="button"
          disabled={!hasImage}
          onClick={openReportExport}
        >
          <Download size={16} />
          Ekspor laporan
        </button>
        {actions.saveCloud && (
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => activate(actions.saveCloud)}
          >
            <CloudUpload size={16} />
            Google Drive
          </button>
        )}
      </section>
      <section>
        <strong>Aplikasi</strong>
        {actions.cases && (
          <button type="button" className={styles.fileShortcut} data-file-action="cases" onClick={() => activate(actions.cases)}>
            <span className={styles.fileShortcutIcon} aria-hidden="true"><ListOrdered size={16} /></span>
            <span>Kasusku</span>
          </button>
        )}
        <button
          type="button"
          disabled={!hasImage}
          onClick={() => activate(actions.properties)}
        >
          <SlidersHorizontal size={16} />
          Properti Objek
        </button>
        <button type="button" disabled={!hasImage} onClick={openPlanningLog}>
          <ClipboardList size={16} />
          Log Perencanaan
        </button>
        <button type="button" onClick={() => activate(actions.tkrProblems)}>
          <BookOpen size={16} />
          Panduan TKA
        </button>
        {onOpenAdvancedUi && (
          <button type="button" onClick={onOpenAdvancedUi}>
            <Menu size={16} />
            Mode Lanjutan
          </button>
        )}
      </section>
    </div>
  );

  const primaryCanvasResult = analysisResults?.find((result) => result.metric === focusedAnalysisMetric) ||
    analysisResults?.find((result) => result.highlight) || analysisResults?.[0];
  const hasAnalysisResults = ["tka", "foot", "hip"].includes(procedure) && analysisResults?.length > 0 && !guideItem;
  const analysisResultList = dockResultsOpen && hasAnalysisResults && (
            <ul className={styles.analysisResultRail} aria-label={`Hasil analisis ${procedure === "tka" ? "TKA" : procedure === "hip" ? "HIP" : "Hallux Valgus"}`}>
              {analysisResults.map((result) => (
                <li key={result.metric}>
                  <button
                    type="button"
                    className={styles.analysisResultBadge}
                    style={{ "--result-color": result.color }}
                    data-procedure={procedure}
                    data-highlight={result.highlight ? "true" : undefined}
                    data-muted={Boolean(focusedAnalysisMetric && focusedAnalysisMetric !== result.metric)}
                    aria-pressed={focusedAnalysisMetric === result.metric}
                    aria-label={result.detail || `${result.label}: ${typeof result.value === "number" ? `${result.value.toFixed(1)} derajat` : result.value}${result.note ? ` (${result.note})` : ""}`}
                    title={result.detail || `${result.label}: ${typeof result.value === "number" ? `${result.value.toFixed(1)} derajat` : result.value}${result.note ? ` (${result.note})` : ""}`}
                    onClick={() => onFocusAnalysisMetric?.(result.metric)}
                  >
                    <span><strong>{result.metric}</strong><b>{typeof result.value === "number" ? `${result.value.toFixed(1)}°` : result.value}</b></span>
                    {result.note && <em>{result.note}</em>}
                    <small>{result.label}</small>
                  </button>
                </li>
              ))}
              {focusedAnalysisMetric && (
                <li>
                  <button
                    type="button"
                    className={styles.analysisShowAll}
                    onClick={() => onFocusAnalysisMetric?.(null)}
                  >
                    Reset fokus
                  </button>
                </li>
              )}
            </ul>
          );

  const isKneePlan = procedure === "tka";
  const planName = isKneePlan ? "Knee" : "Hip";
  const planTitle = `Rencana ${planName}`;
  const planKey = isKneePlan ? "kneePlan" : "hipPlan";
  const planPanelExpanded = Boolean(expandedPlanPanels[procedure]);
  const componentPlan = session[planKey] || {};
  const updateComponentPlan = (patch) => onSession({ ...session, [planKey]: { ...componentPlan, ...patch } });
  const panelMetricKeys = isKneePlan
    ? (session.tkaImageMode === "ap" ? ["aLDFA", "aMPTA", "aTFA", "VCA", "JLCA"] : ["HKA", "mLDFA", "mMPTA", "VCA", "JLCA"])
    : ["LLD", "FO R", "FO L", "AO R", "AO L"];
  const panelMetrics = panelMetricKeys.map((key) => rows.find((row) => row.key === key)).filter(Boolean);
  const componentFields = isKneePlan
    ? [["femoral", "Ukuran femoral"], ["tibial", "Ukuran tibial"], ["insert", "Insert PE (mm)"]]
    : [["cup", "Ukuran cup"], ["stem", "Ukuran stem"]];
  const catalogSizes = getCatalogComponentSizes(
    layers.map((layer) => layer.implantLibraryItem).filter(Boolean),
    isKneePlan ? "tka" : "tha",
  );
  const referenceLayer = layers.find((layer) => layer.id === componentPlan.reference?.id);
  const referenceScale = componentPlan.reference?.scale;
  const canCompareLayer = calibrated && referenceLayer && referenceScale === mmPerPixel;
  const formatDelta = (value, unit = "mm") => `${value > 0 ? "+" : ""}${formatPlanningValue(value, unit)}`;
  function openCupSettings(layer) {
    setCupSettingsError("");
    setCupSettings({ layerId: layer?.id ?? null, config: layer?.cupConfig || leftCupPreset });
  }

  async function applyCupSettings() {
    if (!hasImage || !calibrated) {
      setCupSettings(null);
      setImplantBrowserOpen(false);
      runCalibrated();
      return;
    }
    if (cupSettings.layerId === null && session.side !== "left") {
      selectBodySide("left");
      return;
    }
    setCupSettingsError("");
    const applied = await actions.addLeftCupPreset(cupSettings.config, cupSettings.layerId);
    if (applied) {
      setCupSettings(null);
      setImplantBrowserOpen(false);
    } else {
      setCupSettingsError("Pengaturan gagal diterapkan. Coba lagi.");
    }
  }

  const componentPlanPanel = (procedure === "hip" || isKneePlan) && !guideItem && canProceed && (
            <aside
              className={styles.preopMeasurementSummary}
              data-minimized={!planPanelExpanded}
              aria-label={planTitle}
            >
              <header>
                <strong>{planTitle}</strong>
                <button
                  type="button"
                  onClick={() => setExpandedPlanPanels((panels) => ({ ...panels, [procedure]: !panels[procedure] }))}
                  aria-label={`${planPanelExpanded ? "Minimalkan" : "Buka"} rencana ${planName}`}
                  aria-expanded={planPanelExpanded}
                >
                  <ChevronDown size={14} />
                </button>
              </header>
              {planPanelExpanded && <div className={styles.planPanelScroll}>
                <div className={styles.planPanelBody}>
                  <div className={styles.planPanelCalibration}>
                    <span>Kalibrasi · {calibrationLabel} · {mmPerPixel?.toFixed(3)} mm/px</span>
                    <Action icon={Ruler} onClick={() => activate(actions.calibrate)}>Periksa</Action>
                  </div>
                  <div className={styles.planPanelActions}>
                    <Action icon={Plus} onClick={startImplantBrowser}>Pilih implan</Action>
                    <Action icon={Target} onClick={() => {
                      const initial = capturePlanningInitial(rows);
                      if (initial) onSession({ ...session, initial });
                    }} disabled={!panelMetrics.some((row) => Number.isFinite(row.value))}>
                      {session.initial ? "Rekam ulang nilai awal" : "Rekam nilai awal"}
                    </Action>
                    <Action icon={Save} className={styles.primaryAction} onClick={actions.savePlanningCase}>Simpan ke kasus</Action>
                  </div>
                  {!isKneePlan && (
                    <div className={styles.planPanelActions}>
                      <Action icon={Settings2} onClick={() => openCupSettings(selectedLayer?.cupConfig ? selectedLayer : null)}>
                        Atur Cup 3D
                      </Action>
                      <Action icon={Plus} onClick={() => setThaSettingsOpen(true)}>Liner + Head + Stem 3D</Action>
                    </div>
                  )}
                  <table className={styles.planPanelTable}>
                    <thead><tr><th scope="col">Metrik</th><th scope="col">Awal</th><th scope="col">Kini</th><th scope="col">Δ</th></tr></thead>
                    <tbody>
                      {panelMetrics.map(({ key, initial, value, unit }) => {
                        const delta = Number.isFinite(initial) && Number.isFinite(value) ? value - initial : null;
                        return <tr key={key}><th scope="row">{key}</th><td>{formatPlanningValue(initial, unit)}</td><td>{formatPlanningValue(value, unit)}</td><td>{delta === null ? "—" : formatDelta(delta, unit)}</td></tr>;
                      })}
                    </tbody>
                  </table>
                  <details>
                    <summary>Posisi template dan pilihan ukuran</summary>
                    <div className={styles.planPanelFields}>
                      <Action icon={Target} disabled={!selectedLayer?.implantLibraryItem || !Number.isFinite(selectedLayer.centerX) || !Number.isFinite(selectedLayer.centerY)} onClick={() => updateComponentPlan({
                        reference: { id: selectedLayer.id, x: selectedLayer.centerX, y: selectedLayer.centerY, scale: mmPerPixel },
                      })}>Rekam posisi layer aktif</Action>
                      <span>{canCompareLayer
                        ? `${referenceLayer.name}: horizontal ${formatDelta((referenceLayer.centerX - componentPlan.reference.x) * mmPerPixel)} · vertikal ${formatDelta((referenceLayer.centerY - componentPlan.reference.y) * mmPerPixel)} (kanan/bawah positif)`
                        : "Pilih layer implan lalu rekam posisinya untuk melihat pergeseran 2D."}</span>
                      <div className={styles.planPanelSizes}>
                        {[...componentFields, ["backup", "Ukuran cadangan"]].map(([key, label]) => (
                          <label key={key} data-wide={key === "backup"}>{label}<input value={componentPlan[key] ?? catalogSizes[key] ?? ""} maxLength={key === "backup" ? 100 : 24}
                            onChange={(event) => updateComponentPlan({ [key]: event.target.value })} />
                            {componentPlan[key] == null && catalogSizes[key] && <small>Dari katalog</small>}
                          </label>
                        ))}
                      </div>
                    </div>
                  </details>
                </div>
              {!isKneePlan && <details className={styles.hipPlanMore}><summary>Semua hasil dan legenda</summary>
                <ul>
                  {HIP_LEGEND_ITEMS.filter((item) =>
                    measurements.some((m) => m.metric?.startsWith(item.metricPrefix)),
                  ).map((item) => {
                    const isEstimated = item.estimable && measurements.some(
                      (m) => m.metric?.startsWith(item.metricPrefix) && m.estimated,
                    );
                    return (
                      <li key={item.n}>
                        <details>
                          <summary>
                            <i style={{ background: item.color }} aria-hidden="true" />
                            <b>{item.n}</b>
                            <span>
                              {item.label}
                              {isEstimated ? " (perkiraan)" : ""}
                            </span>
                          </summary>
                          {item.detail && <small>{item.detail}</small>}
                        </details>
                      </li>
                    );
                  })}
                </ul>
              {analysisResults?.length > 0 && (
                <div className={styles.preopResultsGrid}>
                  <div className={styles.preopResultsHeader}>
                    <strong>Hasil pengukuran</strong>
                    <div role="group" aria-label="Filter sisi hasil">
                      {[["both", "Semua"], ["right", "Kanan"], ["left", "Kiri"]].map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={(focusedHipSide || "both") === value}
                          onClick={() => onFocusHipSide?.(value === "both" ? null : value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ul>
                    {analysisResults
                      .filter((result) => {
                        if (!focusedHipSide) return true;
                        const sideSuffix = result.metric?.match(/\s([RL])$/)?.[1];
                        if (!sideSuffix) return true;
                        return focusedHipSide === "right" ? sideSuffix === "R" : sideSuffix === "L";
                      })
                      .map((result) => (
                        <li key={result.metric}>
                          <button
                            type="button"
                            style={{ "--result-color": result.color }}
                            aria-pressed={focusedAnalysisMetric === result.metric}
                            onClick={() => onFocusAnalysisMetric?.(result.metric)}
                          >
                            <span>{result.metric}</span>
                            <b>{typeof result.value === "number" ? `${result.value.toFixed(1)}°` : result.value}</b>
                            {result.note && <small>{result.note}</small>}
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              </details>}
              </div>}
            </aside>
          );

  const selectionProperties = selectedLayer ? (
    <div className={styles.inspectorBody}>
      <div className={`${styles.propertySummary} ${styles.desktopOnly}`}>
        <span>{selectedLayer.kind}</span>
      </div>
      {activeCupControls}
      {thaOrientation}
      {showThaRom && <PlanningThaRom key={`tha-rom-${activeThaGroup.id}`} group={activeThaGroup} />}
      <strong className={styles.selectionSectionTitle}>Urutan layer</strong>
      <div className={styles.layerStackActions} aria-label="Urutan layer aktif">
        <Action icon={ChevronsUp} title="Paling depan" aria-label="Layer aktif: paling depan" onClick={() => onMoveLayer?.(selectedLayer.id, "front")} />
        <Action icon={ArrowUp} title="Naik satu layer" aria-label="Layer aktif: naik satu layer" onClick={() => onMoveLayer?.(selectedLayer.id, "up")} />
        <Action icon={ArrowDown} title="Turun satu layer" aria-label="Layer aktif: turun satu layer" onClick={() => onMoveLayer?.(selectedLayer.id, "down")} />
        <Action icon={ChevronsDown} title="Paling belakang" aria-label="Layer aktif: paling belakang" onClick={() => onMoveLayer?.(selectedLayer.id, "back")} />
      </div>
      <strong className={styles.selectionSectionTitle}>Transformasi {selectedLayer.groupId && <small className={styles.resectionIndividual}>{individualLayerId===selectedLayer.id?"Individual":"Grup"}</small>}</strong>
      <label>
        Rotation{" "}
        <span>
          {selectedLayer.rotationLocked
            ? `${selectedLayer.rotation} · terkunci`
            : selectedLayer.rotation}
        </span>
        <div className={styles.stepper}>
          <button
            type="button"
            disabled={selectedLayer.rotationLocked}
            onClick={() =>
              onUpdateLayer(selectedLayer.id, {
                rotation: (selectedLayer.rotationValue || 0) - 1,
              })
            }
          >
            −
          </button>
          <strong>{selectedLayer.rotation}</strong>
          <button
            type="button"
            disabled={selectedLayer.rotationLocked}
            onClick={() =>
              onUpdateLayer(selectedLayer.id, {
                rotation: (selectedLayer.rotationValue || 0) + 1,
              })
            }
          >
            +
          </button>
        </div>
      </label>
      <div className={styles.layerScaleControl} role="group" aria-label="Skala layer">
        <span>{selectedLayer.locked ? "Skala terkunci" : "Skala"}</span>
        <div className={styles.stepper}>
          <button
            type="button"
            disabled={selectedLayer.locked || !onScaleLayer}
            aria-label="Perkecil skala layer 3 persen"
            onClick={() => onScaleLayer?.(0.97)}
          >
            −
          </button>
          <output aria-live="polite">{selectedLayer.size}</output>
          <button
            type="button"
            disabled={selectedLayer.locked || !onScaleLayer}
            aria-label="Perbesar skala layer 3 persen"
            onClick={() => onScaleLayer?.(1.03)}
          >
            +
          </button>
        </div>
      </div>
      {!selectedLayer.cupConfig && <label>
        Opacity <span>{selectedLayer.opacity}</span>
        <input
          type="range"
          min="10"
          max="100"
          step="1"
          value={Math.round(
            (selectedLayer.opacityValue ?? 1) * 100,
          )}
          onChange={(event) =>
            onUpdateLayer(selectedLayer.id, {
              opacity: Number(event.target.value) / 100,
            })
          }
        />
      </label>}
      {selectedLayer.imageBacked && (
        <div className={styles.imageAdjustments}>
          <div className={styles.sectionHeading}>
            <strong>Image adjustment</strong>
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(selectedLayer.id, {
                  contrast: 100,
                  level: 100,
                })
              }
            >
              Reset
            </button>
          </div>
          {!selectedLayer.cupConfig && <label>
            Contrast <span>{selectedLayer.contrast}</span>
            <input
              type="range"
              min="10"
              max="300"
              step="1"
              value={selectedLayer.contrastValue ?? 100}
              onChange={(event) =>
                onUpdateLayer(selectedLayer.id, {
                  contrast: Number(event.target.value),
                })
              }
            />
          </label>}
          <label>
            Level <span>{selectedLayer.level}</span>
            <input
              type="range"
              min="10"
              max="300"
              step="1"
              value={selectedLayer.levelValue ?? 100}
              onChange={(event) =>
                onUpdateLayer(selectedLayer.id, {
                  level: Number(event.target.value),
                })
              }
            />
          </label>
        </div>
      )}
      <strong className={styles.selectionSectionTitle}>Aksi layer</strong>
      <div className={styles.inspectorActions} role="group" aria-label="Aksi layer">
        {!selectedLayer.cupConfig && (
          <>
            <Action icon={FlipHorizontal2} onClick={() => onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX })}>
              Flip H
            </Action>
            <Action icon={Copy} onClick={() => onDuplicateLayer?.(selectedLayer.id)}>
              Duplicate
            </Action>
          </>
        )}
        <Action
          icon={selectedLayer.hidden ? EyeOff : Eye}
          onClick={() =>
            onUpdateLayer(selectedLayer.id, {
              hidden: !selectedLayer.hidden,
            })
          }
        >
          {selectedLayer.hidden ? "Show" : "Hide"}
        </Action>
        <Action
          icon={selectedLayer.locked ? Lock : LockOpen}
          onClick={() =>
            onUpdateLayer(selectedLayer.id, {
              locked: !selectedLayer.locked,
            })
          }
        >
          {selectedLayer.locked ? "Unlock" : "Lock"}
        </Action>
        <Action
          icon={selectedLayer.rotationLocked ? Lock : RotateCw}
          onClick={() =>
            onUpdateLayer(selectedLayer.id, {
              rotationLocked: !selectedLayer.rotationLocked,
            })
          }
        >
          {selectedLayer.rotationLocked
            ? "Unlock Sudut"
            : "Lock Sudut"}
        </Action>
        <Action icon={Trash2} onClick={actions.deleteLayer}>
          Delete
        </Action>
      </div>
      {layerBendControls && <div className={styles.dockBendControls}>{layerBendControls}</div>}
      <Action icon={Maximize2} onClick={() => runTool("size")}>
        Scale on canvas
      </Action>
    </div>
  ) : activeMeasurementRow ? (
    <div className={styles.inspectorBody}>
      <div className={styles.propertySummary}>
        <span>
          {activeMeasurementRow.sourceKind === "line"
            ? activeMeasurementRow.measurementMode || "length"
            : activeMeasurementRow.sourceKind || activeMeasurementRow.unit}
        </span>
        <strong>{formatPlanningValue(activeMeasurementRow.value, activeMeasurementRow.unit)}</strong>
      </div>
      <div className={styles.inspectorActions}>
        {(activeMeasurementRow.sourceLineIds?.length || activeMeasurementRow.sourceAngleId || activeMeasurementRow.sourceHkaId || activeMeasurementRow.sourceIntersectionKey) && (
          <Action
            icon={activeMeasurementRow.sourceHidden ? EyeOff : Eye}
            onClick={() => onToggleMeasurementHidden?.(activeMeasurementRow)}
          >
            {activeMeasurementRow.sourceHidden ? "Tampilkan" : "Sembunyikan"}
          </Action>
        )}
        {(activeMeasurementRow.sourceLineIds?.length || activeMeasurementRow.sourceAngleId || activeMeasurementRow.sourceIntersectionKey) && (
          <Action
            icon={Type}
            onClick={() => onToggleMeasurementLabel?.(activeMeasurementRow)}
          >
            {activeMeasurementRow.sourceShowLabel ? "Hide nilai" : "Tampil nilai"}
          </Action>
        )}
        <Action
          icon={PencilLine}
          onClick={() => setMetricEditor((current) => current === activeMeasurementRow.key ? null : activeMeasurementRow.key)}
        >
          {metricEditor === activeMeasurementRow.key ? "Tutup edit" : "Edit"}
        </Action>
      </div>
      {metricEditor === activeMeasurementRow.key && renderMetricEditorFor(activeMeasurementRow.key, true)}
    </div>
  ) : null;

  return (
    <div
      className={`${styles.workspace} ${focus ? styles.focus : ""}`}
      data-dark={isDark}
      data-procedure={procedure}
      data-selection-panel={sheet === "selection" && hasSelection && !focus}
    >
      {focus && <div className={styles.fullCanvasBar} role="toolbar" aria-label="Mode canvas penuh">
        <Action ref={focusExitRef} icon={Minimize2} aria-label="Keluar mode canvas penuh" onClick={toggleFullCanvas}>Keluar</Action>
        <span className={styles.fullCanvasTitle}>Canvas penuh</span>
        <Action icon={Undo2} aria-label="Urungkan" title="Urungkan" disabled={toolById("undo")?.disabled} onClick={() => runTool("undo")} />
        <Action icon={Redo2} aria-label="Ulangi" title="Ulangi" disabled={toolById("redo")?.disabled} onClick={() => runTool("redo")} />
        <Action icon={Focus} title="Fit screen" aria-label="Fit screen" onClick={actions.fit} />
        <button type="button" className={styles.fullCanvasZoom} onClick={actions.zoomReset} aria-label="Reset zoom">{zoom}%</button>
      </div>}
      <div className={styles.commandBar}>
        <div className={styles.brandMark}>
          <span>Z</span>
          <strong>ZakZav</strong>
          <em>Simple</em>
        </div>
        <label className={styles.procedure}>
          {procedure === "foot" ? (
            <Footprints size={24} aria-hidden="true" />
          ) : (
            <img
              src={`/images/quick-panel/${procedure === "tka" ? "tka" : "hip"}-icon.png`}
              alt=""
            />
          )}
          <select
            aria-label="Planning procedure"
            value={procedure}
            onChange={(e) => onProcedure(e.target.value)}
          >
            <option value="tka">Bicondylar Knee / TKA</option>
            <option value="hip">Hip Planning / THA</option>
            <option value="foot">Hallux Valgus / Foot</option>
          </select>
          <ChevronDown
            size={18}
            className={styles.selectChevron}
            aria-hidden="true"
          />
        </label>
        <label className={styles.sideSelect}>
          Sisi
          <select
            aria-label="Sisi tubuh"
            value={session.side || ""}
            onChange={(event) =>
              event.target.value && selectBodySide(event.target.value)
            }
          >
            <option value="">Ki / Ka</option>
            <option value="left">Kiri</option>
            <option value="right">Kanan</option>
          </select>
        </label>
        <button
          type="button"
          className={`${styles.calibrationBadge} ${calibrated ? styles.calibrated : styles.uncalibrated}`}
          aria-label={
            calibrated ? "Kalibrasi aktif" : "Kalibrasi diperlukan"
          }
          title={calibrated ? "Kalibrasi aktif" : "Kalibrasi diperlukan"}
          onClick={() =>
            hasImage ? activate(actions.calibrate) : activate(actions.upload)
          }
        >
          <span className={styles.calibrationDot} aria-hidden="true" />
          <span className={styles.calibrationLabel}>
            {calibrated ? "Terkalibrasi" : "Belum kalibrasi"}
          </span>
        </button>
        <div className={styles.headerActions}>
          <Action
            icon={Undo2}
            className={styles.historyAction}
            aria-label="Urungkan"
            title="Urungkan"
            disabled={toolById("undo")?.disabled}
            onClick={() => runTool("undo")}
          />
          <Action
            icon={Redo2}
            className={styles.historyAction}
            aria-label="Ulangi"
            title="Ulangi"
            disabled={toolById("redo")?.disabled}
            onClick={() => runTool("redo")}
          />
          <Action
            icon={Save}
            className={styles.saveAction}
            title="Simpan proyek (JSON)"
            disabled={!hasImage}
            onClick={() => activate(actions.saveLocal)}
          >
            Simpan proyek
          </Action>
          <Action
            icon={Download}
            className={styles.primaryAction}
            disabled={!hasImage}
            onClick={openReportExport}
          >
            Ekspor laporan
          </Action>
          <div className={styles.moreAnchor}>
            <Action
              icon={MoreHorizontal}
              aria-label="Menu lainnya"
              active={moreOpen}
              onClick={() => setMoreOpen((value) => !value)}
            />
            {moreOpen && moreMenu}
          </div>
          <Action
            icon={isDark ? Sun : Moon}
            aria-label={isDark ? "Mode terang" : "Mode gelap"}
            onClick={onToggleDarkMode}
          />
          {accountControl}
        </div>
      </div>
      <div className={styles.body} data-coronal={coronalActive || undefined} data-bone={Boolean(bonePanel) || undefined} data-right-panel={rightPanelCollapsed ? "collapsed" : rightPanelWide ? "wide" : "normal"}>
        <nav className={styles.toolRail} aria-label="Canvas tools" hidden={Boolean(coronalActive || bonePanel)}>
          {quickTools.map(({ id, label, icon: Icon }) => {
            const item = toolById(id);
            return (
              <button
                type="button"
                key={id}
                disabled={!item || item.disabled}
                data-active={Boolean(item?.active)}
                onClick={() => runTool(id)}
                title={label}
              >
                <Icon size={20} />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-active={sheet === "tools"}
            disabled={!hasImage}
            onClick={openTools}
            title="Measurements"
          >
            <Ruler size={20} />
            <span>Measure</span>
          </button>
          <button
            type="button"
            data-active={sheet === "more"}
            onClick={openMoreSheet}
          >
            <MoreHorizontal size={20} />
            <span>More</span>
          </button>
        </nav>
        <section className={styles.canvasColumn} aria-label="Workspace gambar">
          {!coronalActive && !bonePanel && <div className={styles.canvasDock}>
            <div className={styles.dockPrimary} aria-label="Alat planning">
          {showAdaptiveToolbar ? (
            <div className={styles.adaptiveToolbar} role="group" aria-label={
              toolbarContext === "layer" ? "Alat layer aktif" : "Alat pengukuran aktif"
            }>
              <span className={styles.contextName}>
                {toolbarContext === "layer" ? <Layers size={14} /> : <Ruler size={14} />}
                <strong title={selectedLayer?.name || activeMeasurementRow?.name || toolLabel}>
                  {selectedLayer?.name || activeMeasurementRow?.name || activeMeasurementRow?.key || toolLabel}
                </strong>
              </span>
              {toolbarContext === "layer" ? <>
                <Action icon={SlidersHorizontal} onClick={openContextProperties}>Atur</Action>
                <Action icon={RotateCw} disabled={selectedLayer.rotationLocked || !toolById("rotate") || toolById("rotate")?.disabled} active={toolById("rotate")?.active} onClick={() => runTool("rotate")}>Putar</Action>
                <Action icon={Maximize2} disabled={selectedLayer.locked || !toolById("size") || toolById("size")?.disabled} active={toolById("size")?.active} onClick={() => runTool("size")}>Skala</Action>
              </> : toolbarContext === "measurement" ? <>
                <Action icon={PencilLine} onClick={openContextProperties}>Edit</Action>
                {(activeMeasurementRow.sourceLineIds?.length || Number.isFinite(activeMeasurementRow.sourceAngleId) || activeMeasurementRow.sourceIntersectionKey || activeMeasurementRow.sourceHkaId != null) && (
                  <Action icon={activeMeasurementRow.sourceHidden ? EyeOff : Eye} onClick={() => onToggleMeasurementHidden?.(activeMeasurementRow)}>
                    {activeMeasurementRow.sourceHidden ? "Tampilkan" : "Sembunyikan"}
                  </Action>
                )}
                <Action icon={Ruler} onClick={openTools}>Ukur</Action>
              </> : <>
                <Action icon={Ruler} onClick={openTools}>Ukur</Action>
                <Action icon={MousePointer2} onClick={() => runTool("move")}>Pilih</Action>
              </>}
            </div>
          ) : <>
          {!coronalActive && procedure === "tka" && <div className={styles.canvasImageMode}>{tkaModeSelector}</div>}
          {!coronalActive && procedure === "tka" && hasImage && !guideItem && !bonePanel && (
            <div className={styles.canvasTka3DAction}>
              <Action icon={Ruler} aria-label="Coronal Alignment" title="Coronal Alignment" onClick={() => openPrimaryCoronal()} disabled={!session.side}>{isCompactLayout ? "Coronal" : "Coronal Alignment"}</Action>
              <Action icon={BoneCuttingIcon} onClick={openBone}>Reseksi Tulang</Action>
              {calibrated && <Action icon={selectedLayer?.tkaModelConfig ? Settings2 : Plus}
                onClick={() => setTkaModelDialog({ layer: selectedLayer?.tkaModelConfig ? selectedLayer : null })}
                disabled={actions.tkaModelBusy}>
                {isCompactLayout ? "TKA 3D" : selectedLayer?.tkaModelConfig ? "Atur TKA 3D" : "Tambah TKA 3D"}
              </Action>}
            </div>
          )}
          {procedure === "hip" && hasImage && !guideItem && (
            <div className={styles.canvasThaToolbar} aria-label="THA di kanvas">
              <Action
                icon={thaCup ? Link2 : Plus}
                onClick={() => {
                  if (thaCup?.cupLinerSeparate) actions.seatThaLinerGroup(thaCup.id);
                  else if (cupsOnCanvas.length) setThaSettingsOpen(true);
                  else openCupSettings(null);
                }}
                disabled={Boolean(thaCup?.cupLinerSeparate && !calibrated)}
              >
                {thaCup?.cupLinerSeparate ? "Pasang ke Cup" : cupsOnCanvas.length ? "Grup THA di kanvas" : "Tambah Cup 3D"}
              </Action>
              {thaCup && <MoveThaModels onMove={actions.moveThaModelsByScreen} onDragging={actions.setThaMoveDragging} />}
              {!calibrated ? <small>Kalibrasi X-ray terlebih dahulu</small> : thaCup && (
                <small>
                  Cup Ø{thaCup.cupConfig.size} mm · {mmPerPixel.toFixed(3)} mm/px
                  {cupScaleMatches ? " · skala sesuai" : Number.isFinite(canvasCupDiameter) ? ` · tampil Ø${canvasCupDiameter.toFixed(1)} mm` : ""}
                </small>
              )}
              {calibrated && thaCup && (!cupScaleMatches || !thaCup.autoScaleFromCalibration) && (
                <button type="button" className={styles.canvasThaScale}
                  onClick={() => onUpdateLayer(thaCup.id, { autoScaleFromCalibration: true, locked: true })}>
                  Ikuti skala kalibrasi
                </button>
              )}
            </div>
          )}
          </>}
          {toolbarContext !== "planning" && (
            <Action icon={showAdaptiveToolbar ? ClipboardList : SlidersHorizontal}
              active={!showAdaptiveToolbar} aria-label={showAdaptiveToolbar ? "Buka toolbar Planning" : "Kembali ke toolbar objek"}
              onClick={() => setToolbarOverride(showAdaptiveToolbar ? toolbarContextKey : null)}>
              {showAdaptiveToolbar ? "Planning" : "Objek"}
            </Action>
          )}
          {!coronalActive && !guideItem && !overlapOpen && selectedGroupKeys.length > 1 &&
            !(procedure === "hip" && selectedGroupKeys.every((key) => layers.some((layer) =>
              key === `layer:${layer.id}` && (layer.cupConfig || layer.implantLibraryItem?.id?.startsWith("tha-v5-") ||
                thaGroups.some((group) => group.id === layer.id))))) && (
            <Action
              icon={Link2}
              className={styles.canvasGroupButton}
              aria-keyshortcuts="Control+G Meta+G"
              onClick={openGrouping}
            >
              Grup · {selectedGroupKeys.length} objek
            </Action>
          )}
          {!showAdaptiveToolbar && procedure !== "tka" && !coronalActive && !bonePanel && !guideItem && hasImage && resumeGuideItem && (dismissedGuideItem || (session.step === 1 && canProceed && !resumeGuideItem.complete)) && (
            <Action
              icon={ListOrdered}
              className={styles.resumeGuideButton}
              onClick={resumeAnalysisGuide}
            >
              Kembali ke wizard
            </Action>
          )}
          {!showAdaptiveToolbar && procedure !== "tka" && !coronalActive && !bonePanel && canProceed && !guideItem && !displayedMeasurementRows.some((row) => row.measurementKind !== "ruler") && (
            <div className={styles.firstMeasurement}>
              <span>{practiceImage ? "Latihan · " : ""}Langkah 3 · Buat pengukuran pertama</span>
              <Action icon={Ruler} onClick={() => setSheet("tools")}>Buka alat ukur</Action>
            </div>
          )}
              {hasImage && actions.replaceLegacyPracticeImage && (
                <Action icon={ImagePlus} disabled={practiceImageLoading} onClick={actions.replaceLegacyPracticeImage}>Ganti X-ray asli</Action>
              )}
              {hasImage && resectionLayers.length > 0 && (
                <Action icon={Layers} active={dockLayersOpen} aria-expanded={dockLayersOpen}
                  onClick={() => setDockLayersOpen((current) => !current)}>Layer · {resectionLayers.length}</Action>
              )}
            </div>
            {dockLayersOpen && resectionLayers.length > 0 && <div className={styles.dockLayerList}>{primaryResectionLayers}</div>}
          {(procedure === "tka" || procedure === "foot" || procedure === "hip") &&
            hasImage &&
            !canProceed && !bonePanel && !coronalActive &&
            !(calibrationOpen && session.side) && (
            <aside
              className={styles.planningStartCard}
              data-side-selected={Boolean(session.side)}
              aria-label={
                procedure === "foot"
                  ? "Mulai Hallux Valgus planning"
                  : procedure === "hip"
                    ? "Mulai HIP planning"
                    : "Mulai TKA planning"
              }
            >
              <header>
                <span>
                  {procedure === "foot"
                    ? "Mulai Hallux Valgus"
                    : procedure === "hip"
                      ? "Mulai HIP Planning"
                      : "Mulai TKA Planning"}
                </span>
                <strong>{session.side ? "Langkah 2 · Kalibrasi" : "Langkah 1 · Pilih sisi"}</strong>
              </header>
              <ol>
                <li data-complete={Boolean(session.side)}>
                  <span>{session.side ? <Check size={12} /> : "1"}</span>
                  <div>
                    <strong>
                      {procedure === "foot"
                        ? "Pilih sisi kaki"
                        : procedure === "hip"
                          ? "Pilih sisi hip"
                          : "Pilih sisi lutut"}
                    </strong>
                    <small>
                      {session.side
                        ? session.side === "left"
                          ? "Left / kiri dipilih"
                          : "Right / kanan dipilih"
                        : "Tentukan sisi sebelum membuat landmark"}
                    </small>
                  </div>
                </li>
                <li data-complete={calibrated}>
                  <span>{calibrated ? <Check size={12} /> : "2"}</span>
                  <div>
                    <strong>Kalibrasi skala</strong>
                    <small>
                      {calibrated
                        ? "Skala pengukuran sudah aktif"
                        : "Gunakan ruler atau marker pada X-ray"}
                    </small>
                  </div>
                </li>
              </ol>
              <div
                className={styles.startSideButtons}
                role="group"
                aria-label={
                  procedure === "foot"
                    ? "Pilih sisi kaki"
                    : procedure === "hip"
                      ? "Pilih sisi hip"
                      : "Pilih sisi lutut"
                }
              >
                <button
                  type="button"
                  data-active={session.side === "left"}
                  aria-pressed={session.side === "left"}
                  onClick={() => selectBodySide("left")}
                >
                  L · Left
                </button>
                <button
                  type="button"
                  data-active={session.side === "right"}
                  aria-pressed={session.side === "right"}
                  onClick={() => selectBodySide("right")}
                >
                  R · Right
                </button>
              </div>
              {session.side && !calibrated && (
                <Action
                  icon={Ruler}
                  className={styles.startPrimaryAction}
                  onClick={() => activate(actions.calibrate)}
                >
                  Buka kalibrasi
                </Action>
              )}
              {practiceImage && <small className={styles.startHint}>Contoh X-ray · kalibrasi untuk hasil mm. <a href={practiceImage.source} target="_blank" rel="noreferrer">{practiceImage.credit}</a> · <a href={practiceImage.licenseUrl} target="_blank" rel="noreferrer">{practiceImage.license}</a></small>}
              <small className={styles.startHint}>
                {procedure === "foot"
                  ? "Setelah kalibrasi, wizard 12 titik Hallux terbuka pada langkah analisis."
                  : procedure === "hip"
                    ? "Setelah kalibrasi, panduan landmark pelvis terbuka otomatis."
                    : session.tkaImageMode === "ap"
                      ? "Coronal Alignment memandu titik korteks dan joint line AP Knee."
                      : "Coronal Alignment memandu korteks, joint line, serta pusat hip, knee, dan ankle."}
              </small>
            </aside>
          )}
          </div>}
        <div className={styles.canvas} data-procedure={procedure} data-coronal={coronalActive || undefined} data-landmark-open={Boolean(guideItem)}>
          {children}
          {!coronalActive && overlapOpen && (
            <CanvasOverlapPicker
              items={overlapItems}
              selectedKeys={selectedGroupKeys}
              onSelect={(item) => {
                onSelectOverlap(item);
                setSheet(item.kind === "intersection" ? null : "selection");
              }}
              onToggle={onToggleOverlapGroup}
              onGroup={openGrouping}
              onDismiss={onDismissOverlap}
            />
          )}
          {session.side && (
            <span className={styles.sideMarker}>
              {session.side === "left" ? "L" : "R"}
            </span>
          )}
          {guideItem && procedure === "tka" && isSplitGuide && isPhoneViewport ? (
            <MobileTkaLandmarkGuide
              key={guideItem.id}
              guide={guideItem}
              side={session.side}
              canProceed={canProceed}
              onStart={() =>
                canProceed ? startAnalysisTool(guideItem) : revealWorkflow()
              }
              onClose={dismissAnalysisGuide}
            />
          ) : guideItem && (
            <>
            {isSplitGuide && !guideMinimized && guideVisualOpen && (
              <aside
                className={styles.splitFigureWindow}
                data-landmark-figure
                aria-label={`Ilustrasi landmark ${guideItem.label}`}
                style={splitGuideTop === null ? undefined : { top: splitGuideTop }}
              >
                {(guideStep?.side || guideItem.guideSide || session.side) && (
                  <span className={styles.figureSideBadge}>
                    {(guideStep?.side || guideItem.guideSide || session.side) === "left" ? "L / KIRI" : "R / KANAN"}
                  </span>
                )}
                <GuideContent
                  viewId={guideItem.guideView}
                  highlightId={guideStep?.id || guideItem.highlightId}
                  side={guideStep?.side || guideItem.guideSide || session.side}
                />
              </aside>
            )}
            <aside
              className={styles.canvasGuide}
              data-minimized={guideMinimized}
              data-guide-id={guideItem.id}
              data-split-guide={isSplitGuide}
              data-visual-open={guideVisualOpen}
              aria-label={`Petunjuk ${guideItem.label}`}
              style={isSplitGuide && splitGuideTop !== null ? { top: splitGuideTop } : undefined}
            >
              <div className={styles.canvasGuideHeader}>
                {isSplitGuide && (
                  <button
                    type="button"
                    className={styles.splitGuideDragHandle}
                    aria-label="Geser panduan landmark"
                    title="Geser panduan"
                    onPointerDown={startSplitGuideDrag}
                    onPointerMove={moveSplitGuideDrag}
                    onPointerUp={endSplitGuideDrag}
                    onPointerCancel={endSplitGuideDrag}
                  >
                    <HandGrab size={14} />
                  </button>
                )}
                <span>
                  <Target size={15} />
                  <span>
                    <strong>{guideItem.label}</strong>
                    {guideItem.activePoint && (
                      <small>{guideItem.activePoint}</small>
                    )}
                  </span>
                </span>
                <div>
                  <button
                    type="button"
                    onClick={() => setGuideMinimized((value) => !value)}
                    aria-label={
                      guideMinimized ? "Buka petunjuk" : "Minimalkan petunjuk"
                    }
                  >
                    {guideMinimized ? "+" : "−"}
                  </button>
                  <button
                    type="button"
                    onClick={dismissAnalysisGuide}
                    data-planning-close=""
                    aria-label="Tutup petunjuk"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              {guideItem.liveProgress && (
                <div className={styles.guideProgress}>
                  <span
                    style={{ width: `${guideItem.liveProgress.percent}%` }}
                  />
                  <small>{guideItem.liveProgress.label}</small>
                </div>
              )}
              <LandmarkPointReview guide={guideItem} />
              {guideItem.active && guideItem.pointCount > 0 && guideItem.backPoint && guideItem.correctionIndex == null && (
                <button
                  type="button"
                  className={styles.guideBackButton}
                  onClick={() => {
                    guideItem.backPoint();
                    setGuideStepIndex(
                      Math.max(0, (guideItem.liveProgress?.current || guideItem.pointCount) - 1),
                    );
                  }}
                >
                  <Undo2 size={13} />
                  Ulang titik terakhir
                </button>
              )}
              {guideItem.active && guideItem.markNextPointUncertain && (
                <button
                  type="button"
                  className={styles.guideBackButton}
                  aria-pressed={guideItem.nextPointUncertainArmed}
                  onClick={guideItem.markNextPointUncertain}
                >
                  <CircleHelp size={13} />
                  {guideItem.nextPointUncertainArmed
                    ? "Titik berikutnya: samar"
                    : "Tandai titik samar"}
                </button>
              )}
              <div
                className={styles.guidePurpose}
                data-compact={guideMinimized}
              >
                <p>{guideSummary.purpose}</p>
                <strong>{guideSummary.result}</strong>
              </div>
              {guideMinimized && (
                <>
                  <div
                    className={styles.compactGuideSequence}
                    aria-label="Titik landmark"
                  >
                    {guideSteps.slice(0, 4).map((step, index) => (
                      <span
                        key={`compact-${step.id}-${index}`}
                        data-active={index === guideStepIndex}
                        data-done={index < guideStepIndex}
                      >
                        {index < guideStepIndex ? (
                          <Check size={9} />
                        ) : (
                          index + 1
                        )}
                        <small>{step.shortLabel || step.label}</small>
                      </span>
                    ))}
                  </div>
                  {guideItem.liveProgress ? (
                    <div className={styles.compactGuideActive}>
                      <Target size={12} />
                      Tap {guideStep?.shortLabel || guideStep?.label || "titik berikutnya"} di canvas
                    </div>
                  ) : (
                    <Action
                      icon={Play}
                      className={styles.compactGuideStart}
                      onClick={() => openAnalysisGuide(guideItem)}
                    >
                      Mulai {guideSteps.length || ""} titik
                    </Action>
                  )}
                </>
              )}
              {!guideMinimized && (
                <>
                  <button
                    type="button"
                    className={styles.guideVisualToggle}
                    onClick={() => setGuideVisualOpen((value) => !value)}
                  >
                    {guideVisualOpen ? <EyeOff size={14} /> : <Eye size={14} />}
                    {guideVisualOpen
                      ? "Sembunyikan gambar landmark"
                      : "Lihat gambar landmark"}
                  </button>
                  {guideVisualOpen && !isSplitGuide && (
                    <div className={styles.guideVisual}>
                      {guideItem.guideView ? (
                        <GuideContent
                          viewId={guideItem.guideView}
                          sideConditions={{ kanan: "native", kiri: "native" }}
                          highlightId={guideStep?.id || guideItem.highlightId}
                          side={guideItem.guideSide || session.side}
                        />
                      ) : guideItem.guideImage ? (
                        <img
                          src={guideItem.guideImage}
                          alt={`Diagram titik ${guideItem.label}`}
                        />
                      ) : null}
                    </div>
                  )}
                  {guideStep && (
                    <div className={styles.guideStepNav}>
                      <Action
                        icon={ChevronLeft}
                        aria-label="Landmark sebelumnya"
                        disabled={guideItem.correctionIndex != null || guideStepIndex === 0}
                        onClick={() =>
                          setGuideStepIndex((index) => Math.max(0, index - 1))
                        }
                      />
                      <span>
                        <small>
                          {guideItem.correctionIndex != null ? "Koreksi landmark" : `Landmark ${guideStepIndex + 1}/${guideSteps.length}`}
                        </small>
                        <strong>{guideStep.label}</strong>
                      </span>
                      <Action
                        icon={ChevronRight}
                        aria-label="Landmark berikutnya"
                        disabled={guideItem.correctionIndex != null || guideStepIndex >= guideSteps.length - 1}
                        onClick={() =>
                          setGuideStepIndex((index) =>
                            Math.min(guideSteps.length - 1, index + 1),
                          )
                        }
                      />
                    </div>
                  )}
                  {guideStep && (
                    <div className={styles.guideCurrentStep}>
                      <div>
                        <span>
                          {guideItem.correctionIndex != null ? "Pilih posisi baru di kanvas" : `Langkah ${guideStepIndex + 1} dari ${guideSteps.length}`}
                        </span>
                        {guideStep.side && (
                          <em data-side={guideStep.side}>
                            {guideStep.side === "left" ? "KIRI" : "KANAN"}
                          </em>
                        )}
                      </div>
                      <strong>
                        {guideStep.shortLabel
                          ? `${guideStep.shortLabel} · `
                          : ""}
                        {guideStep.label}
                      </strong>
                    </div>
                  )}
                  {guideSteps.length > 1 && (
                    <ol
                      className={styles.guideSequence}
                      aria-label="Urutan landmark"
                    >
                      {guideSteps.map((step, index) => (
                        <li
                          key={`${step.id}-${index}`}
                          data-state={
                            index < guideStepIndex
                              ? "done"
                              : index === guideStepIndex
                                ? "active"
                                : "pending"
                          }
                        >
                          <span>
                            {index < guideStepIndex ? (
                              <Check size={11} />
                            ) : (
                              index + 1
                            )}
                          </span>
                          <small>{step.shortLabel || step.label}</small>
                        </li>
                      ))}
                    </ol>
                  )}
                  {guideItem.liveProgress ? (
                    <div className={styles.guideActiveNotice}>
                      <Target size={14} />
                      Wizard aktif · pilih landmark yang disorot
                    </div>
                  ) : !canProceed ? (
                    <Action icon={Target} onClick={revealWorkflow}>
                      Pilih sisi & kalibrasi
                    </Action>
                  ) : (
                    <Action
                      icon={Play}
                      onClick={() => {
                        startAnalysisTool(guideItem);
                      }}
                    >
                      Mulai wizard landmark
                    </Action>
                  )}
                  <small>
                    {guideItem.id === "hallux-valgus"
                      ? "Cocokkan sisi dan anatomi pada X-ray pasien."
                      : "Cocokkan titik dengan X-ray pasien."}
                  </small>
                </>
              )}
            </aside>
            </>
          )}
          {!hasImage && (
            <div className={styles.emptyCanvas}>
              <ImagePlus size={32} />
              <h2>{reference.fullLabel}</h2>
              <p>Pilih sisi dan kalibrasi skala untuk memulai pengukuran.</p>
              <div className={styles.emptyCanvasActions}>
                <Action icon={ImagePlus} onClick={actions.upload} disabled={practiceImageLoading}>
                  Upload X-ray
                </Action>
                {actions.openPracticeImage && (
                  <div className={styles.practiceImagePicker}>
                    <label htmlFor="practice-xray">Contoh X-ray</label>
                    <select id="practice-xray" value={practiceSampleId} disabled={practiceImageLoading} onChange={(event) => setPracticeSampleId(event.target.value)}>
                      {PRACTICE_IMAGES.map((sample) => <option key={sample.id} value={sample.id}>{sample.label}</option>)}
                    </select>
                    <Action icon={Play} onClick={() => actions.openPracticeImage(practiceSampleId)} disabled={practiceImageLoading}>
                      {practiceImageLoading ? "Memuat contoh…" : "Coba dengan contoh"}
                    </Action>
                    <small><a href={practiceSample.source} target="_blank" rel="noreferrer">{practiceSample.credit}</a> · <a href={practiceSample.licenseUrl} target="_blank" rel="noreferrer">{practiceSample.license}</a></small>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
          <div className={styles.canvasDockBottom}>
            <div className={styles.dockFooter} aria-label="Kontrol tampilan dan hasil">
          <div className={styles.viewTools}>
            <Action ref={focusEntryRef} icon={Maximize2} aria-label="Layar penuh canvas" title="Layar penuh canvas" disabled={!hasImage} onClick={toggleFullCanvas} />
            <span>{toolLabel}</span>
            <Action
              icon={SlidersHorizontal}
              aria-label="Object settings"
              onClick={() => {
                if (isCompactLayout && hasSelection) {
                  setExpanded(false);
                  setSheet("selection");
                } else {
                  actions.properties?.();
                }
              }}
              disabled={!hasImage}
            />
            <Action
              icon={Focus}
              aria-label="Fit screen"
              onClick={actions.fit}
              disabled={!hasImage}
            />
            <button
              type="button"
              onClick={actions.zoomReset}
              title="Reset zoom 100%"
            >
              {zoom}%
            </button>
          </div>
              {!coronalActive && !bonePanel && measurementToolActive && actions.hasMeasurementDraft && actions.clearMeasurementDraft && (
                <Action icon={X} onClick={actions.clearMeasurementDraft} title="Hapus pengukuran sementara">Hapus draf</Action>
              )}
              {!coronalActive && !bonePanel && (hasAnalysisResults || alignmentPlan || procedure === "tka" && canProceed) && (
                <Action icon={Ruler} className={styles.dockResultAction} data-highlight={Boolean(primaryCanvasResult?.highlight)} active={dockResultsOpen} aria-expanded={dockResultsOpen} aria-label="Buka hasil pengukuran" onClick={() => {
                  setDockResultsOpen((current) => !current);
                  setExpandedPlanPanels((panels) => ({ ...panels, [procedure]: false }));
                }}>
                  {primaryCanvasResult ? `${primaryCanvasResult.metric} ${primaryCanvasResult.highlight ? "≈ " : ""}${typeof primaryCanvasResult.value === "number" ? primaryCanvasResult.value.toFixed(1) + "°" : primaryCanvasResult.value}` : "Hasil"}
                </Action>
              )}
              {!coronalActive && !bonePanel && componentPlanPanel && (
                <Action icon={ClipboardList} active={planPanelExpanded} aria-expanded={planPanelExpanded} onClick={() => {
                  setExpandedPlanPanels((panels) => ({ ...panels, [procedure]: !panels[procedure] }));
                  setDockResultsOpen(false);
                }}>{planTitle}</Action>
              )}
            </div>
            {!coronalActive && !bonePanel && dockResultsOpen && <div className={styles.dockDetails}>
          {!coronalActive && !bonePanel && procedure === "tka" && !guideItem && (
            <div className={styles.tkaCanvasPanels} data-expanded={resectionExpanded}>
            {alignmentPlan && (
            <aside
              className={styles.resectionSummary}
              data-minimized={!resectionExpanded}
              aria-label="TKA resection preview"
            >
              <header>
                <span>Koreksi</span>
                <strong>
                  {resectionExpanded
                    ? "Potongan TKA"
                    : `Target ${alignmentPlan.targetHkaDeg.toFixed(1)}°`}
                </strong>
                <button
                  type="button"
                  onClick={() => setResectionExpanded((value) => !value)}
                  aria-label={
                    resectionExpanded ? "Minimalkan simulasi" : "Buka simulasi"
                  }
                  aria-expanded={resectionExpanded}
                >
                  <ChevronDown size={14} />
                </button>
              </header>
              {alignmentSettings?.axes?.some((axis) => axis.available) && (
                <details className={styles.visibilityDetails}>
                <summary><Eye size={14} /> Visibilitas garis <ChevronDown size={14} /></summary>
                <fieldset className={styles.axisVisibility}>
                  <legend className={styles.srOnly}>Tampilkan / sembunyikan garis</legend>
                  {alignmentSettings.axes.map((axis) => (
                    <button type="button" key={axis.role} disabled={!axis.available}
                      aria-pressed={axis.visible}
                      aria-label={`${axis.visible ? "Sembunyikan" : "Tampilkan"} garis ${axis.role === "landmarks" ? "landmark HKA" : axis.role === "corrected" ? "hasil koreksi" : axis.role === "mechanical" ? "mekanikal" : "anatomikal"}`}
                      onClick={() => onAlignmentSetting?.(axis.role, !axis.visible)}>
                      {axis.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                      <span>{axis.role === "landmarks" ? "Landmark / HKA" : axis.role === "corrected" ? "Hasil koreksi" : axis.role === "mechanical" ? `Mekanikal${alignmentSettings.estimatedAp ? " (estimasi)" : ""}` : "Anatomikal"}</span>
                      <small>{!axis.available ? "Belum ada" : axis.visible ? "Tampil" : "Tersembunyi"}</small>
                    </button>
                  ))}
                </fieldset>
                </details>
              )}
              {resectionExpanded && (
                <>
                  <div className={styles.resectionActions}>
                    <Action icon={PencilLine} onClick={() => { onAlignmentSetting?.("editAxes"); setResectionExpanded(false); }}>Edit sumbu</Action>
                    <Action icon={Move} onClick={() => { onEditAlignmentLines?.(); setResectionExpanded(false); }}>Edit garis potong</Action>
                  </div>
                  {alignmentSettings?.estimatedAp && (
                    <div className={styles.resectionActions}>
                      <Action icon={Target} onClick={() => { onAlignmentSetting?.("axisBuilderFemoral"); setResectionExpanded(false); }}>Axis femur dari diameter</Action>
                      <Action icon={Target} onClick={() => { onAlignmentSetting?.("axisBuilderTibial"); setResectionExpanded(false); }}>Axis tibia dari diameter</Action>
                    </div>
                  )}
                  <Action icon={Target} onClick={() => { onAlignmentSetting?.("femoralAtKnee"); setResectionExpanded(false); }}>
                    Pusatkan distal cut di lutut
                  </Action>
                  <label className={styles.alignmentMode}>
                    Target alignment
                    <select
                      value={alignmentMode || "mechanical"}
                      onChange={(event) =>
                        onAlignmentMode?.(event.target.value)
                      }
                    >
                      <option value="mechanical">
                        Mekanikal · netral 0°
                      </option>
                      <option value="preserve">
                        Pertahankan anatomi terukur
                      </option>
                      <option value="custom">Target manual</option>
                    </select>
                  </label>
                  {alignmentMode === "custom" && (
                    <label className={styles.customTarget}>
                      Target mFA-mTA
                      <span>
                        <input
                          type="number"
                          min="-10"
                          max="10"
                          step="0.5"
                          value={customTargetHkaDeg ?? 0}
                          onChange={(event) =>
                            onCustomTargetHkaDeg?.(event.target.value)
                          }
                        />
                        deg
                      </span>
                    </label>
                  )}
                  <div className={styles.resectionGrid}>
                    <section>
                      <strong>Hasil femur</strong>
                      <small>{alignmentSettings?.manualFemoralCut ? "Garis manual" : "Dari preset"}</small>
                      <span>
                        Medial {alignmentPlan.femoral.medialMm.toFixed(1)} mm
                      </span>
                      <span>
                        Lateral {alignmentPlan.femoral.lateralMm.toFixed(1)} mm
                      </span>
                    </section>
                    <section>
                      <strong>Hasil tibia</strong>
                      <small>{alignmentSettings?.manualTibialCut ? "Garis manual" : "Dari preset"}</small>
                      <span>
                        Medial {alignmentPlan.tibial.medialMm.toFixed(1)} mm
                      </span>
                      <span>
                        Lateral {alignmentPlan.tibial.lateralMm.toFixed(1)} mm
                      </span>
                    </section>
                  </div>
                  <div className={styles.resectionSettings}>
                    {alignmentSettings?.estimatedAp && <label>
                      Offset femur (estimasi)
                      <span>
                        <input type="number" min="-15" max="15" step="0.5"
                          key={alignmentSettings.femoralOffsetDeg}
                          defaultValue={alignmentSettings.femoralOffsetDeg ?? 0}
                          onBlur={(event) => {
                            const current = alignmentSettings.femoralOffsetDeg ?? 0;
                            const { value } = event.currentTarget;
                            const offset = Number(value);
                            if (value !== "" && Number.isFinite(offset) && offset >= -15 && offset <= 15) {
                              if (offset !== current) onAlignmentSetting?.("femoralOffsetDeg", offset);
                            } else event.currentTarget.value = String(current);
                          }}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                        deg
                      </span>
                      <small>Default 5° (Bradbury 2025)</small>
                    </label>}
                    <label>
                      Preset femur
                      <span>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          step="0.5"
                          key={`femoral-${alignmentSettings?.femoralResectionMm}`}
                          defaultValue={alignmentSettings?.femoralResectionMm ?? 9}
                          onBlur={(event) => {
                            const value = Number(event.target.value);
                            if (event.target.value && Number.isFinite(value) && value >= 1 && value <= 20) {
                              if (value !== (alignmentSettings?.femoralResectionMm ?? 9)) onAlignmentSetting?.("femoralResectionMm", value);
                            } else event.target.value = String(alignmentSettings?.femoralResectionMm ?? 9);
                          }}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                        />
                        mm
                      </span>
                    </label>
                    <label>
                      Preset tibia
                      <span>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          step="0.5"
                          key={`tibial-${alignmentSettings?.tibialResectionMm}`}
                          defaultValue={alignmentSettings?.tibialResectionMm ?? 2}
                          onBlur={(event) => {
                            const value = Number(event.target.value);
                            if (event.target.value && Number.isFinite(value) && value >= 1 && value <= 20) {
                              if (value !== (alignmentSettings?.tibialResectionMm ?? 2)) onAlignmentSetting?.("tibialResectionMm", value);
                            } else event.target.value = String(alignmentSettings?.tibialResectionMm ?? 2);
                          }}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                        />
                        mm
                      </span>
                    </label>
                  </div>
                  <div className={styles.resectionTarget}>
                    <span>{alignmentSettings?.estimatedAp ? "Target estimasi AP" : "Target"}</span>
                    <strong>
                      mFA-mTA {alignmentPlan.targetHkaDeg.toFixed(1)}°
                    </strong>
                    <small>
                      Rotasi tibia{" "}
                      {alignmentPlan.tibialPreviewRotationDeg.toFixed(1)}°
                    </small>
                  </div>
                  {alignmentSettings?.hasSelectedAxisLine && <fieldset className={styles.axisVisibility}>
                    <legend>Gunakan line aktif sebagai sumbu femoral</legend>
                    <Action icon={Target} onClick={() => onAlignmentSetting?.("bindMechanical")}>Mekanikal</Action>
                    <Action icon={PencilLine} onClick={() => onAlignmentSetting?.("bindAnatomical")}>Anatomikal / IM</Action>
                  </fieldset>}
                  {!alignmentSettings?.hasAnatomicalAxis && !alignmentSettings?.estimatedAp && (
                    <Action icon={PencilLine} onClick={() => {
                      onAlignmentSetting?.("editIm");
                      setResectionExpanded(false);
                    }}>Sesuaikan garis IM</Action>
                  )}
                  {Number.isFinite(alignmentSettings?.femoralValgusAngleDeg) && <output>
                    Sudut antar-sumbu{alignmentSettings.estimatedAp ? " (estimasi)" : ""}: {alignmentSettings.femoralValgusAngleDeg.toFixed(1)}°
                  </output>}
                  <Action
                    icon={Layers}
                    className={styles.resectionPrimary}
                    disabled={alignmentCutInvalid || alignmentPreviewBusy}
                    onClick={() => {
                      onCreateAlignmentPreview?.();
                      setResectionExpanded(false);
                    }}
                  >
                    {alignmentPreviewBusy ? "Memproses potongan..." : "Terapkan potongan + SVG"}
                  </Action>
                  <small>
                    {alignmentCutInvalid ? "Garis cut tidak valid. Atur kembali kedua ujung garis." : "Simulasi planning. Verifikasi landmark dan hasil secara klinis."}
                  </small>
                </>
              )}
            </aside>
            )}
            {tkaSizePredictions.length > 0 && (
              <details className={styles.tkaSizePredictions}>
                <summary>Prediksi Normmed <ChevronDown size={14} /></summary>
                {tkaSizePredictions.map((item) => (
                  <section key={item.role}>
                    <strong>{item.label}</strong>
                    <label>
                      {item.source} (mm)
                      <input
                        key={`${item.role}-${item.widthMm.toFixed(2)}`}
                        type="number" min="0.1" max="200" step="0.1"
                        aria-label={`Lebar ML ${item.label}`}
                        defaultValue={item.widthMm.toFixed(1)}
                        onBlur={(event) => {
                          const value = Number(event.target.value);
                          if (event.target.value && Number.isFinite(value) && value > 0 && value <= 200) {
                            if (value !== Number(item.widthMm.toFixed(1))) onAdjustTkaCutWidth?.(item.role, value);
                          } else event.target.value = item.widthMm.toFixed(1);
                        }}
                        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                      />
                    </label>
                    <span>Size {item.size} · ML {item.referenceMm} mm</span>
                    <small>Selisih {item.deltaMm.toFixed(1)} mm{item.outsideCatalog ? " · Di luar katalog" : ""}</small>
                    <label>Ukuran SVG AP
                      <select
                        aria-label={`Ukuran SVG ${item.label}`}
                        value={normmedSizeChoices[`${item.role}:${item.widthMm}`] || ""}
                        onChange={(event) => setNormmedSizeChoices((current) => ({ ...current, [`${item.role}:${item.widthMm}`]: event.target.value }))}
                      >
                        <option value="">{item.outsideCatalog ? "Pilih ukuran manual" : `Prediksi: Size ${item.size}`}</option>
                        {item.sizes.map((size) => <option key={size.size} value={size.size}>Size {size.size} · ML {size.width} mm</option>)}
                      </select>
                    </label>
                    <Action icon={Plus} disabled={normmedInsertBusy || (item.outsideCatalog && !normmedSizeChoices[`${item.role}:${item.widthMm}`])} onClick={async () => {
                      setNormmedInsertBusy(true);
                      setNormmedInsertStatus("");
                      try {
                        const added = await onUseTkaPrediction?.(item.role, normmedSizeChoices[`${item.role}:${item.widthMm}`] || null);
                        setNormmedInsertStatus(added ? `${item.label}: SVG ditambahkan.` : "SVG belum ditambahkan. Periksa gambar dan kalibrasi.");
                      } catch {
                        setNormmedInsertStatus("SVG gagal dimuat. Coba kembali.");
                      } finally { setNormmedInsertBusy(false); }
                    }}>
                      Pasang SVG AP
                    </Action>
                  </section>
                ))}
                <small role="status">{normmedInsertBusy ? "Memuat SVG..." : normmedInsertStatus}</small>
                <small>Perkiraan ML, bukan ukuran final. Kedua SVG merupakan kontur perkiraan; verifikasi AP, geometri, dan skala. Tibia DRAFT.</small>
              </details>
            )}
            {analysisResultList}
            </div>
          )}
              {procedure !== "tka" && analysisResultList}
            </div>}
            {!coronalActive && !bonePanel && planPanelExpanded && componentPlanPanel && <div className={styles.dockDetails}>{componentPlanPanel}</div>}
          </div>
        </section>
        {bonePanel && !coronalActive && <div className={styles.boneDock}>{bonePanel}</div>}
        {coronalActive && <aside className={styles.coronalPanel} aria-label="Panel Coronal Alignment">{coronalPanel}</aside>}
        {!coronalActive && !bonePanel && !isCompactLayout && <aside
          className={styles.inspector}
          data-procedure={procedure}
          aria-label={logOpen ? "Planning Log" : "Object properties and layers"}
        >
          <div className={styles.rightPanelControls}>
            <Action
              icon={rightPanelCollapsed ? PanelRightOpen : PanelRightClose}
              aria-label={rightPanelCollapsed ? "Buka panel kanan" : "Ciutkan panel kanan"}
              title={rightPanelCollapsed ? "Buka panel kanan" : "Ciutkan panel kanan"}
              aria-controls={rightPanelContentId}
              aria-expanded={!rightPanelCollapsed}
              onClick={() => setRightPanelCollapsed((value) => !value)}
            />
            {!rightPanelCollapsed && <Action
              icon={rightPanelWide ? Minus : Maximize2}
              aria-label={rightPanelWide ? "Kembalikan lebar panel kanan" : "Perlebar panel kanan"}
              title={rightPanelWide ? "Kembalikan lebar panel kanan" : "Perlebar panel kanan"}
              onClick={() => setRightPanelWide((value) => !value)}
            />}
          </div>
          <div id={rightPanelContentId} className={styles.rightPanelContent} hidden={rightPanelCollapsed}>
          {logOpen ? (
            log
          ) : (
            <>
              <div className={styles.inspectorHeading}>
                <div>
                  <small>
                    {selectedLayer
                      ? "Selected object"
                      : activeMeasurementRow
                        ? "Selected measurement"
                        : selectedImplant
                        ? "Selected template"
                        : "Workspace"}
                  </small>
                  <h2>
                    {selectedLayer?.name ||
                      activeMeasurementRow?.name ||
                      selectedImplant?.label ||
                      "Properties"}
                  </h2>
                </div>
                <Action
                  icon={SlidersHorizontal}
                  aria-label="Open detailed properties"
                  disabled={!hasImage || !selectedLayer}
                  onClick={() => activate(actions.properties)}
                />
              </div>
              {procedure === "tka" && layerSection}
              {hasSelection ? selectionProperties : selectedImplant ? (
                <div className={styles.inspectorBody}>
                  <div className={styles.implantPreview}>
                    <img src={selectedImplant.imageSrc} alt="" />
                    <span>
                      {selectedImplant.brand}
                      <strong>{selectedImplant.system}</strong>
                    </span>
                  </div>
                  <div className={styles.propertySummary}>
                    <span>
                      {selectedImplant.type} ·{" "}
                      {selectedImplant.templateSource || "template"}
                    </span>
                    <strong>Size {selectedImplant.size}</strong>
                  </div>
                  <Action
                    icon={Plus}
                    disabled={!calibrated || implantInsertBusy}
                    onClick={insertSelectedImplant}
                  >
                    {implantInsertBusy ? "Memuat..." : "Sisipkan template aktif"}
                  </Action>
                  {implantInsertError && <p role="alert">{implantInsertError}</p>}
                </div>
              ) : (
                <div className={styles.inspectorEmpty}>
                  <MousePointer2 size={20} />
                  <p>Pilih implant atau layer untuk mengedit propertinya.</p>
                </div>
              )}
              {procedure !== "tka" && layerSection}
              <div className={styles.inspectorFooter}>
                <Action
                  icon={Plus}
                  disabled={procedure !== "hip" && !hasImage}
                  onClick={startImplantBrowser}
                >
                  Pilih Implant
                </Action>
                <Action
                  icon={ClipboardList}
                  disabled={!hasImage}
                  onClick={() => setLogOpen(true)}
                >
                  Log Perencanaan
                </Action>
              </div>
            </>
          )}
          </div>
        </aside>}
      </div>
      <nav
        className={styles.mobileNav}
        aria-label="Alat kanvas ponsel"
        hidden={Boolean(implantBrowserOpen || exportOpen || coronalActive || bonePanel)}
      >
        {quickTools.slice(0, 2).map(({ id, icon: Icon }) => {
          const item = toolById(id);
          return (
            <Action
              key={id}
              icon={Icon}
              disabled={!item || item.disabled}
              active={Boolean(item?.active)}
              aria-pressed={Boolean(item?.active)}
              onClick={() => runTool(id)}
            >
              {id === "move" ? "Pilih" : "Geser"}
            </Action>
          );
        })}
        <Action
          icon={Ruler}
          disabled={!hasImage}
          active={measurementToolActive}
          aria-expanded={sheet === "tools"}
          aria-description={measurementToolActive ? "Alat ukur aktif" : undefined}
          aria-controls={sheet === "tools" ? "planning-actions-sheet" : undefined}
          onClick={openTools}
        >
          Ukur
        </Action>
        <Action
          icon={ClipboardList}
          disabled={!hasImage}
          aria-expanded={sheet === "log"}
          aria-controls={sheet === "log" ? "planning-actions-sheet" : undefined}
          onClick={() =>
            sheet === "log" ? setSheet(null) : openPlanningLog()
          }
        >
          Log
        </Action>
        <Action
          icon={MoreHorizontal}
          aria-expanded={sheet === "more"}
          aria-controls={sheet === "more" ? "planning-actions-sheet" : undefined}
          onClick={openMoreSheet}
        >
          Lainnya
        </Action>
      </nav>
      <div className={styles.status}>
        <span>{status}</span>
        <span>
          {layers.length} layer / {measurements.length} ukur
        </span>
      </div>
      {showWorkspaceSheet && (
        <div
          className={styles.sheet}
          id="planning-actions-sheet"
          ref={sheetRef}
          tabIndex={-1}
          role="dialog"
          aria-label={
            sheet === "selection"
              ? "Objek terpilih"
              : sheet === "tools"
                ? "Alat ukur"
                : sheet === "more"
                  ? "Lainnya"
                  : `Planning ${sheet}`
          }
          data-expanded={expanded}
          data-section={sheet}
        >
          <div className={styles.sheetHeader}>
            <button
              type="button"
              className={styles.handle}
              aria-label={expanded ? "Perkecil panel" : "Perbesar panel"}
              aria-expanded={expanded}
              onClick={() => {
                if (sheetSwiped.current) {
                  sheetSwiped.current = false;
                  return;
                }
                setExpanded((value) => !value);
              }}
              onPointerDown={(e) => {
                sheetSwiped.current = false;
                drag.current = e.clientY;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (drag.current === null) return;
                const dy = e.clientY - drag.current;
                sheetSwiped.current = Math.abs(dy) > 8;
                const node = sheetRef.current;
                if (node) {
                  node.style.transition = "none";
                  node.style.transform = `translateY(${Math.max(-60, Math.min(dy, 200))}px)`;
                }
              }}
              onPointerUp={(e) => {
                if (drag.current === null) return;
                const dy = e.clientY - drag.current;
                drag.current = null;
                sheetSwiped.current = Math.abs(dy) > 8;
                const node = sheetRef.current;
                if (node) {
                  node.style.transition = "transform 0.18s ease";
                  node.style.transform = "";
                }
                if (dy > 80) {
                  setSheet(null);
                } else if (Math.abs(dy) > 25) {
                  setExpanded(dy < 0);
                }
              }}
              onPointerCancel={() => {
                drag.current = null;
                sheetSwiped.current = false;
                const node = sheetRef.current;
                if (node) {
                  node.style.transition = "transform 0.18s ease";
                  node.style.transform = "";
                }
              }}
            >
              {sheet === "log" ? <strong className={styles.logSheetTitle}>Planning Log</strong> : sheet === "selection" ? (
                <span className={styles.selectionTitle}>
                  <small>{selectedLayer ? "Layer terpilih" : "Pengukuran terpilih"}</small>
                  <strong>{selectedLayer?.name || activeMeasurementRow?.name || activeMeasurementRow?.key}</strong>
                </span>
              ) : sheet === "tools" ? (
                <strong className={styles.logSheetTitle}>Alat ukur</strong>
              ) : sheet === "more" ? (
                <strong className={styles.logSheetTitle}>Lainnya</strong>
              ) : <span />}
            </button>
            {sheet === "log" && <>
              {logTab === "measurements" && (
                <Action icon={Search}
                  aria-label={searchVisible ? "Tutup pencarian" : "Cari pengukuran"}
                  aria-expanded={searchVisible}
                  title={searchVisible ? "Tutup pencarian" : "Cari pengukuran"}
                  active={searchVisible}
                  onClick={() => {
                    setMeasurementSearchOpen(!searchVisible);
                    if (searchVisible) setMeasurementSearch("");
                  }} />
              )}
              <Action icon={ImagePlus} disabled={!hasImage || !actions.addPhoto}
                aria-label="Tambah foto ke canvas" title="Tambah foto ke canvas"
                onClick={() => activate(actions.addPhoto)} />
              <Action icon={FileText} disabled={!hasImage}
                aria-label="Ekspor laporan" title="Ekspor laporan"
                onClick={openReportExport} />
              <Action
                icon={ChevronUp}
                className={`${styles.expandToggle} ${expanded ? styles.expandToggleOpen : ""}`}
                aria-label={expanded ? "Kembalikan tinggi Planning Log" : "Perbesar Planning Log"}
                aria-expanded={expanded}
                title={expanded ? "Kembalikan ukuran" : "Lebarkan ke atas"}
                onClick={() => setExpanded((value) => !value)}
              />
            </>}
            {sheet === "selection" && (
              <Action icon={SlidersHorizontal} aria-label="Pengaturan lanjutan"
                onClick={() => activate(actions.properties)} />
            )}
            <Action
              icon={X}
              aria-label="Tutup panel"
              onClick={() => setSheet(null)}
            />
          </div>
          <div className={styles.sheetContent} data-section={sheet}>
            {sheet === "workflow" ? (
              workflow
            ) : sheet === "log" ? (
              log
            ) : sheet === "selection" ? (
              selectionProperties
            ) : sheet === "more" ? (
              moreMenu
            ) : (
              <>
                <h2>Pengukuran</h2>
                <div className={styles.buttonGrid}>
                  {tools
                    .filter((item) =>
                      Object.hasOwn(MOBILE_TOOL_LABELS, item.id) ||
                      (!isCompactLayout && item.id === "centerLock"),
                    )
                    .map((item) => (
                      <Action
                        key={item.id}
                        icon={item.icon}
                        active={item.active}
                        aria-pressed={item.active}
                        disabled={item.disabled}
                        onClick={() => runTool(item.id)}
                      >
                        {MOBILE_TOOL_LABELS[item.id] || item.label}
                      </Action>
                    ))}
                </div>
                {!isCompactLayout && (
                  <>
                    <h2>Object Tools</h2>
                    <div className={styles.buttonGrid}>
                      {tools
                        .filter((item) =>
                          [
                            "move",
                            "pan",
                            "rotate",
                            "size",
                            "cut",
                            "text",
                            "flip",
                            "delete",
                          ].includes(item.id),
                        )
                        .map((item) => (
                          <Action
                            key={item.id}
                            icon={item.icon}
                            active={item.active}
                            disabled={item.disabled}
                            onClick={() => runTool(item.id)}
                          >
                            {item.label}
                          </Action>
                        ))}
                    </div>
                    <h2>Shapes</h2>
                    <div className={styles.buttonGrid}>
                      {tools
                        .filter((item) =>
                          ["shapeSquare", "shapeTriangle"].includes(item.id),
                        )
                        .map((item) => (
                          <Action
                            key={item.id}
                            icon={item.icon}
                            active={item.active}
                            disabled={item.disabled}
                            onClick={() => runTool(item.id)}
                          >
                            {item.label}
                          </Action>
                        ))}
                    </div>
                  </>
                )}
                <h2>
                  {procedure === "tka"
                    ? "Analisis lutut"
                    : procedure === "foot"
                      ? "Analisis kaki"
                      : "Analisis pelvis"}
                </h2>
                <div className={styles.buttonGrid}>
                  {analysisTools.map((item) => (
                    <Action
                      key={item.id}
                      icon={item.icon}
                      active={item.active}
                      aria-pressed={Boolean(item.active)}
                      disabled={item.available === false}
                      title={item.available === false ? item.progress : undefined}
                      onClick={() => openAnalysisGuide(item)}
                    >
                      {item.label}
                    </Action>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {implantBrowserOpen && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget)
              setImplantBrowserOpen(false);
          }}
        >
          <section
            className={`${styles.modalPanel} ${styles.implantBrowser}`}
            role="dialog"
            aria-modal="true"
            aria-label="Select implant"
          >
            <header>
              <div>
                <small>Pustaka template</small>
                <h2>Pilih Implant</h2>
              </div>
              <Action
                icon={X}
                aria-label="Tutup pustaka implant"
                onClick={() => setImplantBrowserOpen(false)}
              />
            </header>
            <div className={styles.implantBrowserBody}>
              {procedure === "hip" && (
                <section className={styles.cupPresetCard} aria-label="Preset Cup 3D">
                  <div>
                    <strong>Cup 3D kiri · 50 mm</strong>
                    <small>HA · Liner 20° · Inklinasi 63° · Anteversi 15° · Rotasi lip 141°</small>
                  </div>
                  <Action icon={Settings2} onClick={() => openCupSettings(null)}>Atur Cup 3D</Action>
                  <Action icon={Plus} onClick={() => setThaSettingsOpen(true)}>Liner + Head + Stem 3D</Action>
                </section>
              )}
              <label className={styles.searchField}>
                <Search size={16} />
                <input
                  value={implantSearch}
                  onChange={(event) => setImplantSearch(event.target.value)}
                  placeholder="Cari implant..."
                />
              </label>
              <div className={styles.implantTabs}>
                {procedure === "hip" ? (
                  ["stem", "cup", "liner", "head"].map((type) => (
                    <button
                      type="button"
                      key={type}
                      data-active={component === type}
                      onClick={() => {
                        const nextComponent = component === type ? "" : type;
                        setComponent(nextComponent);
                        setSystem("");
                        setZimmerStemFamily("");
                        setCupType("");
                        setImplantSearch("");
                        const firstItem = componentAvailable.find(
                          (item) =>
                            (!nextComponent || item.type === nextComponent) &&
                            (!brand || item.brand === brand) &&
                            (brand !== "Zimmer" ||
                              nextComponent !== "stem" ||
                              getZimmerTemplateSource(item) ===
                                zimmerTemplateSource),
                        );
                        if (firstItem) selectImplantTemplate(firstItem.id);
                      }}
                    >
                      {type}
                    </button>
                  ))
                ) : (
                  <button type="button" data-active>
                    Knee
                  </button>
                )}
              </div>
              {procedure === "tka" ? (
                <div
                  className={styles.kneeComponentTabs}
                  role="tablist"
                  aria-label="Knee implant component"
                >
                  {KNEE_COMPONENTS.map((item) => (
                    <button
                      type="button"
                      key={item.key}
                      data-active={kneeComponent === item.key}
                      role="tab"
                      aria-selected={kneeComponent === item.key}
                      onClick={() => {
                        setKneeComponent(item.key);
                        setBrand("");
                        setSystem("");
                        setZimmerStemFamily("");
                        setCupType("");
                        setImplantSearch("");
                        const firstItem = available.find(
                          (implant) => getKneeComponent(implant) === item.key,
                        );
                        if (firstItem) selectImplantTemplate(firstItem.id);
                      }}
                    >
                      <img src={item.icon} alt="" />
                      <span>
                        <strong>{item.label}</strong>
                        <small>
                          {kneeComponentCounts[item.key] || 0} template
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
              <label>
                Brand
                <select
                  value={brand}
                  onChange={(event) => {
                    const nextBrand = event.target.value;
                    setBrand(nextBrand);
                    setSystem("");
                    setZimmerStemFamily("");
                    setCupType("");
                    const shouldFilterSource =
                      nextBrand === "Zimmer" &&
                      zimmerTemplateSourceCounts.svg > 0 &&
                      (procedure === "tka" || component === "stem");
                    const firstItem = componentAvailable.find(
                      (item) =>
                        (!nextBrand || item.brand === nextBrand) &&
                        (!component || item.type === component) &&
                        (!shouldFilterSource ||
                          getZimmerTemplateSource(item) === zimmerTemplateSource),
                    );
                    if (firstItem) selectImplantTemplate(firstItem.id);
                  }}
                >
                  <option value="">All brands</option>
                  {brands.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              {canChooseZimmerSource ? (
                <div
                  className={styles.zimmerSourceTabs}
                  role="tablist"
                  aria-label="Sumber template Zimmer"
                >
                  {[
                    { key: "ruler", label: "Ruler" },
                    { key: "svg", label: "SVG" },
                  ].map((source) => (
                    <button
                      type="button"
                      key={source.key}
                      data-active={zimmerTemplateSource === source.key}
                      role="tab"
                      aria-selected={zimmerTemplateSource === source.key}
                      onClick={() => {
                        setZimmerTemplateSource(source.key);
                        setSystem("");
                        setZimmerStemFamily("");
                        setImplantSearch("");
                        const firstItem = componentAvailable.find(
                          (item) =>
                            item.brand === "Zimmer" &&
                            (!component || item.type === component) &&
                            getZimmerTemplateSource(item) === source.key,
                        );
                        if (firstItem) selectImplantTemplate(firstItem.id);
                      }}
                    >
                      <strong>{source.label}</strong>
                      <small>
                        {zimmerTemplateSourceCounts[source.key] || 0} template
                      </small>
                    </button>
                  ))}
                </div>
              ) : null}
              {procedure === "hip" &&
              component === "stem" &&
              brand === "Zimmer" ? (
                <label>
                  Stem model
                  <select
                    value={zimmerStemFamily}
                    onChange={(event) => {
                      const nextFamily = event.target.value;
                      setZimmerStemFamily(nextFamily);
                      setSystem("");
                      const firstItem = sourceAvailable.find(
                        (item) =>
                          item.type === "stem" &&
                          item.brand === "Zimmer" &&
                          (!nextFamily ||
                            getZimmerStemFamily(item) === nextFamily),
                      );
                      if (firstItem) selectImplantTemplate(firstItem.id);
                    }}
                  >
                    <option value="">All Zimmer stems</option>
                    {zimmerStemFamilies.map((family) => (
                      <option value={family} key={family}>
                        {family}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {procedure === "hip" && component === "cup" ? (
                <label>
                  Cup type
                  <select
                    value={cupType}
                    onChange={(event) => {
                      const nextCupType = event.target.value;
                      setCupType(nextCupType);
                      setSystem("");
                      const firstItem = sourceAvailable.find(
                        (item) =>
                          item.type === "cup" &&
                          (!nextCupType || getCupType(item) === nextCupType),
                      );
                      if (firstItem) selectImplantTemplate(firstItem.id);
                    }}
                  >
                    <option value="">All cup types</option>
                    {cupTypes.map((type) => (
                      <option value={type} key={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className={styles.implantGrid}>
                {visibleChoices.length ? (
                  mobileCatalogPage.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      data-selected={item.id === selectedImplantId}
                      onClick={() => selectImplantTemplate(item.id)}
                    >
                      <img src={item.imageSrc} alt="" loading="lazy" decoding="async" />
                      <span>
                        <strong>{item.label}</strong>
                        <small>
                          {item.brand} · {item.system}
                        </small>
                        <em>Size {item.size}</em>
                      </span>
                    </button>
                  ))
                ) : (
                  <p className={styles.empty}>Implant tidak ditemukan.</p>
                )}
                {mobileCatalogPage.length < visibleChoices.length && (
                  <button className={styles.catalogMore} type="button" onClick={() => setImplantPageSize((size) => size + 24)}>
                    Tampilkan lainnya · {mobileCatalogPage.length} / {visibleChoices.length}
                  </button>
                )}
              </div>
              {implantInsertError && <p role="alert">{implantInsertError}</p>}
            </div>
            <footer>
              <Action disabled={implantInsertBusy} onClick={() => setImplantBrowserOpen(false)}>
                Batal
              </Action>
              <Action
                icon={Plus}
                className={styles.primaryAction}
                disabled={!calibrated || !selectedImplant || implantInsertBusy || actions.cupPresetBusy}
                onClick={insertSelectedImplant}
              >
                {implantInsertBusy ? "Memuat..." : "Insert Implant"}
              </Action>
            </footer>
          </section>
        </div>
      )}
      {thaSettingsOpen && (
        <WorkspaceThaSettings
          key={thaCup?.id ?? "no-cup"}
          cupConfig={thaCup?.cupConfig ?? null}
          cupId={thaCup?.id ?? null}
          cups={cupsOnCanvas}
          onChooseCup={setThaCupId}
          canAdd={procedure === "hip" && canProceed && session.side === "left" && Boolean(thaCup) && !thaCup.cupLinerSeparate}
          linerSeparated={Boolean(thaCup?.cupLinerSeparate)}
          onAdd={async (config) => {
            const added = await actions.addThaLinerGroup(config, thaCup.id);
            if (added) setImplantBrowserOpen(false);
            return added;
          }}
          onClose={() => { setThaSettingsOpen(false); setThaCupId(null); }}
        />
      )}
      {tkaModelDialog && (
        <PlanningTkaModelDialog layer={tkaModelDialog.layer} side={session.side}
          onApply={actions.applyTkaModel} onClose={() => setTkaModelDialog(null)} />
      )}
      {cupSettings && (
        <WorkspaceCupSettings
          config={cupSettings.config}
          adding={cupSettings.layerId === null}
          shellOnly={Boolean(layers.find((layer) => layer.id === cupSettings.layerId)?.cupLinerSeparate)}
          busy={actions.cupPresetBusy}
          error={cupSettingsError}
          actionLabel={!hasImage ? "Muat X-ray" : !calibrated ? "Kalibrasi X-ray" : cupSettings.layerId === null && session.side !== "left" ? "Pilih sisi kiri" : cupSettings.layerId === null ? "Tambah ke kanvas" : "Terapkan perubahan"}
          onChange={(config) => setCupSettings((settings) => ({ ...settings, config }))}
          onApply={applyCupSettings}
          onClose={() => setCupSettings(null)}
        />
      )}
      {exportOpen && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setExportOpen(false);
          }}
        >
          <section
            className={`${styles.modalPanel} ${styles.exportPanel}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="simple-export-title"
          >
            <header>
              <h2 id="simple-export-title">Ekspor laporan</h2>
              <Action
                icon={X}
                aria-label="Tutup ekspor"
                onClick={() => setExportOpen(false)}
              />
            </header>
            <p>Pilih PDF untuk laporan atau PNG untuk gambar kanvas.</p>
            <div className={styles.exportOptions}>
              <Action
                icon={FileText}
                onClick={() => {
                  setExportOpen(false);
                  actions.report?.();
                }}
              >
                Laporan PDF
              </Action>
              <Action
                icon={ImagePlus}
                onClick={() => {
                  setExportOpen(false);
                  actions.snapshot?.();
                }}
              >
                Gambar PNG
              </Action>
            </div>
          </section>
        </div>
      )}
      {groupEditorOpen && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setGroupEditorOpen(false);
          }}
        >
          <section
            className={`${styles.modalPanel} ${styles.groupModal}`}
            role="dialog"
            aria-modal="true"
            aria-label="Grup objek"
          >
            <header>
              <div>
                <h2>Grup objek</h2>
              </div>
              <Action
                icon={X}
                aria-label="Tutup"
                onClick={() => setGroupEditorOpen(false)}
              />
            </header>
            <div className={styles.groupModalBody}>
              <p>Pilih objek yang akan bergerak bersama. Pintasan: Ctrl+G atau ⌘G.</p>
              <section>
                <strong>Pengukuran dan panduan</strong>
                {measurements
                  .filter((item) => isGroupablePlanningKey(item.id))
                  .map((item) => (
                    <label key={item.id} className={styles.groupObjectRow}>
                      <input
                        type="checkbox"
                        checked={groupSelection.includes(item.id)}
                        onChange={() => toggleGroupSelection(item.id)}
                      />
                      <span>{item.name}</span>
                      <small>{{ line: "Garis", angle: "Sudut", circle: "Lingkaran", guide: "Panduan" }[item.id.split(":")[0]]}</small>
                    </label>
                  ))}
              </section>
              <section>
                <strong>Layer dan potongan</strong>
                {layers.length ? (
                  layers.map((item) => {
                    const key = `layer:${item.id}`;
                    return (
                      <label key={key} className={styles.groupObjectRow}>
                        <input
                          type="checkbox"
                          checked={groupSelection.includes(key)}
                          onChange={() => toggleGroupSelection(key)}
                        />
                        <span>{item.name}</span>
                        <small>{item.kind}</small>
                      </label>
                    );
                  })
                ) : (
                  <p className={styles.empty}>Belum ada layer atau crop.</p>
                )}
              </section>
            </div>
            <footer>
              <Action
                icon={LockOpen}
                disabled={!groupSelection.length}
                onClick={() => {
                  const ungrouped = actions.groupObjects?.({
                    objectKeys: groupSelection,
                    mode: "ungroup",
                  });
                  if (ungrouped) setGroupEditorOpen(false);
                }}
              >
                Lepas grup
              </Action>
              <Action
                icon={Link2}
                className={styles.primaryAction}
                disabled={groupSelection.length < 2}
                onClick={() => {
                  const grouped = actions.groupObjects?.({
                    objectKeys: groupSelection,
                    mode: "group",
                  });
                  if (grouped !== false) setGroupEditorOpen(false);
                }}
              >
                Grup {groupSelection.length || ""}
              </Action>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

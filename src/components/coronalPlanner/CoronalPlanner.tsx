"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  sub,
  norm,
  type Point,
  type Key,
  type Mode,
  type Bone,
} from "../../lib/coronalPlanner/geometry";
import {
  copyPoint,
  exportCase,
  firstKey,
  isCalibrationKey,
  nextMissing,
  removePoints,
  resetBone,
  restoreCase,
  matches,
  newCase,
  pairAvailable,
  coronalReviewTab,
  type CoronalTab,
  type CoronalReview,
  type Cases,
  type CoronalCase,
  type ShaftMethod,
  type WorkspaceSeed,
} from "../../lib/coronalPlanner/workspace";
import {
  drawCoronalOverlay,
  displayKeys,
  landmarkColor,
  splitProject,
  splitUnproject,
  type DisplayMode,
  hitCoronalPoint,
  hitCoronalLineCenter,
  moveCoronalLineCenter,
  type CoronalLineCenter,
  hitCoronalCutHandle,
  cutIsPlaced,
  moveCoronalCutTarget,
  type CoronalCutHandle,
  type Project,
  type Visibility,
} from "../../lib/coronalPlanner/overlay";

import { drawAlignedImage, drawAlignedOverlay, alignCuts, cutPreview, type PreviewMode } from "../../lib/coronalPlanner/preview";

type ActiveMode = Mode | "compare";
type Pointer = ReactPointerEvent<HTMLCanvasElement>;

export function useCoronalPlanner(
  seed: WorkspaceSeed,
  project: Project,
  unproject: Project,
  viewport: { width: number; height: number } = { width: 420, height: 540 },
  /** Project storage; cases survive closing the page once the project is saved. */
  store?: { load: (mode: Mode, side: CoronalCase["side"]) => Partial<CoronalCase> | undefined; save: (d: CoronalCase) => void },
) {
  const [opened, setOpened] = useState(false),
    [mode, setMode] = useState<ActiveMode>(seed.mode);
  const [cases, setCases] = useState<Cases>({}),
    [active, setActive] = useState<Key>("fProx");
  const [cutting, setCutting] = useState(false),
    [placing, setPlacing] = useState(true),
    [confirmed, setConfirmed] = useState(false);
  const defaultShow: Visibility = {
    reference: true, mechanical: true, actual: true, cut: true,
    hatch: true, hatchOpacity: 0.65, thickness: true, compact: true,
  };
  const [show, setShow] = useState<Visibility>(defaultShow);
  const [tab, setTab] = useState<CoronalTab>("Titik");
  const [display, setDisplay] = useState<DisplayMode>("both");
  const [lineWidth, setLineWidth] = useState(2);
  const [showExisting, setShowExisting] = useState(false);
  const [previewing, setPreviewing] = useState<PreviewMode>(false);
  const [history, setHistory] = useState<{ past: CoronalCase[]; future: CoronalCase[] }>({ past: [], future: [] });
  const drag = useRef<{
    id: number;
    key?: Key;
    cut?: CoronalCutHandle;
    center?: CoronalLineCenter;
    startPoint?: Point;
    /** Empty landmark to place if this press turns out to be a tap, not a drag. */
    pending?: { key: Key; at: Point };
    before?: CoronalCase;
    mode: Mode;
    imageId: string;
    cropId: string;
    pane?: Bone;
  } | null>(null);
  const dragFrame = useRef<number | null>(null);
  const pendingDrag = useRef<(() => void) | null>(null);
  function cancelDragFrame() {
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = null;
    pendingDrag.current = null;
  }
  function flushDragFrame() {
    const update = pendingDrag.current;
    cancelDragFrame();
    update?.();
  }
  function queueDragFrame(update: () => void) {
    pendingDrag.current = update;
    if (dragFrame.current === null) {
      dragFrame.current = requestAnimationFrame(() => {
        dragFrame.current = null;
        flushDragFrame();
      });
    }
  }
  const current = mode === "compare" ? undefined : cases[mode],
    same = matches(current, seed);
  const live = opened && same ? current : undefined;
  const previewData = live && previewing ? cutPreview(alignCuts(live), previewing) : null;
  const preview = !!previewData;
  const remember = (state: CoronalCase) =>
    setHistory((h) => ({ past: [...h.past.slice(-49), state], future: [] }));
  const forget = () => setHistory({ past: [], future: [] });
  /** Undo and redo restore landmarks and scale, never the cutting targets. */
  function restore(direction: "past" | "future") {
    const saved = history[direction].at(-1);
    if (!saved || !live || saved.imageId !== live.imageId || saved.cropId !== live.cropId) return;
    const { points, shaftMethod, scaleSource, inheritedScale, knownMm } = saved;
    const next = { ...live, points, shaftMethod, scaleSource, inheritedScale, knownMm };
    setHistory((h) => direction === "past"
      ? { past: h.past.slice(0, -1), future: [...h.future, live] }
      : { past: [...h.past, live], future: h.future.slice(0, -1) });
    patch(next);
    setActive(firstKey(next,displayKeys(next,display)));
  }
  function change(next: CoronalCase, focus?: Key) {
    if (!live) return;
    remember(live);
    patch(next);
    const visible=displayKeys(next,display);
    setActive(focus&&visible.includes(focus)?focus:firstKey(next,visible));
    setPlacing(true);
    setPreviewing(false);
  }
  function place(key: Key, p: Point, keys: Key[]) {
    if (!live) return;
    remember(live);
    setCases((previous) => ({ ...previous, [mode]: copyPoint(previous[mode as Mode]!, key, p) }));
    setActive(nextMissing(live, key, keys) ?? key);
    setConfirmed(false);
  }
  function snapshotReview(d: CoronalCase): CoronalCase {
    const review: CoronalReview = { tab, active, show, display, lineWidth, showExisting, placing, previewing };
    return { ...d, review };
  }
  function saveReview() {
    if (!live) return;
    const saved = snapshotReview(live);
    setCases((old) => ({ ...old, [saved.mode]: saved }));
    store?.save(saved);
  }
  function restoreReview(d: CoronalCase, requested?: CoronalTab) {
    const review = d.review;
    const nextTab = coronalReviewTab(d, requested);
    const nextDisplay = review && ["both", "femur", "tibia", "split"].includes(review.display) ? review.display : "both";
    const keys = displayKeys(d, nextDisplay);
    setTab(nextTab);
    setDisplay(nextDisplay);
    setActive(review?.active && keys.includes(review.active) ? review.active : firstKey(d, keys));
    setShow({ ...defaultShow, ...review?.show });
    setLineWidth(Number.isFinite(review?.lineWidth) ? review!.lineWidth : 2);
    setShowExisting(review?.showExisting === true);
    setPlacing(review?.placing !== false);
    setPreviewing(nextTab === "Simulasi" && (review?.previewing === "cut" || review?.previewing === "aligned") ? review.previewing : false);
  }
  const bind = (which: Mode, requested?: CoronalTab) => {
    const at = { ...seed, mode: which };
    const next = restoreCase(store?.load(which, seed.side), at) ?? newCase(at);
    if (!next) return;
    setCases((old) => ({ ...old, [which]: next }));
    setMode(which);
    restoreReview(next, requested);
    forget();
    setConfirmed(false);
  };
  function open(requested?: CoronalTab) {
    if (opened && live && mode === seed.mode) {
      if (requested) changeTab(requested);
      return;
    }
    setOpened(true);
    setMode(seed.mode);
    const current = cases[seed.mode];
    if (matches(current, seed)) restoreReview(current!, requested);
    else bind(seed.mode, requested);
  }
  function close() {
    saveReview();
    setOpened(false);
    drag.current = null;
  }
  function changeTab(next: CoronalTab) {
    setTab(next);
    if (next === "Titik" || next === "Tampilan") setPreviewing(false);
  }
  function patch(value: Partial<CoronalCase>) {
    if (mode === "compare" || !live) return;
    setCases((old) => ({ ...old, [mode]: { ...old[mode]!, ...value } }));
    setConfirmed(false);
  }
  function select(which: ActiveMode) {
    if (which === mode) return;
    saveReview();
    setMode(which);
    const saved = which === "compare" ? undefined : cases[which];
    if (saved && matches(saved, { ...seed, mode: which as Mode })) restoreReview(saved);
    else {
      setTab("Titik");
      setDisplay("both");
      setPreviewing(false);
    }
    forget();
    drag.current = null;
  }
  useEffect(() => {
    // One scale for every tool: the calibration already set on the canvas.
    if (!live) return;
    const scale =
      typeof seed.mmPerPixel === "number" &&
      seed.mmPerPixel > 0 &&
      Number.isFinite(seed.mmPerPixel)
        ? seed.mmPerPixel
        : null;
    const scaleSource = scale === null ? "none" : "canvas";
    if (scale !== live.inheritedScale || scaleSource !== live.scaleSource) patch({ inheritedScale: scale, scaleSource, knownMm: null });
  }, [seed.mmPerPixel, live?.inheritedScale, live?.scaleSource, live?.imageId]);
  useEffect(() => {
    cancelDragFrame();
    drag.current = null;
    setCutting(false);
    return cancelDragFrame;
  }, [seed.imageId, seed.cropId, seed.side, mode, opened, display]);
  // Wait for a pause so dragging a landmark does not rewrite the project on every move.
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => store?.save(snapshotReview(live)), 400);
    return () => clearTimeout(timer);
  }, [live, tab, active, show, display, lineWidth, showExisting, placing, previewing]);
  function pointer(event: Pointer, phase: "start" | "move" | "end") {
    const old = drag.current;
    if (phase === "end") {
      if (!old || old.id !== event.pointerId) return false;
      flushDragFrame();
      drag.current = null;
      setCutting(false);
      if (old.pending && event.type === "pointerup" && live && old.mode === mode && old.imageId === live.imageId && old.cropId === live.cropId)
        place(old.pending.key, old.startPoint!, displayKeys(live, old.pane ?? display));
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
      return true;
    }
    if (!live || !placing || preview || mode === "compare" || (!old && phase !== "start"))
      return false;
    if (old && old.id !== event.pointerId) return true;
    const rect = event.currentTarget.getBoundingClientRect(),
      q = { x: event.clientX - rect.left, y: event.clientY - rect.top },
      pane =
        display === "split"
          ? (old?.pane ?? (q.x < viewport.width / 2 ? "femur" : "tibia"))
          : undefined,
      paneDisplay = pane ?? display,
      toImage = pane
        ? splitUnproject(unproject, pane, viewport.width, viewport.height)
        : unproject,
      toScreen = pane
        ? splitProject(project, pane, viewport.width, viewport.height)
        : project,
      p = toImage(q.x, q.y);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (phase === "start") {
      if (!event.isPrimary || event.button !== 0) return false;
      const hit = hitCoronalPoint(
        live,
        toScreen,
        q,
        event.pointerType === "touch",
        paneDisplay,
      );
      const cutHit = hitCoronalCutHandle(
        live,
        toScreen,
        q,
        event.pointerType === "touch",
        paneDisplay,
        show,
      );
      const centerHit = hitCoronalLineCenter(live, toScreen, q, event.pointerType === "touch", paneDisplay, show);
      // Femoral and tibial joint points can overlap: a tap places the empty
      // landmark that is being asked for, a drag still moves what is under it.
      const pending = !live.points[active] && !isCalibrationKey(active) && displayKeys(live, paneDisplay).includes(active) &&
        p.x >= 0 && p.y >= 0 && p.x <= live.frame.width && p.y <= live.frame.height
        ? { key: active, at: q } : undefined;
      const landmark = hit ? live.points[hit] : undefined;
      const distance = (point: Point) =>
        norm(sub(toScreen(point.x, point.y), q));
      if (
        cutHit &&
        (!show.compact || cutIsPlaced(cutHit)) &&
        (!landmark || distance(cutHit.point) <= distance(landmark)) &&
        (!centerHit || distance(cutHit.point) <= distance(centerHit.point))
      ) {
        drag.current = {
          id: event.pointerId,
          cut: cutHit,
          pending,
          startPoint: p,
          mode,
          imageId: live.imageId,
          cropId: live.cropId,
          pane,
        };
        setCutting(!pending);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (centerHit && (!landmark || distance(centerHit.point) < distance(landmark))) {
        drag.current = {
          id: event.pointerId,
          center: centerHit,
          pending,
          before: live,
          startPoint: p,
          mode,
          imageId: live.imageId,
          cropId: live.cropId,
          pane,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (
        !hit &&
        (p.x < 0 ||
          p.y < 0 ||
          p.x > live.frame.width ||
          p.y > live.frame.height)
      )
        return false;
      const visibleKeys = displayKeys(live, paneDisplay);
      const key =
        hit ??
        (visibleKeys.includes(active)
          ? active
          : (visibleKeys.find((k) => !live.points[k]) ?? visibleKeys[0]));
      if (!hit) place(key, p, visibleKeys);
      else if (!pending) setActive(key);
      setConfirmed(false);
      drag.current = {
        id: event.pointerId,
        key,
        startPoint: p,
        pending: hit ? pending : undefined,
        before: hit ? live : undefined,
        mode,
        imageId: live.imageId,
        cropId: live.cropId,
        pane,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (
      old &&
      old.mode === mode &&
      old.imageId === live.imageId &&
      old.cropId === live.cropId
    ) {
      if (old.pending) {
        if (norm(sub(q, old.pending.at)) <= 5) {
          event.preventDefault();
          event.stopPropagation();
          return true;
        }
        old.pending = undefined;
        if (old.cut) setCutting(true);
      }
      if (old.before) {
        remember(old.before);
        old.before = undefined;
      }
      // Pointer events can arrive faster than the display refresh rate.
      // All moves use the absolute displacement from the drag start.
      queueDragFrame(() => {
        setCases((previous) => {
          const current = previous[old.mode];
          if (!current || current.imageId !== old.imageId || current.cropId !== old.cropId) return previous;
          let next = current;
          if (old.cut && old.startPoint) {
            const target = moveCoronalCutTarget(old.cut, sub(p, old.startPoint));
            next = { ...current, [old.cut.bone === "femur" ? "fTarget" : "tTarget"]: target };
          } else if (old.center && old.startPoint) {
            next = { ...current, points: moveCoronalLineCenter(old.center, sub(p, old.startPoint), current) };
          } else if (old.key) {
            next = copyPoint(current, old.key, p);
          }
          return next === current ? previous : { ...previous, [old.mode]: next };
        });
        setConfirmed(false);
      });
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  function paint(ctx: CanvasRenderingContext2D) {
    if (!live) return;
    if (preview) {
      drawAlignedOverlay(ctx, previewData, project, lineWidth);
      return;
    }
    if (display !== "split") {
      drawCoronalOverlay(
        ctx,
        live,
        project,
        show,
        active,
        display,
        lineWidth,
        undefined,
        placing,
        cutting,
      );
      return;
    }
    for (const bone of ["femur", "tibia"] as const) {
      const x = bone === "tibia" ? viewport.width / 2 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, viewport.width / 2, viewport.height);
      ctx.clip();
      drawCoronalOverlay(
        ctx,
        live,
        splitProject(project, bone, viewport.width, viewport.height),
        show,
        active,
        bone,
        lineWidth,
        {
          left: x,
          right: x + viewport.width / 2,
          top: 30,
          bottom: viewport.height,
        },
        placing,
        cutting,
      );
      ctx.font = "600 13px system-ui";
      ctx.fillStyle = "#22d3ee";
      ctx.fillText(bone === "femur" ? "Femur" : "Tibia", x + 12, 22);
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = "#64748b";
    ctx.beginPath();
    ctx.moveTo(viewport.width / 2, 0);
    ctx.lineTo(viewport.width / 2, viewport.height);
    ctx.stroke();
    ctx.restore();
  }
  /** Repaints the existing X-ray canvas; no second canvas is shown. */
  function paintImage(ctx: CanvasRenderingContext2D, source: CanvasImageSource) {
    return !!live && preview && drawAlignedImage(ctx, source, previewData, project, viewport.width, viewport.height);
  }
  function download() {
    const ap = cases.ap ? exportCase(cases.ap) : null,
      long = cases.long ? exportCase(cases.long) : null;
    const payload = {
      version: "0.2.0",
      purpose: "education-research-only",
      coordinateSystem: "workspace crop-local image pixels",
      pairConfirmed: confirmed && pairAvailable(cases),
      ap,
      long,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "zakzav-coronal-plan.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function chooseDisplay(which: DisplayMode) {
    setDisplay(which);
    if (!live) return;
    const keys=displayKeys(live,which).filter(key=>!isCalibrationKey(key));
    if (!keys.includes(active)) setActive(firstKey(live,keys));
  }
  return {
    opened,
    tab,
    changeTab,
    mode,
    cases,
    current,
    live,
    active,
    placing,
    cutting,
    confirmed,
    show,
    display,
    setDisplay: chooseDisplay,
    lineWidth,
    setLineWidth,
    showExisting,
    setShowExisting,
    drag,
    open,
    close,
    bind,
    select,
    patch,
    setActive,
    setPlacing,
    setConfirmed,
    setShow,
    pointer,
    paint,
    paintImage,
    preview,
    previewMode: preview ? previewing : false,
    setPreviewing,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => restore("past"),
    redo: () => restore("future"),
    remove: (k: Key) => live && change(removePoints(live, [k]), k),
    reset: (bone: Bone) => live && change(resetBone(live, bone)),
    setMethod: (shaftMethod: ShaftMethod) => live && live.shaftMethod !== shaftMethod && change({ ...live, shaftMethod }),
    download,
    seed,
  };
}
export type Controller = ReturnType<typeof useCoronalPlanner>;

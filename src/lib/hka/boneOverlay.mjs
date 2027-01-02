import { anatomyColors, jointReference } from "../coronalPlanner/geometry.ts";
import {
  drawResectionBand,
  drawResectionThickness,
  drawCutHandle,
  hasResectionBand,
  drawRightAngleLabel,
  drawLineCenterHandle,
  drawCortexDiameter,
} from "../coronalPlanner/overlay.ts";
import { estimateVCA } from "./alignmentBounds.ts";
import {
  bones,
  calculate,
  add,
  mid,
  sub,
  unit,
  dot,
  comparison,
  fmt,
  deviationText,
} from "./boneResection.mjs";
export const slotColors = { A: "#fb923c", B: "#2dd4bf", C: "#f472b6" };
export function boneResectionBands(plan, scale, includeEmpty = false) {
  if (!plan?.confirmed || plan.needsReview) return [];
  const { manual, candidate, angles } = calculate(plan, scale);
  const useCandidate =
    angles && plan.showCandidate !== false && plan.dimensions === "candidate";
  return bones.flatMap((bone) => {
    const b = plan[bone],
      q = useCandidate ? candidate[bone] : manual[bone];
    if (!q) return [];
    const band = {
      bone,
      med: b.m,
      lat: b.l,
      through: q.origin,
      normal: q.normal,
      color: b.layers.Cut.color,
      opacity: plan.hatchOpacity,
      lineWidth: plan.lineWidth ?? 2,
      span: Math.hypot(b.m.x - b.l.x, b.m.y - b.l.y) * 0.7,
      medialMm: q.m,
      lateralMm: q.l,
    };
    return includeEmpty || hasResectionBand(band) ? [band] : [];
  });
}
// `viewport` lets the hit-test pass clamp exactly as the draw pass does;
// without a context there is no canvas to measure.
export function boneOverlay(ctx, plan, scale, project, tab, source, viewport) {
  const handles = [];
  const lineWidth = Number.isFinite(plan?.lineWidth)
    ? Math.max(0.5, Math.min(6, plan.lineWidth))
    : 2;
  if (!plan?.confirmed) return handles;
  const { manual, candidate, angles } = calculate(plan, scale);
  const showCandidate = angles && plan.showCandidate !== false;
  const useCandidate = showCandidate && plan.dimensions === "candidate";
  const screen = (p) => project(p.x, p.y);
  ctx?.save();
  if (ctx) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 2;
    ctx.font = "600 11px system-ui";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
  }
  function line(a, b, color, dash = []) {
    if (!ctx) return;
    const u = screen(a),
      v = screen(b);
    const stroke = () => {
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(v.x, v.y);
      ctx.stroke();
    };
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    stroke();
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
  }
  // A gapped cross marks the exact point without covering it; the hit radius
  // in pickBoneHandle stays large, so a smaller mark is still easy to grab.
  function crosshair(pos, color) {
    if (!ctx) return;
    const arms = [
      [-7, 0, -2.5, 0],
      [2.5, 0, 7, 0],
      [0, -7, 0, -2.5],
      [0, 2.5, 0, 7],
    ];
    for (const [w, paint] of [
      [3.5, "#04101fbb"],
      [1.4, color],
    ]) {
      ctx.strokeStyle = paint;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of arms) {
        ctx.moveTo(pos.x + x1, pos.y + y1);
        ctx.lineTo(pos.x + x2, pos.y + y2);
      }
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
  }
  function segment(name, key, a, b, normal) {
    if (!ctx) handles.push({ ...screen(a), end: screen(b), name, key, normal });
  }
  const boxes = [];
  const view = viewport || {
    w: ctx?.canvas.clientWidth || ctx?.canvas.width || 0,
    h: ctx?.canvas.clientHeight || ctx?.canvas.height || 0,
  };
  // Under about 480px the readings cover more bone than they explain.
  const narrow = view.w > 0 && view.w < 480;
  function clampLabel(p, text) {
    if (!view.w || !view.h) return p;
    const w = text.length * 6.6 + 10;
    return {
      x: Math.max(6, Math.min(p.x, view.w - w)),
      y: Math.max(14, Math.min(p.y, view.h - 34)),
    };
  }
  function label(p, text, color, anchored = false) {
    if (!ctx) return;
    const rows = anchored ? [].concat(text) : [text];
    const w = Math.max(...rows.map((t) => ctx.measureText(t).width)) + 6;
    if (anchored) {
      ctx.save();
      ctx.shadowColor = "#020617";
      ctx.shadowBlur = 3;
      ctx.fillStyle = color;
      rows.forEach((t, i) => {
        const y = p.y + i * 16;
        ctx.fillText(t, p.x, y);
        boxes.push({ x: p.x, y, w: ctx.measureText(t).width + 6 });
      });
      ctx.restore();
      return;
    }
    const width = ctx.canvas.clientWidth || ctx.canvas.width || Infinity;
    const height = ctx.canvas.clientHeight || ctx.canvas.height;
    p = {
      x: Math.max(4, Math.min(p.x, width - w)),
      y: Math.max(10, Math.min(p.y, height - 10)),
    };
    for (const dy of [0, -20, 20, -40, 40, -60, 60]) {
      const y = p.y + dy;
      if (
        y >= 10 &&
        y <= height - 10 &&
        !boxes.some(
          (b) => Math.abs(b.y - y) < 19 && b.x < p.x + w && p.x < b.x + b.w,
        )
      ) {
        p.y = y;
        break;
      }
    }
    boxes.push({ ...p, w });
    ctx.save();
    ctx.shadowColor = "#020617";
    ctx.shadowBlur = 3;
    ctx.fillStyle = color;
    ctx.fillText(text, p.x, p.y);
    ctx.restore();
  }
  for (const name of bones) {
    const f = name === "femur",
      b = plan[name],
      r = manual[name],
      layers = b.layers;
    if (
      ![b.a, b.b, b.m, b.l, b.entry, b.tip].every(
        (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y),
      )
    )
      continue;
    const c = mid(b.m, b.l),
      span = Math.hypot(b.m.x - b.l.x, b.m.y - b.l.y) * 0.7;
    function handle(layer, key, p, title, normal) {
      const pos = screen(p);
      if (!layer.locked) {
        handles.push({ ...pos, name, key, normal });
        if (ctx && ["axis", "center", "guide-center"].includes(key))
          drawLineCenterHandle(ctx, project, p, layer.color);
        else crosshair(pos, layer.color);
      }
      if (key === "m" || key === "l") {
        label(
          { x: pos.x + (pos.x < screen(c).x ? -23 : 12), y: pos.y },
          title,
          layer.color,
        );
      }
    }
    const anatomy = tab === "Anatomy";
    const dimension = useCandidate ? candidate[name] : r;
    const cutVisible = useCandidate ? showCandidate : layers.Cut.visible;
    const dimensionColor = layers.Cut.color;
    // All stages displaying a cut should show its handles and projected band.
    // An uncalibrated plane has image-pixel geometry, but cannot yield mm.
    const showRegion =
      ctx && tab !== "Setup" && !plan.needsReview && dimension != null;
    const calibrated = dimension?.m != null && dimension?.l != null;
    if (showRegion && plan.showResectionBand !== false)
      drawResectionBand(
        ctx,
        project,
        b.m,
        b.l,
        dimension.origin,
        dimension.normal,
        dimensionColor,
        plan.hatchOpacity,
      );
    const reference = jointReference(b.a, b.b, b.m, b.l);
    if (layers.Axis.visible) {
      const hasCortex = [2, 3].includes(b.axisCortex?.length);
      const extension = hasCortex ? add(b.b, b.a, -1) : null;
      const start =
        extension && f
          ? add(reference?.shaftStart || b.a, extension, -0.08)
          : reference?.shaftStart || b.a;
      const end =
        extension && !f
          ? add(reference?.shaftEnd || b.b, extension, 0.08)
          : reference?.shaftEnd || b.b;
      line(start, end, layers.Axis.color);
      if (ctx && !plan.hideSummary && anatomy && !hasCortex)
        label(screen(mid(b.a, b.b)), "Anatomical Axis", layers.Axis.color);
      if (hasCortex) {
        b.axisCortex.forEach((pair, index) => {
          const center = mid(pair.medial, pair.lateral);
          if (ctx)
            drawCortexDiameter(
              ctx,
              project,
              pair.medial,
              pair.lateral,
              layers.Axis.color,
              lineWidth,
            );
          if (!anatomy || layers.Axis.locked) return;
          for (const [part, point] of [
            ["medial", pair.medial],
            ["lateral", pair.lateral],
            ["center", center],
          ])
            handles.push({
              ...screen(point),
              name,
              key: `cortex-${index}-${part}`,
            });
        });
      }
      if (anatomy) {
        if (!layers.Axis.locked) segment(name, "axis", b.a, b.b);
        if (!hasCortex) {
          handle(layers.Axis, "a", b.a, "P");
          handle(layers.Axis, "b", b.b, "D");
          handle(layers.Axis, "axis", mid(b.a, b.b), "C");
        }
      }
    }
    if (layers.Joint.visible) {
      line(b.m, b.l, layers.Joint.color);
      if (ctx && !plan.hideSummary && anatomy) {
        const p = screen(c);
        label(
          { x: p.x + 12, y: p.y - 20 },
          f ? "F · Actual Joint Line" : "T · Actual Joint Line",
          layers.Joint.color,
        );
      }
      if (anatomy) {
        if (!layers.Joint.locked) segment(name, "center", b.m, b.l);
        handle(layers.Joint, "m", b.m, "M");
        handle(layers.Joint, "l", b.l, "LAT");
        handle(layers.Joint, "center", c, "↕");
      }
    }
    if (!r) {
      if (
        tab === "Cutting" &&
        !b.follow &&
        layers.Guide.visible &&
        !b.frozen &&
        !layers.Cut.locked
      )
        handle(layers.Guide, "tip", b.tip, "Sumbu");
      continue;
    }
    if (
      plan.long &&
      source?.hip &&
      source.knee &&
      source.ankle &&
      layers.Axis.visible
    ) {
      line(
        source.knee,
        f ? source.hip : source.ankle,
        anatomyColors[name].mechanical,
        [],
      );
    }
    if (layers.Reference.visible && reference) {
      line(
        reference.referenceStart,
        reference.referenceEnd,
        layers.Reference.color,
        [5, 5],
      );
      line(reference.marker[0], reference.marker[1], layers.Reference.color);
      line(reference.marker[1], reference.marker[2], layers.Reference.color);
      if (ctx && !plan.hideSummary && anatomy)
        drawRightAngleLabel(ctx, project, reference, layers.Reference.color);
    }
    // The measured tilt, written where the joint line parts from the 90 deg
    // datum. r.t runs medial to lateral, so this lands on the lateral side.
    if (layers.Joint.visible && !plan.hideSummary && tab !== "Setup") {
      const text =
        (f ? "aLDFA " : "aMPTA ") +
        fmt(r.actual) +
        "° · JLI " +
        deviationText(90 - r.actual, f);
      const q = useCandidate ? candidate[name] : r;
      const rows = [(plan.needsReview ? "Contoh · " : "") + text];
      if (!anatomy && q && !narrow)
        rows.push(
          (angles ? (useCandidate ? "K · " : "Mnl · ") : "") +
            "→ " +
            fmt(q.target) +
            "°" +
            (q.m == null
              ? " · belum dikalibrasi"
              : " · M " + fmt(q.m) + " / L " + fmt(q.l) + " mm"),
        );
      const seat = screen(
        add(reference?.referenceEnd || b.l, b.tag || { x: 0, y: 0 }),
      );
      const at = clampLabel({ x: seat.x + 8, y: seat.y }, text);
      // The text is the grab target. Estimate width when running hit testing
      // without a canvas context.
      // Locking the joint layer freezes its reading too, like every other
      // handle here.
      if (!layers.Joint.locked)
        handles.push({
          ...at,
          end: { x: at.x + text.length * 6.6, y: at.y },
          name,
          key: "tag",
        });
      label(at, rows, layers.Joint.color, true);
      if (ctx && f && !plan.long && !plan.needsReview && !narrow) {
        const estimate = estimateVCA(r.actual);
        if (estimate) {
          ctx.save();
          ctx.font = "700 13px system-ui";
          label(
            { x: at.x, y: at.y + rows.length * 16 + 3 },
            "VCA ≈ " + fmt(estimate.deg) + "° · asumsi",
            "#facc15",
            true,
          );
          ctx.restore();
        }
      }
    }
    if (tab === "Setup" || plan.needsReview) continue;
    if (layers.Guide.visible) {
      const tip = b.follow
        ? add(
            b.entry,
            r.g,
            (f ? -1 : 1) * Math.hypot(b.a.x - b.b.x, b.a.y - b.b.y),
          )
        : b.tip;
      line(b.entry, tip, layers.Guide.color, [9, 3]);
      if (tab === "Cutting" && !b.frozen && !layers.Cut.locked) {
        if (!layers.Guide.locked) segment(name, "entry", b.entry, tip);
        handle(layers.Guide, "entry", b.entry, "");
        handle(layers.Guide, "guide-center", mid(b.entry, tip), "C");
        if (!b.follow) handle(layers.Guide, "tip", tip, "Sumbu");
      }
    }
    function plane(q, color, slot) {
      if (!q) return;
      const center = add(c, q.normal, dot(sub(q.origin, c), q.normal));
      const start = add(center, q.cut, -span);
      const end = add(center, q.cut, span);
      line(start, end, color, slot ? [6, 4] : []);
      if (slot && slot !== "candidate") label(screen(end), slot, color);
      else if (!slot && tab !== "Setup" && !b.frozen && !layers.Cut.locked) {
        segment(name, "plane", start, end, q.normal);
        for (const point of [center, end]) {
          handles.push({
            ...screen(point),
            name,
            key: "plane",
            normal: q.normal,
          });
          if (ctx) {
            const pos = screen(point);
            boxes.push({ x: pos.x - 11, y: pos.y, w: 22 });
            drawCutHandle(ctx, project, point, q.normal, "depth", color);
          }
        }
        if (!layers.Guide.locked) {
          handles.push({
            ...screen(start),
            name,
            key: "plane-angle",
            normal: q.normal,
            pivot: center,
            imagePoint: start,
            left: plan.left,
            discrepancy: q.discrepancy,
          });
          if (ctx) {
            const pos = screen(start);
            boxes.push({ x: pos.x - 11, y: pos.y, w: 22 });
            drawCutHandle(ctx, project, start, q.normal, "angle", color);
          }
        }
      }
    }
    if (layers.Cut.visible) {
      plane(r, layers.Cut.color);
      if (plan.compare)
        for (const slot of Object.keys(plan.scenarios))
          plane(comparison(plan, slot, scale)[name], slotColors[slot], slot);
    }
    if (showCandidate && layers.Cut.visible)
      plane(candidate[name], "#a78bfa", "candidate");
    if (
      showRegion &&
      cutVisible &&
      layers.Distances.visible &&
      !plan.hideSummary
    ) {
      const medial = calibrated
        ? dimension.m
        : dot(sub(dimension.origin, b.m), dimension.normal);
      const lateral = calibrated
        ? dimension.l
        : dot(sub(dimension.origin, b.l), dimension.normal);
      drawResectionThickness(
        ctx,
        project,
        b.m,
        b.l,
        dimension.origin,
        dimension.normal,
        medial,
        lateral,
        layers.Cut.color,
        lineWidth,
        (entry) => {
          // The existing bone labels own collision avoidance; convert the
          // dimension's alignment to a left-aligned label within that layout.
          const width = ctx.measureText(entry.text).width;
          const offset =
            entry.align === "right"
              ? width
              : entry.align === "center"
                ? width / 2
                : 0;
          ctx.textAlign = "left";
          label({ x: entry.x - offset, y: entry.y }, entry.text, entry.color);
        },
        calibrated ? "mm" : "px",
      );
    }
  }
  ctx?.restore();
  return handles;
}

// Compare in viewport pixels so the finger target stays stable at every zoom.
export function pickBoneHandle(handles, point, touch) {
  let best = null,
    score = Infinity;
  for (const h of handles) {
    const v = h.end && sub(h.end, h);
    const t = v
      ? Math.max(0, Math.min(1, dot(sub(point, h), v) / (dot(v, v) || 1)))
      : 0;
    const q = v ? add(h, v, t) : h;
    const distance = Math.hypot(q.x - point.x, q.y - point.y);
    if (distance > (touch ? 24 : 14)) continue;
    const rank =
      distance +
      (v ? (touch ? 12 : 8) : 0) -
      (!v && h.key.startsWith("plane") ? 0.1 : 0);
    if (rank < score) {
      score = rank;
      best = h;
    }
  }
  return best;
}

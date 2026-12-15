"use client";

import { useRef } from "react";
import styles from "./PlanningWorkspace.module.css";

export const cupOrientationRings = [
  { key: "inclination", label: "Inklinasi", min: 0, max: 90, offset: -105, inset: 0 },
  { key: "anteversion", label: "Anteversi", min: -45, max: 60, offset: 120, inset: 20 },
];
export const femoralOrientationRings = [
  { key: "angle", label: "Rotasi koronal", min: -30, max: 30, offset: -60, inset: 0 },
  { key: "version", label: "Versi", min: -60, max: 60, offset: 135, inset: 20 },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const angleAt = (event, center) =>
  Math.atan2(event.clientY - center.y, event.clientX - center.x) * 180 / Math.PI;

export default function PlanningImplantCanvasRings({ label, rings, center, radius, values, busy, onPreview, onCommit }) {
  const root = useRef(null);
  const drag = useRef(null);

  function start(event, axis) {
    if (busy || drag.current || event.button !== 0) return;
    const bounds = root.current.getBoundingClientRect();
    const origin = { x: bounds.left, y: bounds.top };
    drag.current = {
      axis, pointerId: event.pointerId, origin,
      last: angleAt(event, origin), value: values[axis.key],
      initial: values[axis.key], rendered: values[axis.key],
    };
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  }

  function move(event) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const next = angleAt(event, current.origin);
    const delta = ((next - current.last + 540) % 360) - 180;
    current.last = next;
    current.value = clamp(current.value + delta, current.axis.min, current.axis.max);
    const rounded = Math.round(current.value);
    if (rounded !== current.rendered) {
      current.rendered = rounded;
      onPreview({ [current.axis.key]: rounded });
    }
    event.stopPropagation();
  }

  function end(event, cancel = false) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    event.stopPropagation();
    if (cancel || current.rendered === current.initial) onPreview(null);
    else void onCommit({ [current.axis.key]: current.rendered });
  }

  function handleKey(event, axis) {
    if (busy || drag.current) return;
    const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
    let next;
    if (event.key === "Home") next = axis.min;
    else if (event.key === "End") next = axis.max;
    else if (Object.hasOwn(steps, event.key))
      next = clamp(values[axis.key] + steps[event.key] * (event.shiftKey ? 5 : 1), axis.min, axis.max);
    else return;
    event.preventDefault();
    event.stopPropagation();
    if (next !== values[axis.key]) void onCommit({ [axis.key]: next });
  }

  return (
    <div ref={root} className={styles.cupCanvasRings} style={{ left: center.x, top: center.y }}
      role="group" aria-label={`Orientasi ${label} di kanvas`}>
      {rings.map((axis, index) => {
        const size = radius - axis.inset;
        const angle = (values[axis.key] + axis.offset) * Math.PI / 180;
        return (
          <div key={axis.key} data-inner={index > 0} className={styles.cupCanvasRing}
            style={{ width: size * 2, height: size * 2, left: -size, top: -size }}>
            <div role="slider" tabIndex={0} className={styles.cupCanvasKnob}
              style={{ left: size * (1 + Math.cos(angle)), top: size * (1 + Math.sin(angle)) }}
              aria-label={`${axis.label} ${label} di kanvas`} aria-valuemin={axis.min} aria-valuemax={axis.max}
              aria-valuenow={values[axis.key]} aria-valuetext={`${values[axis.key]} derajat`} aria-disabled={busy}
              onPointerDown={(event) => start(event, axis)}
              onPointerMove={move} onPointerUp={(event) => end(event)}
              onPointerCancel={(event) => end(event, true)} onLostPointerCapture={(event) => end(event, true)}
              onKeyDown={(event) => handleKey(event, axis)}>
              <span>{axis.label} {values[axis.key]}°</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

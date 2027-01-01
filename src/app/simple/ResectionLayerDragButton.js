"use client";

import { useRef } from "react";

/** One control supports click selection and a continuous mouse or touch drag from the layer list. */
export default function ResectionLayerDragButton({ layer, selected, onSelect, onDrag, onIsolate, className, children }) {
  const activeDrag = useRef(null);
  const suppressClick = useRef(false);

  function start(event) {
    if (event.button !== 0) return;
    suppressClick.current = false;
    activeDrag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      started: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function move(event) {
    const drag = activeDrag.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      drag.started = Boolean(onDrag?.(layer.id, "start", event));
      if (!drag.started) {
        activeDrag.current = null;
        return;
      }
      suppressClick.current = true;
    } else {
      onDrag?.(layer.id, "move", event);
    }
    event.preventDefault();
  }

  function finish(event, cancelled = false) {
    const drag = activeDrag.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    activeDrag.current = null;
    if (drag.started) onDrag?.(layer.id, cancelled ? "cancel" : "end", event);
  }

  return (
    <button
      type="button"
      className={className}
      title={"Geser " + layer.name + " ke kanvas" + (layer.groupId ? " · Klik dua kali untuk edit individual" : "")}
      aria-label={"Pilih atau geser " + layer.name}
      aria-pressed={selected}
      onDoubleClick={event => { if (layer.groupId) {event.stopPropagation();onIsolate?.(layer.id);} }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={event => finish(event)}
      onPointerCancel={event => finish(event, true)}
      onLostPointerCapture={event => finish(event, true)}
      onClick={event => {
        if (event.detail !== 0 && suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onSelect?.(layer.id);
      }}
    >
      {children}
    </button>
  );
}

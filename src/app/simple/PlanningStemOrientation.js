"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./PlanningWorkspace.module.css";

const axes = [
  ["angle", "Rotasi koronal stem", -30, 30],
  ["version", "Versi stem", -60, 60],
];

export default function PlanningStemOrientation({ group, calibrated, onApply, onPreview }) {
  const [changes, setChanges] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(null);
  const pending = Boolean(changes && axes.some(([key]) =>
    changes[key] != null && changes[key] !== group.settings[key]));

  useEffect(() => {
    if (!pending || busy || error || !calibrated) return;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        if (await onApply(group.id, { ...group.settings, ...changes })) {
          setChanges((current) => current === changes ? null : current);
        } else {
          setError("Orientasi Stem belum diperbarui.");
        }
      } finally {
        setBusy(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [pending, busy, error, calibrated, changes, group.id, group.settings, onApply]);

  useEffect(() => () => onPreview(group.id, null), [group.id, onPreview]);

  useEffect(() => {
    if (!busy && !pending && (!group.seated || group.previewReady)) {
      latest.current = null;
      onPreview(group.id, null);
    }
  }, [busy, pending, group.id, group.seated, group.previewReady, onPreview]);

  return (
    <section className={styles.activeCupControls} aria-label="Orientasi Stem 3D">
      <strong>Orientasi Stem 3D</strong>
      <div className={styles.activeCupFields}>
        {axes.map(([key, label, min, max]) => {
          const value = changes?.[key] ?? group.settings[key];
          return (
            <label className={styles.cupAngleRow} key={key}>
              <span>{label}</span>
              <input
                type="range" min={min} max={max} step="1" value={value} aria-label={label}
                disabled={!calibrated} onChange={(event) => {
                  setError("");
                  const values = { ...latest.current, [key]: Number(event.target.value) };
                  latest.current = values;
                  setChanges(values);
                  onPreview(group.id, values);
                }}
              />
              <output className={styles.cupAppearanceValue}>{value}°</output>
            </label>
          );
        })}
      </div>
      {!calibrated && <small>Kalibrasi X-ray untuk mengubah orientasi.</small>}
      {calibrated && !error && <small role="status">
        {busy || pending || (group.seated && !group.previewReady) ? "Memperbarui orientasi…" : group.seated ? "Terpasang · proyeksi 3D" : "Perubahan diterapkan otomatis."}
      </small>}
      {error && <>
        <small role="alert">{error}</small>
        <button type="button" className={styles.button} onClick={() => setError("")}>Coba lagi</button>
      </>}
    </section>
  );
}

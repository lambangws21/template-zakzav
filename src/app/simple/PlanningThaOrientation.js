"use client";

import { useState } from "react";
import styles from "./PlanningWorkspace.module.css";

const angles = [
  ["lipRotation", "Rotasi lip", 0, 360],
  ["angle", "Rotasi stem", -30, 30],
  ["version", "Versi stem", -60, 60],
];

export default function PlanningThaOrientation({ group, calibrated, onApply }) {
  const [draft, setDraft] = useState(group.settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = angles.some(([key]) => draft[key] !== group.settings[key])
    || draft.liner !== group.settings.liner || draft.neckMm !== group.settings.neckMm;
  const setValue = (key, value) => setDraft((current) => ({ ...current, [key]: Number(value) }));

  async function submit(event) {
    event.preventDefault();
    if (busy || !dirty || !calibrated) return;
    setBusy(true);
    setError("");
    try {
      const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== group.settings[key]));
      if (!await onApply(group.id, changes)) setError("Orientasi belum diterapkan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.activeCupControls} aria-label="Orientasi Liner, Head, dan Stem">
      <strong>Orientasi Liner + Head + Stem</strong>
      {group.previewReady && <small role="status">Terpasang · proyeksi 3D</small>}
      <form className={styles.activeCupFields} onSubmit={submit}>
        <div className={styles.cupAngleFields}>
          {angles.map(([key, label, min, max]) => (
            <label className={styles.cupAngleRow} key={key}>
              <span>{label}</span>
              <input
                type="range" min={min} max={max} step="1" aria-label={label}
                value={draft[key]} disabled={busy} onChange={(event) => setValue(key, event.target.value)}
              />
              <output className={styles.cupAppearanceValue}>{draft[key]}°</output>
            </label>
          ))}
        </div>
        <div className={styles.cupSizeFields}>
          <label>
            Liner (°)
            <select aria-label="Sudut liner" value={draft.liner} disabled={busy} onChange={(event) => setValue("liner", event.target.value)}>
              {[0, 10, 15, 20].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Panjang leher (mm)
            <select aria-label="Panjang leher relatif" value={draft.neckMm} disabled={busy} onChange={(event) => setValue("neckMm", event.target.value)}>
              {[-3, 0, 4, 8, 12].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        {error && <small role="alert">{error}</small>}
        <button type="submit" className={`${styles.button} ${styles.primaryAction}`} disabled={busy || !dirty || !calibrated}>
          {busy ? "Memperbarui…" : "Terapkan orientasi"}
        </button>
      </form>
    </section>
  );
}

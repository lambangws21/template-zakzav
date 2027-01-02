"use client";

import { useEffect, useState } from "react";
import {
  getNormmedPlacement, normmedReferencePoses, normmedResectionReference, normmedTrayThicknessMm,
  normalizeTkaModelConfig, tkaComponentOrientationAxes, tkaModelOrientationAxes, tkaModelSpacingAxes,
} from "@/lib/tkaModelAssembly";
import styles from "./PlanningWorkspace.module.css";

const groups = [
  { label: "Orientasi", axes: tkaModelOrientationAxes, unit: "°" },
  { label: "Posisi komponen", axes: tkaModelSpacingAxes, unit: " mm" },
];

function TkaSliders({ axes, unit, values, disabled, onChange }) {
  return (
    <div className={styles.activeCupFields}>
      {axes.map((axis) => (
        <label key={axis.key} className={styles.cupAngleRow} style={{ gridTemplateColumns: "minmax(78px, 1.1fr) minmax(0, 1fr) auto" }}>
          <span>{axis.label}</span>
          <input type="range" aria-label={axis.label} min={axis.min} max={axis.max}
            value={values[axis.key]} disabled={disabled}
            onChange={(event) => onChange(axis.key, Number(event.target.value))} />
          <output>{values[axis.key]}{unit}</output>
        </label>
      ))}
    </div>
  );
}

function TkaMotionControls({ id, motion, update, disabled }) {
  const [playing, setPlaying] = useState(false);
  const degrees = motion?.degrees ?? 0;

  useEffect(() => () => update(id, null), [id, update]);
  useEffect(() => {
    if (!playing || disabled) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(120, degrees + 5);
      update(id, next);
      if (next === 120) setPlaying(false);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [degrees, disabled, id, playing, update]);

  return (
    <div className={styles.activeCupFields} role="group" aria-label="Simulasi gerak lutut">
      <strong>Simulasi gerak lutut</strong>
      <label className={styles.cupAngleRow}>
        <span>Fleksi</span>
        <input type="range" aria-label="Fleksi lutut" min={0} max={120} value={degrees} disabled={disabled}
          onChange={(event) => { setPlaying(false); update(id, Number(event.target.value)); }} />
        <output>{degrees}°</output>
      </label>
      <div className={styles.activeCupActions}>
        <button type="button" className={styles.button} disabled={disabled}
          onClick={() => {
            if (!playing && (!motion || degrees === 120)) update(id, 0);
            setPlaying(!playing);
          }}>{playing ? "Jeda" : "Putar fleksi"}</button>
        <button type="button" className={styles.button} disabled={!motion}
          onClick={() => { setPlaying(false); update(id, null); }}>Tutup simulasi</button>
      </div>
      {motion && <small>Preview lateral dengan poros fleksi estimasi model.</small>}
    </div>
  );
}

export default function PlanningTkaModelControls({ layer, actions, calibrated }) {
  const draft = actions.tkaOrientationDraft?.id === layer.id ? actions.tkaOrientationDraft.values : null;
  const saved = normalizeTkaModelConfig(layer.tkaModelConfig);
  const values = { ...saved, ...draft };
  const changed = draft && Object.keys(draft).some((key) => saved[key] !== draft[key]);
  const busy = actions.tkaModelBusy;
  const reference = getNormmedPlacement(values);

  return (
    <section className={styles.activeCupControls} aria-label="Orientasi dan posisi TKA 3D">
      <div className={styles.activeCupFields}>
        <strong>Normmed · Anterior Reference</strong>
        <label className={styles.cupAngleRow}>
          <span>Posisi referensi</span>
          <select aria-label="Posisi referensi Normmed" value={values.referencePose} disabled={!calibrated || busy}
            onChange={(event) => actions.updateTkaPreview(layer.id, {
              referencePose: event.target.value, insertLiftMm: 0, femurOffsetMm: 0,
            })}>
            <option value="manual">Manual</option>
            {normmedReferencePoses.map((pose) =>
              <option key={pose.id} value={pose.id}>{pose.label} · {pose.gapMm} mm</option>)}
          </select>
        </label>
        <small>Tray {normmedTrayThicknessMm} mm + Insert {values.insert} mm = {reference.stackMm} mm</small>
        {reference.gapMm != null && <small>
          Gap referensi {reference.gapMm} mm
          {reference.adjustedGapMm !== reference.gapMm ? ` · Setelah penyesuaian ${reference.adjustedGapMm} mm` : ""}
        </small>}
        <details>
          <summary>Acuan potongan</summary>
          {normmedResectionReference.map(([label, mm]) => <div key={label}>{label} · {mm} mm</div>)}
        </details>
      </div>
      {groups.map(({ label, axes, unit }) => (
        <div key={label} className={styles.activeCupFields} role="group" aria-label={label}>
          <strong>{label}</strong>
          <TkaSliders axes={axes} unit={unit} values={values}
            disabled={!calibrated || busy || (unit === "°" && layer.rotationLocked)}
            onChange={(key, value) => actions.updateTkaPreview(layer.id, { [key]: value })} />
        </div>
      ))}
      {tkaComponentOrientationAxes.map(({ label, axes }) => (
        <details key={label}>
          <summary>Orientasi {label}</summary>
          <TkaSliders axes={axes} unit="°" values={values}
            disabled={!calibrated || busy || layer.rotationLocked}
            onChange={(key, value) => actions.updateTkaPreview(layer.id, { [key]: value })} />
        </details>
      ))}
      <TkaMotionControls id={layer.id} motion={actions.tkaMotion?.id === layer.id ? actions.tkaMotion : null}
        update={actions.updateTkaMotion} disabled={!calibrated || busy} />
      <small>Offset negatif mendekatkan Femur ke Insert. Jarak Insert–Tibia 0 mm memakai posisi dudukan model.</small>
      <div className={styles.activeCupActions}>
        <button type="button" className={styles.button} disabled={!draft || busy}
          onClick={() => actions.updateTkaPreview(layer.id, null)}>Batal</button>
        <button type="button" className={styles.button} disabled={!changed || !calibrated || busy}
          onClick={() => void actions.commitTkaPreview(layer, {})}>
          {busy ? "Merender…" : "Terapkan perubahan"}
        </button>
      </div>
    </section>
  );
}

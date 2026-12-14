"use client";

import stemTemplates from "../../../public/models/zakzav-femoral/stem-profiles.json";
import styles from "./PlanningWorkspace.module.css";

const axes = [
  ["angle", "Rotasi koronal stem", -30, 30],
  ["version", "Versi stem", -60, 60],
];

const stemSizes = Array.from({ length: 11 }, (_, index) => index);
const headSizes = [28, 32, 36];

export default function PlanningStemOrientation({ group, calibrated, mmPerPixel, onChange, onRetry }) {
  const draft = group.draft;
  const stemSize = draft?.values.stemSize ?? group.settings.stemSize;
  const template = stemTemplates.profiles.find((profile) => profile.size === stemSize);
  const headSize = draft?.values.headSize ?? group.settings.headSize;
  return (
    <section className={styles.activeCupControls} aria-label="Orientasi Stem 3D">
      <strong>Stem + Head 3D</strong>
      <div className={styles.activeCupFields}>
        <div className={styles.cupSizeFields}>
          <label>
            Ukuran Stem
            <select aria-label="Ukuran Stem" disabled={!calibrated} value={stemSize}
              onChange={(event) => onChange(group.id, { stemSize: Number(event.target.value) })}>
              {stemSizes.map((size) => <option key={size} value={size}>NMHSS {size}</option>)}
            </select>
          </label>
          <label>
            Diameter Head
            <select aria-label="Diameter Head" disabled={!calibrated} value={headSize}
              onChange={(event) => onChange(group.id, { headSize: Number(event.target.value) })}>
              {headSizes.map((size) => <option key={size} value={size}>Ø{size} mm</option>)}
            </select>
          </label>
        </div>
        {template && <small>
          Panjang badan Stem pada template {template.bodyLengthMm.toLocaleString("id-ID")} mm
          {calibrated && mmPerPixel > 0 ? ` · Skala X-ray ${mmPerPixel.toFixed(3)} mm/px` : ""}
        </small>}
        {group.nominalHeadSize && headSize !== group.nominalHeadSize &&
          <small>Diameter Head nominal untuk liner ini Ø{group.nominalHeadSize} mm. Ukuran terpilih untuk simulasi visual.</small>}
        {axes.map(([key, label, min, max]) => {
          const value = draft?.values[key] ?? group.settings[key];
          return (
            <label className={styles.cupAngleRow} key={key}>
              <span>{label}</span>
              <input
                type="range" min={min} max={max} step="1" value={value} aria-label={label}
                disabled={!calibrated}
                onChange={(event) => onChange(group.id, { [key]: Number(event.target.value) })}
              />
              <output className={styles.cupAppearanceValue}>{value}°</output>
            </label>
          );
        })}
      </div>
      {!calibrated && <small>Kalibrasi X-ray untuk mengubah ukuran atau orientasi.</small>}
      {calibrated && !draft?.error && <small role="status">
        {draft || (group.seated && !group.previewReady && !group.previewFailed)
          ? "Memperbarui proyeksi…"
          : group.previewFailed
            ? "Orientasi diterapkan. Kanvas menampilkan layer implant terpisah."
            : group.seated ? "Terpasang · proyeksi 3D" : "Perubahan diterapkan otomatis."}
      </small>}
      {draft?.error && <>
        <small role="alert">Proyeksi Stem dan Head belum diperbarui.</small>
        <button type="button" className={styles.button} onClick={() => onRetry(group.id, draft.values)}>Coba lagi</button>
      </>}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Copy, FlipHorizontal2, Settings2 } from "lucide-react";
import { cupApReference } from "@/lib/leftCupPreset";
import CupScrewFields from "@/components/zakzav-cup/CupScrewFields";
import styles from "./PlanningWorkspace.module.css";

const angles = [
  ["inclination", "Inklinasi", 0, 90],
  ["anteversion", "Anteversi", -45, 60],
  ["lipRotation", "Rotasi lip", 0, 360],
];
const diameters = [46, 48, 50, 52, 54, 56, 58, 60, 62];
const liners = [0, 10, 15, 20];

export default function PlanningCupControls({ layer, busy, calibrated, mmPerPixel, onApply, onAppearanceChange, onFlip, onDuplicate, onOpenSettings }) {
  const [changes, setChanges] = useState(null);
  const [error, setError] = useState("");
  const draft = { ...layer.cupConfig, ...changes };
  const valid = angles.every(([key, , min, max]) => (
    String(draft[key]).trim() !== "" && Number.isFinite(Number(draft[key])) &&
    Number(draft[key]) >= min && Number(draft[key]) <= max
  ));
  const pending = Boolean(changes && Object.entries(changes).some(([key, value]) =>
    key === "screwLengthsMm"
      ? value.some((length, index) => length !== (layer.cupConfig.screwLengthsMm?.[index] ?? 0))
      : key === "screwPosition"
        ? value !== (layer.cupConfig.screwPosition ?? "original")
        : Number(value) !== layer.cupConfig[key]));

  const rendering = busy || (pending && valid && calibrated && !error);

  function patchValues(patch) {
    setError("");
    setChanges((current) => ({ ...current, ...patch }));
  }

  function setValue(key, value) {
    patchValues({ [key]: value });
  }

  useEffect(() => {
    if (!pending || !valid || !calibrated || busy || error) return;
    const timer = window.setTimeout(async () => {
      const config = { ...layer.cupConfig, ...changes };
      for (const [key] of angles) config[key] = Number(config[key]);
      const applied = await onApply(config, layer.id);
      if (applied) {
        setChanges((current) => current === changes ? null : current);
      } else {
        setError("Pengaturan Cup gagal diperbarui.");
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [pending, valid, calibrated, busy, error, changes, layer.id, layer.cupConfig, onApply]);

  return (
    <section className={styles.activeCupControls} aria-label="Cup 3D aktif">
      <strong>Cup 3D aktif</strong>
      <div className={styles.activeCupFields}>
        <div className={styles.cupAngleFields}>
          {angles.filter(([key]) => !layer.cupLinerSeparate || key !== "lipRotation").map(([key, label, min, max]) => {
            const angle = Number(draft[key]);
            const sliderValue = String(draft[key]).trim() && angle >= min && angle <= max
              ? Math.round(angle)
              : Math.round(layer.cupConfig[key]);

            return (
              <div key={key} className={styles.cupAngleRow}>
                <span aria-hidden="true">{label}</span>
                <input
                  type="range" min={min} max={max} step="1"
                  aria-label={`Geser ${label.toLowerCase()}`}
                  value={sliderValue} onChange={(event) => setValue(key, Number(event.target.value))}
                />
                <input
                  type="number" min={min} max={max} step="any" required
                  aria-label={`${label} (°)`}
                  value={draft[key]} onChange={(event) => setValue(key, event.target.value)}
                />
              </div>
            );
          })}
        </div>
        <button type="button" className={styles.button} onClick={() => patchValues(cupApReference)}>
          Referensi AP 40° / 15°
        </button>
        <div className={styles.cupSizeFields}>
          <label>
            Diameter (mm)
            <select aria-label="Diameter (mm)" value={draft.size} onChange={(event) => setValue("size", Number(event.target.value))}>
              {diameters.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          {!layer.cupLinerSeparate && <label>
            Liner (°)
            <select aria-label="Liner (°)" value={draft.liner} onChange={(event) => setValue("liner", Number(event.target.value))}>
              {liners.map((liner) => <option key={liner} value={liner}>{liner}</option>)}
            </select>
          </label>}
        </div>
        <CupScrewFields className={styles.cupSizeFields} values={draft.screwLengthsMm} position={draft.screwPosition}
          onPositionChange={(value) => setValue("screwPosition", value)}
          onChange={(values) => setValue("screwLengthsMm", values)} />
        {calibrated && mmPerPixel > 0 && draft.screwLengthsMm?.some(Boolean) &&
          <small>Skala screw mengikuti X-ray · {mmPerPixel.toFixed(3)} mm/px</small>}
        <div className={styles.cupAppearanceFields} role="group" aria-label="Tampilan layer Cup">
          <div className={styles.cupAngleRow}>
            <span aria-hidden="true">Kontras</span>
            <input
              type="range" min="10" max="300" step="1" aria-label="Kontras"
              value={Math.round(layer.contrastValue ?? 100)}
              onChange={(event) => onAppearanceChange({ contrast: Number(event.target.value) })}
            />
            <span className={styles.cupAppearanceValue}>{Math.round(layer.contrastValue ?? 100)}%</span>
          </div>
          <div className={styles.cupAngleRow}>
            <span aria-hidden="true">Opasitas</span>
            <input
              type="range" min="5" max="100" step="1" aria-label="Opasitas layer"
              value={Math.round((layer.opacityValue ?? 1) * 100)}
              onChange={(event) => onAppearanceChange({ opacity: Number(event.target.value) / 100 })}
            />
            <span className={styles.cupAppearanceValue}>{Math.round((layer.opacityValue ?? 1) * 100)}%</span>
          </div>
        </div>
        {draft.size === 62 && <small>Ø62 mm memakai proyeksi model Ø60 mm yang diperbesar.</small>}
        {!calibrated && <small>Kalibrasi X-ray untuk memperbarui proyeksi.</small>}
        {!valid && <small>Masukkan sudut dalam rentang yang ditampilkan.</small>}
        {error && <small role="alert">{error}</small>}
        <div className={styles.activeCupActions} role="group" aria-label="Aksi Cup 3D">
          <button type="button" className={styles.button} aria-label="Flip horizontal" aria-pressed={layer.flipX} onClick={onFlip}>
            <FlipHorizontal2 size={14} aria-hidden="true" /> Flip
          </button>
          <button type="button" className={styles.button} aria-label="Duplikat Cup" disabled={rendering} onClick={onDuplicate}>
            <Copy size={14} aria-hidden="true" /> Duplikat
          </button>
          <button type="button" className={styles.button} aria-label="Pengaturan lengkap" disabled={rendering} onClick={onOpenSettings}>
            <Settings2 size={14} aria-hidden="true" /> Pengaturan
          </button>
        </div>
        {error && <button type="button" className={styles.button} onClick={() => setError("")}>Coba lagi</button>}
        {calibrated && valid && !error && <small role="status">{rendering ? "Memperbarui proyeksi…" : "Perubahan sudut dan ukuran diterapkan otomatis."}</small>}
      </div>
    </section>
  );
}

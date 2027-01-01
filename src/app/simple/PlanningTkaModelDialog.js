"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { normmedReferencePoses, normalizeTkaModelConfig, tkaFemurSizes, tkaTibiaSizes, tkaInsertThicknesses, tkaModelOrientationAxes } from "@/lib/tkaModelAssembly";
import "@/components/zakzav-cup/cup-planner.css";

export default function PlanningTkaModelDialog({ layer, side, onApply, onClose }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [config, setConfig] = useState(() => normalizeTkaModelConfig(layer?.tkaModelConfig || { side, referencePose: "extension" }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function apply(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (await onApply(config, layer?.id ?? null)) onClose();
      else setError("Model TKA 3D gagal diterapkan. Coba lagi.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="zc-root zc-settings-host">
      <dialog ref={dialog} data-centered="true" className="zc-settings-dialog" aria-label="Pengaturan TKA 3D"
        onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
        <form onSubmit={apply}>
          <header className="zc-settings-header">
            <h2>{layer ? "Atur TKA 3D" : "Tambah TKA 3D"}</h2>
            <button type="button" aria-label="Tutup pengaturan" disabled={busy} onClick={onClose}><X size={16} /></button>
          </header>
          <div className="zc-settings-body zc-screw-fields" inert={busy || undefined}>
            <label>Sisi
              <select value={config.side} onChange={(event) => setConfig({ ...config, side: event.target.value })}>
                <option value="left">Kiri</option>
                <option value="right">Kanan</option>
              </select>
            </label>
            <label>Femur PS
              <select value={config.femur} onChange={(event) => setConfig({ ...config, femur: Number(event.target.value) })}>
                {tkaFemurSizes.map((value) => <option key={value} value={value}>F{value}</option>)}
              </select>
            </label>
            <label>Baseplate tibia
              <select value={config.tibia} onChange={(event) => setConfig({ ...config, tibia: Number(event.target.value) })}>
                {tkaTibiaSizes.map((value) => <option key={value} value={value}>T{value}</option>)}
              </select>
            </label>
            <label>Ketebalan Insert T{config.tibia}
              <select value={config.insert} onChange={(event) => setConfig({ ...config, insert: Number(event.target.value) })}>
                {tkaInsertThicknesses.map((value) => <option key={value} value={value}>{value} mm</option>)}
              </select>
            </label>
            <label>Proyeksi
              <select value={config.view} onChange={(event) => setConfig({ ...config, view: event.target.value })}>
                <option value="ap">AP</option>
                <option value="lateral">Lateral</option>
              </select>
            </label>
            <label>Posisi referensi Normmed
              <select value={config.referencePose} onChange={(event) => setConfig({
                ...config, referencePose: event.target.value, insertLiftMm: 0, femurOffsetMm: 0,
              })}>
                <option value="manual">Manual</option>
                {normmedReferencePoses.map((pose) =>
                  <option key={pose.id} value={pose.id}>{pose.label} · {pose.gapMm} mm</option>)}
              </select>
            </label>
            {tkaModelOrientationAxes.map((axis) => (
              <label key={axis.key}>
                {axis.label} ({config[axis.key]}°)
                <input type="range" aria-label={axis.label} min={axis.min} max={axis.max}
                  disabled={Boolean(layer?.rotationLocked)} value={config[axis.key]}
                  onChange={(event) => setConfig({ ...config, [axis.key]: Number(event.target.value) })} />
              </label>
            ))}
          </div>
          <footer className="zc-settings-footer">
            {error && <span role="alert">{error}</span>}
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Merender model…" : layer ? "Terapkan perubahan" : "Tambah ke kanvas"}
            </button>
          </footer>
        </form>
      </dialog>
    </div>
  );
}

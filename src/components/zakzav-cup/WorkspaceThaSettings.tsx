"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { headSize as nominalHeadSize, type CupConfig } from "@/lib/cupProjection";
import "./cup-planner.css";

type FemoralConfig = {
  stemSize: number;
  headSize: number;
  neckMm: number;
  angle: number;
  version: number;
  material: string;
  liner: number;
  lipRotation: number;
};

type Props = {
  cupConfig: CupConfig | null;
  cupId: number | null;
  cups: Array<{ id: number; name: string }>;
  onChooseCup: (id: number) => void;
  canAdd: boolean;
  linerSeparated: boolean;
  onAdd: (config: FemoralConfig) => Promise<boolean>;
  onClose: () => void;
};

const componentFields = [
  ["stemSize", "Ukuran stem NMHSS", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
  ["liner", "Sudut liner (°)", [0, 10, 15, 20]],
  ["neckMm", "Panjang leher relatif (mm)", [-3, 0, 4, 8, 12]],
] as const;

export default function WorkspaceThaSettings({ cupConfig, cupId, cups, onChooseCup, canAdd, linerSeparated, onAdd, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [config, setConfig] = useState<FemoralConfig>({
    stemSize: 6, headSize: cupConfig ? nominalHeadSize(cupConfig.size) : 32,
    neckMm: 0, angle: 0, version: 0, material: "ceramic",
    liner: cupConfig?.liner ?? 20, lipRotation: cupConfig?.lipRotation ?? 141,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <div className="zc-root zc-settings-host">
      <dialog
        ref={dialogRef} className="zc-settings-dialog" aria-labelledby={titleId}
        onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      >
        <header className="zc-settings-header">
          <h2 id={titleId}>Liner + Head + Stem 3D</h2>
          <button type="button" aria-label="Tutup pengaturan THA" onClick={onClose} disabled={busy}><X size={18} /></button>
        </header>
        <form onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !canAdd) return;
          setBusy(true);
          setError("");
          try {
            if (await onAdd(config)) onClose();
            else setError("Grup belum ditambahkan. Coba lagi.");
          } finally {
            setBusy(false);
          }
        }}>
          <div className="zc-settings-body zc-femoral-fields" inert={busy || undefined}>
            {cups.length > 1 && (
              <label>
                Cup pada kanvas
                <select value={cupId ?? ""} onChange={(event) => onChooseCup(Number(event.target.value))}>
                  <option value="" disabled>Pilih Cup</option>
                  {cups.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            {componentFields.map(([key, label, choices]) => (
              <label key={key}>
                {label}
                <select value={config[key]} onChange={(event) => setConfig({ ...config, [key]: Number(event.target.value) })}>
                  {choices.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            ))}
            {cupConfig && <p>Diameter Head nominal untuk Liner ini · {config.headSize} mm</p>}
            <label>
              Material head
              <select value={config.material} onChange={(event) => setConfig({ ...config, material: event.target.value })}>
                <option value="ceramic">Keramik</option>
                <option value="metal">Metal</option>
              </select>
            </label>
            {(["angle", "version"] as const).map((key) => (
              <label className="zc-range" key={key}>
                <span>{key === "angle" ? "Rotasi koronal stem" : "Versi stem"} <strong>{config[key]}°</strong></span>
                <input
                  type="range" min={key === "version" ? -60 : -30} max={key === "version" ? 60 : 30} step={1} value={config[key]}
                  onChange={(event) => setConfig({ ...config, [key]: Number(event.target.value) })}
                />
              </label>
            ))}
            <label className="zc-range">
              <span>Rotasi lip <strong>{config.lipRotation}°</strong></span>
              <input
                type="range" min={0} max={360} step={1} value={config.lipRotation}
                onChange={(event) => setConfig({ ...config, lipRotation: Number(event.target.value) })}
              />
            </label>
            {!canAdd && <p>{linerSeparated
              ? "Liner Cup ini sudah dipisahkan. Pilih grupnya di Planning Log untuk menggeser."
              : "Pilih layer Cup 3D kiri pada X-ray terkalibrasi untuk membuat grup."}</p>}
            <p>Liner, Head, dan Stem bergerak bersama. Shell Cup tetap di tempat.</p>
            <a className="zc-simulator-link" href="/tha-planner" target="_blank" rel="noreferrer">Buka simulator gerak THA</a>
          </div>
          <footer className="zc-settings-footer">
            {error && <span role="alert">{error}</span>}
            <button type="submit" className="primary" disabled={!canAdd || busy}>
              {busy ? "Memuat model…" : "Tambah grup ke kanvas"}
            </button>
          </footer>
        </form>
      </dialog>
    </div>
  );
}

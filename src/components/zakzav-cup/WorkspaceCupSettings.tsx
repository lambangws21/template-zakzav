"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cupApReference } from "@/lib/leftCupPreset";
import type { CupConfig } from "@/lib/cupProjection";
import CupScrewFields from "./CupScrewFields";
import { CupInspector } from "./CupPlanner";

type Props = {
  config: CupConfig;
  adding?: boolean;
  busy: boolean;
  shellOnly?: boolean;
  error: string;
  actionLabel: string;
  onChange: (config: CupConfig) => void;
  onApply: () => void;
  onClose: () => void;
};

export default function WorkspaceCupSettings({
  config, adding, busy, shellOnly, error, actionLabel, onChange, onApply, onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <div className="zc-root zc-settings-host">
      <dialog
        ref={dialogRef}
        className="zc-settings-dialog"
        data-centered={adding || undefined}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) onClose();
        }}
      >
        <header className="zc-settings-header">
          <h2 id={titleId}>Pengaturan Cup 3D kiri</h2>
          <button type="button" aria-label="Tutup pengaturan" disabled={busy} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="zc-settings-body" inert={busy || undefined}>
          <CupInspector config={config} onChange={onChange} lockSide shellOnly={shellOnly} />
          <div className="zc-section">
            <button type="button" onClick={() => onChange({ ...config, ...cupApReference })}>
              Referensi AP 40° / 15°
            </button>
            <p>Gunakan pusat rotasi panggul sebagai acuan penempatan manual pada X-ray.</p>
          </div>
          <CupScrewFields className="zc-screw-fields" values={config.screwLengthsMm} position={config.screwPosition}
            onPositionChange={(screwPosition) => onChange({ ...config, screwPosition })}
            onChange={(screwLengthsMm) => onChange({ ...config, screwLengthsMm })} />
          <p className="zc-warning">Sudut dan posisi bone screw digunakan untuk simulasi visual.</p>
        </div>
        <footer className="zc-settings-footer">
          {error && <span role="alert">{error}</span>}
          <button type="button" className="primary" disabled={busy} onClick={onApply}>
            {busy ? "Merender Cup 3D…" : actionLabel}
          </button>
        </footer>
      </dialog>
    </div>
  );
}

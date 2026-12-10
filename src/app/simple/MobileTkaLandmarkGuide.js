"use client";

import { useState } from "react";
import { Check, ChevronDown, Eye, EyeOff, Pencil, Play, Undo2, X } from "lucide-react";
import { GuideContent } from "@/components/LandmarkGuide";
import styles from "./MobileTkaLandmarkGuide.module.css";

const landmarkLabels = {
  hip: "Pusat kepala femur",
  knee: "Pusat lutut",
  ankle: "Pusat pergelangan kaki",
};

export function LandmarkPointReview({ guide }) {
  const count = guide.liveProgress?.current ?? 0;
  if (!guide.active || !guide.onCorrectPoint || !count) return null;

  const error = guide.pointError && <p className={styles.pointError} role="alert">{guide.pointError}</p>;
  if (guide.correctionIndex != null) {
    return (
      <>
        {error}
        {guide.onToggleCorrectionConfidence && (
          <button type="button" className={styles.cancelCorrection}
            aria-pressed={guide.correctionConfidence === "samar"}
            onClick={guide.onToggleCorrectionConfidence}>
            {guide.correctionConfidence === "samar" ? "Tandai jelas" : "Tandai samar"}
          </button>
        )}
        <button type="button" className={styles.cancelCorrection} onClick={guide.onCancelCorrection}>
          Batalkan koreksi
        </button>
      </>
    );
  }

  return (
    <>
      {error}
      <details className={styles.pointReview}>
        <summary><Pencil size={14} aria-hidden="true" /> Tinjau titik <ChevronDown size={14} aria-hidden="true" /></summary>
        <ol aria-label="Titik yang sudah ditempatkan">
          {guide.guideSteps.slice(0, count).map((point, index) => (
            <li key={point.id}>
              {index < guide.reusedCount ? (
                <span><Check size={14} aria-hidden="true" /> {point.shortLabel}<small>Dari HKA</small></span>
              ) : (
                <button type="button" aria-label={`Koreksi titik ${point.shortLabel}${guide.pointConfidence?.[index] === "samar" ? ", samar" : ""}`} onClick={() => guide.onCorrectPoint(index)}>
                  <Check size={14} aria-hidden="true" /> {point.shortLabel}{guide.pointConfidence?.[index] === "samar" && <small>Samar</small>}<Pencil size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}

export default function MobileTkaLandmarkGuide({
  guide,
  side,
  canProceed,
  onStart,
  onClose,
}) {
  const [showIllustration, setShowIllustration] = useState(false);
  const steps = guide.guideSteps || [];
  const isCorrecting = guide.correctionIndex != null;
  const current = Math.min(guide.correctionIndex ?? guide.liveProgress?.current ?? 0, steps.length - 1);
  const step = steps[current];
  const label = landmarkLabels[step?.id] || step?.label;
  const nextPoint = label
    ? [step.shortLabel, label].filter(Boolean).join(" · ")
    : guide.activePoint || guide.instruction;

  const start = () => {
    setShowIllustration(false);
    onStart();
  };

  return (
    <aside
      className={styles.guide}
      data-mobile-tka-landmark-guide
      aria-label={`Petunjuk ${guide.label}`}
    >
      <header className={styles.header}>
        <strong>{guide.label}</strong>
        <button
          type="button"
          aria-pressed={showIllustration}
          aria-label="Gambar landmark"
          title={
            showIllustration
              ? "Sembunyikan gambar landmark"
              : "Lihat gambar landmark"
          }
          onClick={() => setShowIllustration((visible) => !visible)}
        >
          {showIllustration ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <button
          type="button"
          aria-label="Tutup petunjuk"
          data-planning-close=""
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>

      <div className={styles.instruction} role="status" aria-atomic="true">
        {step && (
          <span>
            {isCorrecting ? "Koreksi landmark" : `${current + 1} dari ${steps.length} titik`}
          </span>
        )}
        <p>
          {isCorrecting ? "Ketuk posisi baru " : guide.active ? "Ketuk " : ""}
          {nextPoint}
        </p>
      </div>

      {showIllustration && (
        <div className={styles.illustration}>
          <GuideContent
            viewId={guide.guideView}
            highlightId={step?.id || guide.highlightId}
            side={step?.side || guide.guideSide || side}
          />
        </div>
      )}

      {!guide.active && (
        <button type="button" className={styles.start} onClick={start}>
          <Play size={16} aria-hidden="true" />
          {canProceed ? "Mulai wizard landmark" : "Pilih sisi & kalibrasi"}
        </button>
      )}
      <LandmarkPointReview guide={guide} />
      {guide.active && guide.backPoint && !isCorrecting && (
        <button
          type="button"
          className={styles.back}
          disabled={!guide.pointCount}
          onClick={guide.backPoint}
        >
          <Undo2 size={16} aria-hidden="true" />
          Ulangi titik terakhir
        </button>
      )}
    </aside>
  );
}

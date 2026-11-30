"use client";

import { useState } from "react";
import { Eye, EyeOff, Play, Undo2, X } from "lucide-react";
import { GuideContent } from "@/components/LandmarkGuide";
import styles from "./MobileTkaLandmarkGuide.module.css";

const landmarkLabels = {
  hip: "Pusat kepala femur",
  knee: "Pusat lutut",
  ankle: "Pusat pergelangan kaki",
};

export default function MobileTkaLandmarkGuide({
  guide,
  side,
  canProceed,
  onStart,
  onClose,
}) {
  const [showIllustration, setShowIllustration] = useState(false);
  const steps = guide.guideSteps || [];
  const current = Math.min(guide.liveProgress?.current ?? 0, steps.length - 1);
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
            {current + 1} dari {steps.length} titik
          </span>
        )}
        <p>
          {guide.active ? "Ketuk " : ""}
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
      {guide.active && guide.backPoint && (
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

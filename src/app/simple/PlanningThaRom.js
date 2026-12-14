"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./PlanningWorkspace.module.css";

const neutral = { flexion: 0, abduction: 0, rotation: 0 };
const posterior = { flexion: 90, abduction: -15, rotation: 30 };
const anterior = { flexion: -15, abduction: 0, rotation: -30 };
const axes = [
  ["flexion", "Fleksi / ekstensi", -30, 120, "Fleksi", "Ekstensi"],
  ["abduction", "Abduksi / adduksi", -40, 60, "Abduksi", "Adduksi"],
  ["rotation", "Rotasi internal / eksternal", -60, 60, "Internal", "Eksternal"],
];

function RomPreview({ cup, settings }) {
  const [motion, setMotion] = useState(neutral);
  const [result, setResult] = useState(null);
  const canvas = useRef(null);
  const worker = useRef(null);
  const pending = useRef(null);
  const inFlight = useRef(false);
  const poseKey = JSON.stringify([cup, settings, motion]);

  function dispatch() {
    if (!worker.current || inFlight.current || !pending.current) return;
    inFlight.current = true;
    worker.current.postMessage(pending.current);
    pending.current = null;
  }

  useEffect(() => {
    if (typeof OffscreenCanvas === "undefined") {
      setResult({ error: true });
      return;
    }
    let instance;
    try {
      instance = new Worker("/tha-demo/rom-worker.js", { type: "module" });
    } catch {
      setResult({ error: true });
      return;
    }
    worker.current = instance;
    instance.onmessage = ({ data }) => {
      inFlight.current = false;
      if (data.image) {
        const surface = canvas.current;
        const context = surface?.getContext("2d");
        if (context) {
          context.clearRect(0, 0, surface.width, surface.height);
          context.drawImage(data.image, 0, 0);
        }
        data.image.close();
      }
      setResult({ poseKey: data.poseKey, contact: data.contact, error: data.error });
      dispatch();
    };
    instance.onerror = () => setResult({ error: true });
    return () => {
      instance.terminate();
      worker.current = null;
      inFlight.current = false;
      pending.current = null;
    };
  }, []);

  useEffect(() => {
    setResult((current) => current?.error && !worker.current ? current : null);
    pending.current = { poseKey, cup, settings, motion };
    dispatch();
  }, [cup, settings, motion, poseKey]);

  return (
    <div className={styles.activeCupFields}>
      <small>Cup · Inklinasi {cup.inclination}° · Anteversi {cup.anteversion}°</small>
      <div className={styles.activeCupActions}>
        <button className={styles.button} type="button" onClick={() => setMotion(posterior)}>Uji pola posterior</button>
        <button className={styles.button} type="button" onClick={() => setMotion(anterior)}>Uji pola anterior</button>
        <button className={styles.button} type="button" onClick={() => setMotion(neutral)}>Netral</button>
      </div>
      {axes.map(([axis, label, min, max, positive, negative]) => (
        <label key={axis} className={styles.cupAngleRow}>
          <span>{label}</span>
          <input aria-label={label}
            aria-valuetext={motion[axis] ? `${motion[axis] > 0 ? positive : negative} ${Math.abs(motion[axis])} derajat` : "Netral"} type="range" min={min} max={max} value={motion[axis]}
            onChange={(event) => {
              const value = Number(event.target.value);
              setMotion((current) => ({ ...current, [axis]: value }));
            }} />
          <output>{motion[axis]}°</output>
        </label>
      ))}
      <canvas ref={canvas} width={370} height={420} className={styles.thaRomCanvas}
        role="img" aria-label="Proyeksi gerak implan THA" />
      <small role="status">
        {result?.error ? "Proyeksi simulasi gagal dimuat." : result?.poseKey !== poseKey
          ? "Memperbarui simulasi…" : result.contact
            ? "Permukaan Stem dan Liner terdeteksi berjarak sekitar 1 mm atau kurang."
            : "Sampel permukaan belum menunjukkan kedekatan Stem dan Liner."}
      </small>
      <small>Simulasi visual memakai sampel permukaan GLB. Hasil menunjukkan kedekatan antarimplan.</small>
    </div>
  );
}

export default function PlanningThaRom({ group }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={styles.activeCupControls} aria-label="Simulasi ROM THA">
      <button className={styles.button} type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Tutup simulasi ROM" : "Simulasi ROM"}
      </button>
      {open && (group.seated && group.cupConfig
        ? <RomPreview cup={group.cupConfig} settings={group.settings} />
        : <small>Gunakan Pasang ke Cup untuk mulai simulasi.</small>)}
    </section>
  );
}

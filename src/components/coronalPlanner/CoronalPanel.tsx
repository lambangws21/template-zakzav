"use client";

import { useState, type ReactNode } from "react";
import {
  Target,
  ChartNoAxesCombined,
  Scissors,
  Layers,
  ArrowRight,
  ChevronUp,
  ChevronDown,
  X,
} from "lucide-react";
import {
  anatomyColors,
  resectionColors,
  type Bone,
  type Mode,
} from "../../lib/coronalPlanner/geometry";
import { KEY_LABEL } from "../../lib/coronalPlanner/demo";
import {
  estimateVCA,
  cpak,
  jlcaAttention,
  redistributionPlan,
  personaTechnique,
} from "../../lib/hka/alignmentBounds";
import {
  isCalibrationKey,
  pairAvailable,
  results,
  coronalLandmarkProgress,
  type Target as CutTarget,
} from "../../lib/coronalPlanner/workspace";
import {
  coronalResectionBands,
  displayKeys,
  landmarkColor,
  boneLayerVisible,
  setBoneLayerVisible,
} from "../../lib/coronalPlanner/overlay";
import { alignCuts, type PreviewMode } from "../../lib/coronalPlanner/preview";
import {
  VcaExplanation,
  ResectionLayerActions,
  type ResectionLayerSelection,
} from "./CoronalPlannerLauncher";
import {
  CoronalGuide,
  CutPreviewControl,
  button,
  chosen,
} from "./CoronalGuide";
import type { Controller } from "./CoronalPlanner";

const field =
  "min-h-9 w-full min-w-0 rounded-md border border-[var(--pw-line)] bg-[var(--pw-raised)] px-2 text-[var(--pw-text)]";
const muted = "text-[var(--pw-muted)]";
const num = (v: string) =>
  v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const has = (n: number | null | undefined): n is number =>
  n != null && Number.isFinite(n);
const fmt = (n: number | null | undefined, unit = "°") =>
  has(n) ? n.toFixed(1) + unit : "—";
/** Magnitude plus a spelled-out direction, so a sign never has to be decoded. */
const word = (
  n: number | null | undefined,
  positive: string,
  negative: string,
) =>
  !has(n)
    ? "—"
    : Math.abs(n) < 0.05
      ? "0.0°"
      : `${Math.abs(n).toFixed(1)}° ${n > 0 ? positive : negative}`;

/** One joined control for mutually exclusive choices. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  wrap,
}: {
  label: string;
  value: T | undefined;
  options: readonly { id: T; text: string; disabled?: boolean }[];
  onChange: (id: T) => void;
  wrap?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={
        "grid gap-0.5 rounded-lg border border-[var(--pw-line)] bg-[var(--pw-raised)] p-0.5 " +
        (wrap ? "grid-cols-2" : "auto-cols-fr grid-flow-col")
      }
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          disabled={o.disabled}
          onClick={() => onChange(o.id)}
          className={
            "min-h-8 rounded-md px-2 disabled:opacity-40 " +
            (value === o.id
              ? "bg-[var(--pw-panel)] font-semibold text-[var(--pw-accent)] shadow-sm ring-1 ring-[var(--pw-accent)]"
              : muted + " hover:text-[var(--pw-text)]")
          }
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}
function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={
        "flex min-h-10 cursor-pointer items-center justify-between gap-3 border-t border-[var(--pw-line)] first:border-t-0 " +
        (disabled ? "opacity-50" : "")
      }
    >
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
/** Candidate scenarios, with the arithmetic and the reasoning both on screen.
 *  Nothing here writes back to the plan: it is a second reading, not an edit. */
function Redistribution({
  femoral,
  tibial,
  vca,
  jlca,
}: {
  femoral: number | null;
  tibial: number | null;
  vca: number | null;
  jlca: number | null;
}) {
  const [mode, setMode] = useState<"off" | "fixed-transfer" | "jlo-normalise">(
    "off",
  );
  const [delta, setDelta] = useState(3);
  const ready = has(femoral) && has(tibial);
  const plan =
    ready && mode !== "off"
      ? redistributionPlan(
          femoral,
          tibial,
          { mode, deltaDeg: delta },
          { vca, jlca },
        )
      : null;
  return (
    <div className="border-t border-[var(--pw-line)] py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span>Redistribusi</span>
        <small className={muted}>Skenario, bukan rencana</small>
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1">
        {(
          [
            ["off", "Nonaktif"],
            ["fixed-transfer", "Transfer"],
            ["jlo-normalise", "JLO-KA"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={chosen(mode === k)}
            aria-pressed={mode === k}
            disabled={!ready && k !== "off"}
            onClick={() => setMode(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {mode !== "off" && (
        <label className="mt-2 flex items-center justify-between gap-2">
          <span>Delta (°)</span>
          <input
            type="number"
            step="any"
            className="w-20 rounded-md border border-[var(--pw-line)] bg-[var(--pw-raised)] px-2 py-1 text-right"
            value={delta}
            onChange={(e) => setDelta(num(e.target.value) ?? 0)}
          />
        </label>
      )}
      {!ready && mode !== "off" && (
        <small className={"mt-1 block " + muted}>
          Perlu kedua tulang terukur.
        </small>
      )}
      {plan && (
        <>
          <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[10px] leading-snug">
            {plan.steps.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <ul className="mt-2 space-y-1 text-[10px] leading-snug">
            {plan.rationale.map((x) => (
              <li
                key={x.text}
                className={x.level === "caution" ? "text-amber-400" : undefined}
              >
                {x.level === "caution" ? "⚠ " : "• "}
                {x.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
/** aHKA is the bony share, mHKA what the limb stands on, JLCA the gap between
 *  them. Splitting them is the honest answer to "how much is ligament". */
function CpakRows({
  mLDFA,
  mMPTA,
  jlca,
  estimated,
}: {
  mLDFA: number | null;
  mMPTA: number | null;
  jlca: number | null;
  estimated: boolean;
}) {
  const c = cpak(mLDFA, mMPTA, jlca);
  if (!c)
    return (
      <Row label="CPAK" value="Belum tersedia">
        Perlu mLDFA dan mMPTA.
      </Row>
    );
  return (
    <>
      <Row
        label="CPAK"
        value={`Tipe ${c.typeLabel}`}
        tag={estimated ? "Asumsi" : undefined}
      >
        {`${c.alignment} · JLO ${c.obliquity} (${c.jlo.toFixed(1)}°)`}
      </Row>
      <Row label="aHKA · tulang" value={fmt(c.aHKA)}>
        {word(c.aHKA, "valgus", "varus")} · dari potongan
      </Row>
      <Row label="mHKA · berdiri" value={fmt(c.mHKA)}>
        {c.softTissueDeg == null
          ? "Perlu JLCA."
          : `${word(c.softTissueDeg, "terbuka lateral", "terbuka medial")} dari jaringan lunak, di luar jangkauan potongan.`}
      </Row>
    </>
  );
}
function Row({
  label,
  value,
  tag,
  children,
}: {
  label: ReactNode;
  value: ReactNode;
  tag?: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-t border-[var(--pw-line)] py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span>{label}</span>
        <span className="text-right">
          <b className="tabular-nums">{value}</b>
          {tag && <small className={"ml-1.5 " + muted}>{tag}</small>}
        </span>
      </div>
      {children && <div className={muted}>{children}</div>}
    </div>
  );
}
function Range({
  label,
  output,
  ...input
}: {
  label: string;
  output: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="flex justify-between gap-2">
        <span>{label}</span>
        <b className="tabular-nums">{output}</b>
      </span>
      <input
        type="range"
        aria-label={label}
        className="h-8 w-full accent-green-500"
        {...input}
      />
    </label>
  );
}

function Points({
  c,
  onCalibrate,
  onNext,
}: {
  c: Controller;
  onCalibrate?: () => void;
  onNext: () => void;
}) {
  const d = c.live!,
    r = results(d),
    scaled = has(r.mm) && r.mm > 0;
  const keys = displayKeys(d, c.display).filter((k) => !isCalibrationKey(k));
  const progress = coronalLandmarkProgress(d, d.mode);
  const methodName =
    d.shaftMethod === "cortex3"
      ? "3 level M/L"
      : d.shaftMethod === "cortex"
        ? "2 level M/L"
        : "2 center";
  return (
    <>
      <details open={progress.current === 0} className="space-y-1">
        <summary className="cursor-pointer text-xs font-semibold">
          Cara sumbu · {methodName}
        </summary>
        <Choice
          label="Cara membuat sumbu"
          value={d.shaftMethod ?? "midpoint"}
          onChange={c.setMethod}
          options={[
            { id: "midpoint", text: "2 center" },
            { id: "cortex", text: "2 level M/L" },
            { id: "cortex3", text: "3 level M/L" },
          ]}
        />
        {d.shaftMethod !== "midpoint" && (
          <p className={muted}>Dua korteks dan center otomatis.</p>
        )}
      </details>
      <CoronalGuide control={c} />
      <button
        className={chosen(!c.placing) + " w-full"}
        aria-pressed={!c.placing}
        onClick={() => c.setPlacing(!c.placing)}
      >
        {c.placing ? "Geser foto" : "Kembali memasang titik"}
      </button>
      <div className="flex items-center justify-between gap-2 border-t border-[var(--pw-line)] pt-2">
        <span>
          {scaled
            ? `Skala kanvas ${r.mm!.toFixed(3)} mm/px`
            : "Kanvas belum dikalibrasi"}
        </span>
        <button className={button} onClick={onCalibrate}>
          {scaled ? "Ubah" : "Kalibrasi"}
        </button>
      </div>
      {!scaled && (
        <p className={muted}>
          Sudut tetap dihitung. Nilai mm muncul setelah kalibrasi.
        </p>
      )}
      <details>
        <summary className="cursor-pointer py-1 font-semibold">
          Daftar titik
        </summary>
        {keys.map((k) => (
          <div className="flex gap-1 border-t border-[var(--pw-line)]" key={k}>
            <button
              className={
                "min-h-9 flex-1 px-1 text-left " +
                (c.active === k ? "font-semibold" : "")
              }
              aria-pressed={c.active === k}
              onClick={() => {
                c.setActive(k);
                c.setPlacing(true);
              }}
            >
              <span style={{ color: landmarkColor(k) }}>
                {d.points[k] ? "●" : "○"}
              </span>{" "}
              {KEY_LABEL[k]}
            </button>
            <button
              className="min-w-9 disabled:opacity-30"
              disabled={!d.points[k]}
              aria-label={"Hapus " + KEY_LABEL[k]}
              onClick={() => c.remove(k)}
            >
              ×
            </button>
          </div>
        ))}
      </details>
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[var(--pw-accent)] px-3 font-semibold text-[var(--pw-panel)] disabled:opacity-40"
        disabled={!progress.complete}
        onClick={onNext}
      >
        Lihat hasil <ArrowRight size={16} />
      </button>
    </>
  );
}

type ResectionActions = {
  onCreateResectionLayer?: (s: ResectionLayerSelection) => unknown;
  onSavedResectionVisibility?: (
    kind: "hatch" | "cut",
    visible: boolean,
    bone?: Bone,
  ) => void;
};
function CoronalResectionHighlight({
  c,
  onCreateResectionLayer,
  onSavedResectionVisibility,
}: { c: Controller } & ResectionActions) {
  const bands = coronalResectionBands(c.live!, c.show, c.lineWidth);
  const bones = ["femur", "tibia"] as const;
  const hatch = bones.some((bone) => boneLayerVisible(c.show, bone, "hatch"));
  const line = bones.some((bone) => boneLayerVisible(c.show, bone, "cut"));
  const toggle = (kind: "hatch" | "cut", visible: boolean) => {
    c.setShow((previous) =>
      bones.reduce(
        (show, bone) => setBoneLayerVisible(show, bone, kind, visible),
        previous,
      ),
    );
    onSavedResectionVisibility?.(kind, visible);
  };
  return (
    <ResectionLayerActions
      bands={bands}
      femur={bands.some((b) => b.bone === "femur")}
      tibia={bands.some((b) => b.bone === "tibia")}
      onCreate={onCreateResectionLayer}
      hatchVisible={hatch}
      lineVisible={line}
      onHatch={() => toggle("hatch", !hatch)}
      onLine={() => toggle("cut", !line)}
    />
  );
}

function Results({
  c,
  onResection,
  onExportPng,
  onRealCut,
  hasRealCut,
  onCreateResectionLayer,
  onSavedResectionVisibility,
  onPlan,
}: {
  c: Controller;
  onPlan: () => void;
  onResection?: () => void;
  onExportPng: () => void;
  onRealCut?: (mode: Exclude<PreviewMode, false>) => void;
  hasRealCut?: boolean;
} & ResectionActions) {
  const d = c.live!,
    r = results(d),
    ap = d.mode === "ap";
  const vca = ap ? estimateVCA(r.f?.anatomicalAngle ?? null) : null;
  const ready = !!r.f && !!r.t,
    sameMode = d.mode === c.seed.mode;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 pb-1">
        {(
          [
            ["aLDFA femur", r.f, "valgus", "varus"],
            ["aMPTA tibia", r.t, "varus", "valgus"],
          ] as const
        ).map(([label, m, plus, minus]) => (
          <div key={label}>
            <span className={muted}>{label}</span>
            <strong className="block text-3xl leading-tight tabular-nums">
              {fmt(m?.anatomicalAngle)}
            </strong>
            <span className={muted}>
              {m
                ? word(m.inclination, plus, minus) + " dari 90°"
                : "Titik belum lengkap"}
            </span>
          </div>
        ))}
      </div>
      <Row
        label={ap ? "aTFA lokal" : "aTFA"}
        value={word(r.atfa, "valgus", "varus")}
      >
        {ap && "Dari shaft yang terlihat. Bukan HKA."}
      </Row>
      <Row
        label="JLCA"
        value={word(r.jlca, "terbuka lateral", "terbuka medial")}
      >
        {has(r.jlca) && Math.abs(r.jlca) > jlcaAttention && (
          <span className="text-amber-400">
            Di atas {jlcaAttention}°: sebagian deformitas berasal dari jaringan
            lunak, bukan tulang. Potongan saja tidak menyelesaikannya.
          </span>
        )}
      </Row>
      <CpakRows mLDFA={r.amF} mMPTA={r.amT} jlca={r.jlca} estimated={ap} />
      <Redistribution
        femoral={r.f?.inclination ?? null}
        tibial={r.t?.inclination ?? null}
        vca={r.f?.vca ?? (ap ? (vca?.deg ?? null) : null)}
        jlca={r.jlca}
      />
      {ap ? (
        <>
          <Row
            label={
              <span className="flex items-center gap-2">
                VCA{" "}
                <VcaExplanation
                  anatomical={r.f?.anatomicalAngle ?? null}
                  actual={null}
                />
              </span>
            }
            value={fmt(vca?.deg)}
            tag="Asumsi"
          >
            {vca &&
              `Dari asumsi mLDFA ${vca.assumed}°, rentang ±${vca.spread}°.`}
          </Row>
          <Row label="HKA, mLDFA, mMPTA" value="Tidak dapat diukur">
            Perlu foto Long Leg yang memperlihatkan hip, lutut, dan ankle.
          </Row>
        </>
      ) : (
        <>
          <Row label="HKA" value={fmt(r.hka?.included)}>
            {r.hka && word(r.hka.varus, "varus", "valgus")}
          </Row>
          <Row label="mLDFA" value={fmt(r.amF)} />
          <Row label="mMPTA" value={fmt(r.amT)} />
          <Row
            label={
              <span className="flex items-center gap-2">
                VCA{" "}
                <VcaExplanation
                  anatomical={r.f?.anatomicalAngle ?? null}
                  actual={r.f?.vca ?? null}
                />
              </span>
            }
            value={fmt(r.f?.vca)}
          >
            {word(r.f?.vca, "valgus", "varus")}
            {has(r.f?.vca) && r.f.vca < 0 && (
              <span className="block text-amber-400">
                Sumbu anatomis di medial sumbu mekanis. Periksa titik pusat
                kaput femoris.
              </span>
            )}
          </Row>
        </>
      )}
      <button
        type="button"
        className={
          button +
          " flex w-full items-center justify-center gap-2 !border-[var(--pw-accent)] font-semibold"
        }
        disabled={!ready}
        onClick={onPlan}
      >
        <Scissors size={16} />
        Atur potongan
      </button>
      <CoronalResectionHighlight
        c={c}
        onCreateResectionLayer={onCreateResectionLayer}
        onSavedResectionVisibility={onSavedResectionVisibility}
      />
      <section
        className="space-y-2 border-t border-[var(--pw-line)] pt-2"
        aria-label="Hasil reseksi"
      >
        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
          <div className="rounded-md border border-[var(--pw-line)] p-2">
            <span className={muted}>Target femur</span>
            <strong className="block text-base">
              {fmt(r.fp?.targetAnatomical)}
            </strong>
          </div>
          <div className="rounded-md border border-[var(--pw-line)] p-2">
            <span className={muted}>Target tibia</span>
            <strong className="block text-base">
              {fmt(r.tp?.targetAnatomical)}
            </strong>
          </div>
        </div>
        <CutPreviewControl
          aligned={alignCuts(d)}
          mode={c.previewMode}
          long={d.mode === "long"}
          onMode={c.setPreviewing}
          missing="Lengkapi cutting line dan kalibrasi untuk melihat hasil."
          onRealCut={onRealCut}
          hasRealCut={hasRealCut}
        />
        {c.preview && (
          <button className={button + " w-full"} onClick={onExportPng}>
            Simpan hasil PNG
          </button>
        )}
      </section>
      {onResection && (
        <div className="space-y-1.5 pt-2">
          <button
            className="min-h-11 w-full rounded-md bg-[var(--pw-accent)] px-3 font-semibold text-[var(--pw-panel)] disabled:opacity-40"
            disabled={!ready || !sameMode}
            onClick={onResection}
          >
            Lanjut ke Reseksi Tulang
          </button>
          <p className={muted}>
            {!ready
              ? "Lengkapi titik dan pastikan sisi medial benar."
              : !sameMode
                ? "Jenis foto di proyek berbeda. Samakan dulu Knee AP atau Long Leg."
                : "Sumbu, garis sendi, dan sisi medial ikut terkirim."}
          </p>
        </div>
      )}
    </>
  );
}

function CutControl({ c, bone }: { c: Controller; bone: Bone }) {
  const d = c.live!,
    r = results(d),
    f = bone === "femur";
  const m = f ? r.f : r.t,
    plan = f ? r.fp : r.tp,
    target = f ? d.fTarget : d.tTarget,
    offset = f ? d.fOffset : d.tOffset;
  const scaled = has(r.mm) && r.mm > 0,
    mechanical = target.kind === "mechanical";
  const canMechanical =
    m?.mechanicalOffset != null || (d.mode === "ap" && offset !== null);
  const edit = (next: Partial<CutTarget>) =>
    c.patch(
      f
        ? { fTarget: { ...target, ...next } }
        : { tTarget: { ...target, ...next } },
    );
  const plus = f ? "valgus" : "varus",
    minus = f ? "varus" : "valgus",
    deviation = 90 - target.angle;
  return (
    <section className="space-y-1.5 border-b border-[var(--pw-line)] pb-3">
      <h3 className="font-semibold">
        <span style={{ color: resectionColors[bone] }}>● </span>
        {f ? "Femur distal" : "Tibia proksimal"}
      </h3>
      <Range
        label={
          mechanical
            ? "Sudut dari sumbu mekanik"
            : f
              ? "Sudut guide IM"
              : "Sudut potong"
        }
        output={word(deviation, plus, minus)}
        min={-10}
        max={15}
        step={0.5}
        value={Math.max(-10, Math.min(15, deviation))}
        onChange={(e) => edit({ angle: 90 - Number(e.target.value) })}
      />
      <Range
        label="Kedalaman reseksi"
        output={
          !scaled
            ? "perlu kalibrasi"
            : target.depth === null
              ? "geser untuk mulai"
              : fmt(target.depth, " mm")
        }
        min={0}
        max={20}
        step={0.5}
        disabled={!scaled}
        value={target.depth ?? 0}
        onChange={(e) => edit({ depth: Number(e.target.value) })}
      />
      <Choice
        label={"Acuan kedalaman " + bone}
        value={target.reference}
        onChange={(reference) => edit({ reference })}
        options={[
          { id: "medial", text: "Acuan medial" },
          { id: "lateral", text: "Acuan lateral" },
        ]}
      />
      {plan?.through && (
        <p className="tabular-nums">
          Tebal medial <b>{fmt(plan.medialMm, " mm")}</b>, lateral{" "}
          <b>{fmt(plan.lateralMm, " mm")}</b>
        </p>
      )}
      {plan &&
        [plan.medialMm, plan.lateralMm].some((v) => v !== null && v < 0) && (
          <p role="status" className="font-medium text-rose-500">
            Nilai negatif: bidang potong belum mencapai tulang di sisi itu.
          </p>
        )}
      <details>
        <summary className={"cursor-pointer " + muted}>
          Pengaturan lanjutan
        </summary>
        <div className="space-y-2 pt-2">
          <Choice
            label="Sumbu acuan"
            value={target.kind}
            onChange={(kind) =>
              kind !== target.kind &&
              edit({
                kind,
                angle:
                  kind === "mechanical" ? 90 : (plan?.targetAnatomical ?? 90),
              })
            }
            options={[
              { id: "anatomical", text: "Sumbu anatomi" },
              {
                id: "mechanical",
                text: d.mode === "ap" ? "Mekanik, asumsi" : "Sumbu mekanik",
                disabled: !canMechanical,
              },
            ]}
          />
          <label className="block">
            Target {mechanical ? "m" : "a"}
            {f ? "LDFA" : "MPTA"} (°)
            <input
              aria-label={f ? "Target femur" : "Target tibia"}
              className={field}
              type="number"
              min={45}
              max={135}
              step=".1"
              value={target.angle}
              onChange={(e) => {
                const v = num(e.target.value);
                if (v !== null) edit({ angle: v });
              }}
            />
          </label>
          {d.mode === "ap" && (
            <label className="block">
              {f ? "Asumsi VCA femur (°)" : "Asumsi offset tibia (°)"}
              <input
                aria-label={f ? "Asumsi VCA femur" : "Asumsi offset tibia"}
                className={field}
                type="number"
                step=".1"
                value={offset ?? ""}
                onChange={(e) =>
                  c.patch(
                    f
                      ? { fOffset: num(e.target.value) }
                      : { tOffset: num(e.target.value) },
                  )
                }
              />
            </label>
          )}
          <div className="flex flex-wrap gap-1" aria-label="Preset instrumen">
            {f
              ? personaTechnique.instrument.distal.map((depth) => (
                  <button
                    key={depth}
                    className={chosen(target.depth === depth)}
                    disabled={!scaled}
                    onClick={() => edit({ depth })}
                  >
                    {depth} mm
                  </button>
                ))
              : personaTechnique.instrument.stylus.flatMap((depth) =>
                  (["medial", "lateral"] as const).map((reference) => (
                    <button
                      key={depth + reference}
                      className={chosen(
                        target.depth === depth &&
                          target.reference === reference,
                      )}
                      disabled={!scaled}
                      onClick={() => edit({ depth, reference })}
                    >
                      {depth} mm {reference === "medial" ? "M" : "LAT"}
                    </button>
                  )),
                )}
          </div>
          {plan && (
            <p className={muted}>
              Perubahan dari garis sendi {word(-plan.change, plus, minus)}.
              Target mekanik {fmt(plan.targetMechanical)}
              {plan.offsetSource === "assumed" ? " (asumsi)" : ""}.
            </p>
          )}
        </div>
      </details>
    </section>
  );
}

function Simulation({
  c,
  onRealCut,
  hasRealCut,
  onCreateResectionLayer,
  onSavedResectionVisibility,
}: {
  c: Controller;
  onRealCut?: (mode: Exclude<PreviewMode, false>) => void;
  hasRealCut?: boolean;
} & ResectionActions) {
  const d = c.live!;
  return (
    <>
      <p className={muted}>
        Angka di sini adalah masukan simulasi, bukan rekomendasi bedah.
      </p>
      <CutControl c={c} bone="femur" />
      <CutControl c={c} bone="tibia" />
      <CoronalResectionHighlight
        c={c}
        onCreateResectionLayer={onCreateResectionLayer}
        onSavedResectionVisibility={onSavedResectionVisibility}
      />
      <CutPreviewControl
        aligned={alignCuts(d)}
        mode={c.previewMode}
        long={d.mode === "long"}
        onMode={c.setPreviewing}
        missing="Lengkapi titik, kalibrasi, dan kedalaman kedua tulang."
        onRealCut={onRealCut}
        hasRealCut={hasRealCut}
      />
    </>
  );
}

function Display({
  c,
  onExportPng,
  onCreateResectionLayer,
  onSavedResectionVisibility,
}: { c: Controller; onExportPng: () => void } & ResectionActions) {
  const d = c.live!,
    bands = coronalResectionBands(d, c.show, c.lineWidth);
  const opacity = Math.round((c.show.hatchOpacity ?? 0.65) * 100);
  const layers = [
    ...(d.shaftMethod === "cortex" || d.shaftMethod === "cortex3"
      ? [["cortex", "Garis korteks"] as const]
      : []),
    ["reference", "Sumbu & 90°"],
    ["actual", "Garis sendi"],
    ...(d.mode === "long" ? [["mechanical", "Sumbu mekanik"] as const] : []),
    ["cut", "Garis potong"],
    ["hatch", "Arsiran potong"],
    ["thickness", "Tebal medial dan lateral"],
  ] as const;
  return (
    <>
      <Choice
        label="Tulang yang ditampilkan"
        wrap
        value={c.display}
        onChange={(v) => c.setDisplay(v)}
        options={[
          { id: "femur", text: "Femur" },
          { id: "tibia", text: "Tibia" },
          { id: "both", text: "Keduanya" },
          { id: "split", text: "Berdampingan" },
        ]}
      />
      <div className="rounded-lg border border-[var(--pw-line)] px-3">
        <table
          className="w-full text-left"
          aria-label="Lapisan Femur dan Tibia"
        >
          <thead>
            <tr>
              <th className="py-2">Lapisan</th>
              {(["femur", "tibia"] as const).map((bone) => (
                <th
                  key={bone}
                  className="w-16 text-center"
                  style={{ color: anatomyColors[bone].joint }}
                >
                  {bone === "femur" ? "Femur" : "Tibia"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {layers.map(([key, title]) => (
              <tr key={key} className="border-t border-[var(--pw-line)]">
                <th scope="row" className="py-2 font-normal">
                  {title}
                </th>
                {(["femur", "tibia"] as const).map((bone) => (
                  <td key={bone} className="text-center">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={title + " " + bone}
                      checked={boneLayerVisible(c.show, bone, key)}
                      onChange={(e) => {
                        const visible = e.target.checked;
                        c.setShow((previous) =>
                          setBoneLayerVisible(previous, bone, key, visible),
                        );
                        if (key === "hatch" || key === "cut")
                          onSavedResectionVisibility?.(key, visible, bone);
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <Switch
          label="Label lengkap di foto"
          checked={!c.show.compact}
          onChange={(v) => c.setShow((p) => ({ ...p, compact: !v }))}
        />
        <Switch
          label="Ukuran lain di kanvas"
          disabled={c.display === "split"}
          checked={c.showExisting && c.display !== "split"}
          onChange={c.setShowExisting}
        />
      </div>
      <Range
        label="Ketebalan garis"
        output={c.lineWidth.toFixed(1) + " px"}
        min={0.5}
        max={6}
        step={0.5}
        value={c.lineWidth}
        onChange={(e) => c.setLineWidth(Number(e.target.value))}
      />
      <Range
        label="Intensitas arsiran"
        output={opacity + "%"}
        min={15}
        max={80}
        step={1}
        value={opacity}
        disabled={
          !boneLayerVisible(c.show, "femur", "hatch") &&
          !boneLayerVisible(c.show, "tibia", "hatch")
        }
        onChange={(e) =>
          c.setShow((p) => ({
            ...p,
            hatchOpacity: Number(e.target.value) / 100,
          }))
        }
      />
      <div className="space-y-0.5" aria-label="Legenda warna tulang">
        {(["femur", "tibia"] as const).map((bone) => (
          <div key={bone} className="flex flex-wrap gap-x-2.5">
            <b>{bone === "femur" ? "Femur" : "Tibia"}</b>
            <span style={{ color: anatomyColors[bone].axis }}>● Sumbu</span>
            <span style={{ color: anatomyColors[bone].joint }}>● Sendi</span>
            <span style={{ color: resectionColors[bone] }}>● Potong</span>
          </div>
        ))}
      </div>
      {onCreateResectionLayer && (
        <ResectionLayerActions
          bands={bands}
          femur={bands.some((b) => b.bone === "femur")}
          tibia={bands.some((b) => b.bone === "tibia")}
          onCreate={onCreateResectionLayer}
        />
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <button className={button} onClick={onExportPng}>
          Simpan PNG
        </button>
        <button className={button} onClick={c.download}>
          Simpan JSON
        </button>
        <button
          className={button + " col-span-2"}
          onClick={() => c.select("compare")}
        >
          Bandingkan AP dan Long Leg
        </button>
      </div>
    </>
  );
}

function Compare({ c }: { c: Controller }) {
  const a = c.cases.ap,
    l = c.cases.long,
    ar = a ? results(a) : null,
    lr = l ? results(l) : null;
  const available = pairAvailable(c.cases),
    valid = available && c.confirmed;
  const rows = [
    ["aLDFA", ar?.f?.anatomicalAngle, lr?.f?.anatomicalAngle],
    ["aMPTA", ar?.t?.anatomicalAngle, lr?.t?.anatomicalAngle],
    ["mLDFA", ar?.amF, lr?.amF],
    ["mMPTA", ar?.amT, lr?.amT],
    ["VCA", estimateVCA(ar?.f?.anatomicalAngle ?? null)?.deg, lr?.f?.vca],
  ] as const;
  return (
    <>
      <h3 className="font-semibold">Bandingkan AP dan Long Leg</h3>
      <p className={muted}>
        AP: {a ? `${a.imageName} · ${a.side}` : "belum diukur"}
        <br />
        Long Leg: {l ? `${l.imageName} · ${l.side}` : "belum diukur"}
      </p>
      <Switch
        label="Dua foto berbeda dari pasien dan sisi yang sama"
        disabled={!available}
        checked={valid}
        onChange={c.setConfirmed}
      />
      <table className="w-full tabular-nums">
        <thead>
          <tr className="text-left">
            <th>Ukuran</th>
            <th>AP</th>
            <th>Long</th>
            <th>Selisih</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([n, x, y]) => (
            <tr key={n} className="border-t border-[var(--pw-line)]">
              <th className="py-2 text-left font-normal">{n}</th>
              <td>{fmt(x)}</td>
              <td>{fmt(y)}</td>
              <td>
                {valid && has(x) && has(y)
                  ? (x - y > 0 ? "+" : "") + fmt(x - y)
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={muted}>
        mLDFA, mMPTA, dan VCA dari AP adalah asumsi. Long Leg adalah pengukuran.
      </p>
      <button className={button + " w-full"} onClick={c.download}>
        Simpan JSON
      </button>
    </>
  );
}

const TABS = ["Titik", "Hasil", "Simulasi", "Tampilan"] as const;
const TAB_ICONS = {
  Titik: Target,
  Hasil: ChartNoAxesCombined,
  Simulasi: Scissors,
  Tampilan: Layers,
};
export default function CoronalPanel({
  control: c,
  initialTab = "Titik",
  onModeChange,
  onExportPng,
  onCreateResectionLayer,
  onResection,
  onCalibrate,
  onRealCut,
  hasRealCut,
  onSavedResectionVisibility,
}: {
  initialTab?: (typeof TABS)[number];
  onModeChange?: (mode: "ap" | "long") => void;
  control: Controller;
  onExportPng: () => void;
  onCreateResectionLayer?: (s: ResectionLayerSelection) => unknown;
  onResection?: () => void;
  onCalibrate?: () => void;
  onRealCut?: (mode: Exclude<PreviewMode, false>) => void;
  hasRealCut?: boolean;
  onSavedResectionVisibility?: (
    kind: "hatch" | "cut",
    visible: boolean,
    bone?: Bone,
  ) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(initialTab);
  const [expanded, setExpanded] = useState(false);
  const d = c.live,
    side = c.seed.side === "L" ? "Kiri" : "Kanan";
  const changeTab = (next: (typeof TABS)[number]) => {
    setTab(next);
    if (next === "Titik" || next === "Tampilan") c.setPreviewing(false);
  };
  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-col text-sm"
      aria-label="Coronal Alignment"
      data-coronal-expanded={expanded || undefined}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") c.close();
      }}
    >
      <header className="space-y-1.5 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="mr-auto text-sm font-bold">Coronal Alignment</h2>
          {d?.orientationConfirmed && (
            <button
              type="button"
              className={button + " !min-h-8 !px-1.5 text-xs"}
              title={
                side +
                ", medial di " +
                (d.medialLeft ? "kiri" : "kanan") +
                " foto"
              }
              aria-label="Ubah posisi medial"
              onClick={() => c.patch({ orientationConfirmed: false })}
            >
              {d.side} · M {d.medialLeft ? "kiri" : "kanan"}
            </button>
          )}
          <button
            type="button"
            data-coronal-expand
            className={button + " !min-h-8 !px-1.5"}
            aria-label={expanded ? "Perkecil panel" : "Perbesar panel"}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </button>
          <button
            type="button"
            className={
              button +
              " flex !min-h-8 items-center justify-center gap-1 !px-1.5 text-xs"
            }
            aria-label="Tutup"
            onClick={c.close}
          >
            <X size={14} aria-hidden="true" />
            <span>Tutup</span>
          </button>
        </div>
        <Choice
          label="Jenis foto"
          value={c.mode === "compare" ? undefined : c.mode}
          onChange={(which) => {
            if (c.mode !== which) {
              c.select(which);
              onModeChange?.(which);
              changeTab("Titik");
            }
          }}
          options={[
            { id: "ap", text: "Knee AP" },
            { id: "long", text: "Long Leg" },
          ]}
        />
        {d && !d.orientationConfirmed && (
          <div
            className="rounded-lg border border-amber-500 bg-amber-500/10 p-2.5"
            role="group"
            aria-label="Konfirmasi sisi medial"
          >
            <p className="pb-2">
              Lutut {side.toLowerCase()}. Medial ada di sisi mana pada foto?
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {([true, false] as const).map((left) => (
                <button
                  key={String(left)}
                  className={chosen(d.medialLeft === left)}
                  onClick={() =>
                    c.patch({ medialLeft: left, orientationConfirmed: true })
                  }
                >
                  {left ? "Kiri foto" : "Kanan foto"}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>
      {c.mode === "compare" ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <Compare c={c} />
        </div>
      ) : !d ? (
        <div className="space-y-2 p-3">
          <p role="status">
            Belum ada pengukuran {c.mode === "ap" ? "Knee AP" : "Long Leg"}{" "}
            untuk foto ini.
          </p>
          <button
            className={button + " w-full"}
            onClick={() => c.bind(c.mode as Mode)}
          >
            Mulai dengan foto aktif
          </button>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Bagian Coronal Alignment"
            className="grid grid-cols-4 border-y border-[var(--pw-line)]"
          >
            {TABS.map((t, index) => {
              const Icon = TAB_ICONS[t];
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => changeTab(t)}
                  onKeyDown={(event) => {
                    const target =
                      event.key === "ArrowRight"
                        ? (index + 1) % TABS.length
                        : event.key === "ArrowLeft"
                          ? (index + TABS.length - 1) % TABS.length
                          : event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? TABS.length - 1
                              : null;
                    if (target !== null) {
                      event.preventDefault();
                      changeTab(TABS[target]);
                      (
                        event.currentTarget.parentElement?.children[target] as
                          | HTMLElement
                          | undefined
                      )?.focus();
                    }
                  }}
                  className={
                    "flex min-h-12 flex-col items-center justify-center gap-1 border-b-2 text-xs " +
                    (tab === t
                      ? "border-[var(--pw-accent)] font-semibold text-[var(--pw-accent)]"
                      : "border-transparent " + muted)
                  }
                >
                  <Icon size={16} aria-hidden="true" />
                  {t}
                </button>
              );
            })}
          </div>
          <div
            role="tabpanel"
            aria-label={tab}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
          >
            {tab === "Titik" && (
              <Points
                c={c}
                onCalibrate={onCalibrate}
                onNext={() => changeTab("Hasil")}
              />
            )}
            {tab === "Hasil" && (
              <Results
                c={c}
                onPlan={() => changeTab("Simulasi")}
                onResection={onResection}
                onExportPng={onExportPng}
                onRealCut={onRealCut}
                hasRealCut={hasRealCut}
                onCreateResectionLayer={onCreateResectionLayer}
                onSavedResectionVisibility={onSavedResectionVisibility}
              />
            )}
            {tab === "Simulasi" && (
              <Simulation
                c={c}
                onRealCut={onRealCut}
                hasRealCut={hasRealCut}
                onCreateResectionLayer={onCreateResectionLayer}
                onSavedResectionVisibility={onSavedResectionVisibility}
              />
            )}
            {tab === "Tampilan" && (
              <Display
                c={c}
                onExportPng={onExportPng}
                onCreateResectionLayer={onCreateResectionLayer}
                onSavedResectionVisibility={onSavedResectionVisibility}
              />
            )}
          </div>
        </>
      )}
      <small
        className={"border-t border-[var(--pw-line)] px-3 py-1.5 " + muted}
      >
        Prototipe edukasi dan riset. Perlu verifikasi klinis.
      </small>
    </section>
  );
}

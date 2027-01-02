import {
  Redistribution,
  Compare,
  ComparisonList,
  Readings,
  OutputActions,
} from "./BoneSimulation";
import { mechanicalComparison } from "../../lib/hka/angularRedistribution.ts";
import {
  estimateVCA,
  scoreVCA,
  resolveOffset,
  mechanicalGuide,
  alignmentLiterature,
} from "../../lib/hka/alignmentBounds.ts";
import { useState, useRef } from "react";
import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import {
  moveHandle,
  add,
  bones,
  dot,
  fmt,
  initialPlan,
  startCortexAxis,
  profile,
  reshape,
  position,
  positionMode,
  positions,
  report,
  sub,
  translate,
  unit,
} from "../../lib/hka/boneResection.mjs";
import {
  boneOverlay,
  pickBoneHandle,
  boneResectionBands,
} from "../../lib/hka/boneOverlay.mjs";
import { computeJLA } from "../../lib/hka/jlaCalculator";
import styles from "./PlanningWorkspace.module.css";
import { CutPreviewControl } from "../../components/coronalPlanner/CoronalGuide";
import {
  BoneCuttingIcon,
  ResectionHatchIcon,
  VcaExplanation,
  ResectionLayerActions,
} from "../../components/coronalPlanner/CoronalPlannerLauncher";

const stages = {
  Setup: "Persiapan",
  Anatomy: "Anatomi",
  Cutting: "Potongan",
  Result: "Hasil",
};
const sequence = Object.keys(stages);

function StepGuide({ tab, scale, children }) {
  const hints = {
    Setup: [
      "Pilih sisi dan kalibrasi.",
      "Konfirmasi medial pada foto asli. Long Leg diperlukan untuk mengukur sumbu mekanis.",
    ],
    Anatomy: [
      "Seret titik shaft dan M/LAT.",
      "Seret ujung untuk memutar; titik tengah untuk menggeser garis.",
    ],
    Cutting: [
      "Atur sudut, acuan, dan kedalaman.",
      "Kuning: pemandu. Hijau: bidang potong. Mode terkunci mempertahankan posisi bidang.",
    ],
    Result: [
      "Tinjau hasil dan simpan skenario.",
      "Δ = target − awal. M/L = jarak tegak lurus ke bidang. Nilai negatif berarti bidang belum mencapai landmark.",
    ],
  }[tab];
  return (
    <div className={styles.boneGuide}>
      <strong>{hints[0]}</strong>
      {!scale && tab !== "Setup" && <small> · Kalibrasi untuk mm</small>}
      <details>
        <summary>Petunjuk</summary>
        <p>{hints[1]}</p>
        {children}
      </details>
    </div>
  );
}

function NumberField({ label, value, set, min = -10000, max = 10000 }) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step="any"
        key={value}
        defaultValue={Number(value.toFixed(4))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (
            Number.isFinite(n) &&
            n >= min &&
            n <= max &&
            n !== Number(value.toFixed(4))
          )
            set(n);
          else e.target.value = Number(value.toFixed(4));
        }}
      />
    </label>
  );
}
const offsetLabel = {
  measured: "terukur dari sumbu mekanis",
  "assumed-mldfa": "asumsi mLDFA 87°",
  "assumed-manual": "asumsi manual",
  "assumed-coincident": "asumsi sumbu tibia berimpit",
};
// State the target in the mechanical frame; the dial follows from the offset.
function MechanicalGuide({ bone, b, r, mechanicalAngle, update }) {
  const offset = resolveOffset(bone, {
    anatomicalAngle: r?.actual ?? null,
    mechanicalAngle,
    manualOffset: b.manualOffset ?? null,
  });
  const target = Number.isFinite(b.mechanicalTarget) ? b.mechanicalTarget : 90;
  const plan = mechanicalGuide(target, offset, r?.discrepancy ?? 0);
  return (
    <details>
      <summary>Setel dari target mekanis</summary>
      <p>
        {bone === "femur" ? "VCA" : "Offset"}{" "}
        {offset ? fmt(offset.deg, true) + "°" : "—"}
        {offset ? " · " + offsetLabel[offset.source] : ""}
      </p>
      <NumberField
        label="Target mekanis (°)"
        value={target}
        min={45}
        max={135}
        set={(mechanicalTarget) => update({ mechanicalTarget })}
      />
      {/* Two explicit states. A manual 0 is a real offset and must not look
          the same as "no manual offset, use the estimate". */}
      <label>
        Tetapkan offset sendiri
        <input
          type="checkbox"
          disabled={offset?.source === "measured"}
          checked={b.manualOffset != null}
          onChange={(e) =>
            update({
              manualOffset: e.target.checked ? (offset?.deg ?? 0) : null,
            })
          }
        />
      </label>
      {b.manualOffset != null && offset?.source !== "measured" && (
        <NumberField
          label="Offset (°)"
          value={b.manualOffset}
          min={-45}
          max={45}
          set={(manualOffset) => update({ manualOffset })}
        />
      )}
      {offset?.source === "measured" && (
        <small>Offset terukur dipakai; masukan manual diabaikan.</small>
      )}
      {plan ? (
        <>
          <p>
            Pemandu menjadi <b>{fmt(plan.guideDeg, true)}°</b> · potongan{" "}
            {fmt(plan.cutDeviationDeg, true)}° dari sumbu anatomis
          </p>
          <button onClick={() => update({ angle: plan.guideDeg })}>
            Terapkan ke pemandu
          </button>
        </>
      ) : (
        <p>Target di luar rentang, atau offset belum tersedia.</p>
      )}
      {offset && offset.source !== "measured" && (
        <small>Asumsi AP · pusat kaput tidak tersedia.</small>
      )}
    </details>
  );
}
function MechanicalTarget({ plan, patch }) {
  const values = plan.mechanicalInputs || {};
  const derived =
    Number.isFinite(values.mpta) && Number.isFinite(values.ahka)
      ? values.mpta - values.ahka
      : null;
  return (
    <details>
      <summary>Perbandingan aritmetis mekanis</summary>
      <p>Skenario hipotetis · mLDFA = mMPTA − aHKA.</p>
      {["mpta", "ahka"].map((key) => (
        <label key={key}>
          {key === "mpta" ? "Target mMPTA (°)" : "Target aHKA (°)"}
          <input
            type="number"
            step="any"
            defaultValue={values[key] ?? ""}
            onBlur={(e) => {
              const v = e.target.valueAsNumber;
              patch({
                mechanicalInputs: {
                  ...values,
                  [key]: Number.isFinite(v) ? v : null,
                },
              });
            }}
          />
        </label>
      ))}
      {derived !== null && (
        <p>
          {mechanicalComparison(true, values.mpta, derived)
            ? "mLDFA aritmetis " + fmt(derived) + "°"
            : "Periksa rentang masukan."}
        </p>
      )}
    </details>
  );
}
// Measured only with a hip centre: the angle between the femoral mechanical
// and anatomical axes. Returns null on a short AP, which is the whole point.
function measuredVCA(p, source, result) {
  if (!p.long || !source?.hip || !source.knee || !result) return null;
  const v = unit(sub(source.knee, source.hip));
  if (!v) return null;
  return (Math.acos(Math.min(1, Math.abs(dot(v, result.d)))) * 180) / Math.PI;
}
function Vca({ result, measured, ready, onReview, onUseOffset }) {
  const estimate = ready ? estimateVCA(result?.actual ?? null) : null;
  const actual = ready && Number.isFinite(measured) ? measured : null;
  const score = scoreVCA(estimate, actual);
  return (
    <div className={styles.boneVca}>
      <span>{actual != null ? "VCA terukur" : "VCA perkiraan"}</span>
      <strong>
        {actual != null
          ? fmt(actual) + "°"
          : estimate
            ? fmt(estimate.deg, true) + "°"
            : "—"}
      </strong>
      <small>
        {score
          ? `Estimasi AP ${fmt(score.estimated)}° · Δ ${fmt(score.error, true)}°`
          : actual != null
            ? "Sumbu anatomi ↔ mekanis"
            : estimate
              ? `Asumsi mLDFA ${estimate.assumed}° · rentang ±${fmt(estimate.spread)}°`
              : "Konfirmasi landmark femur."}
      </small>
      <VcaExplanation
        anatomical={ready ? (result?.actual ?? null) : null}
        actual={actual}
      />
      {estimate && actual == null && onUseOffset && (
        <button onClick={() => onUseOffset(estimate.deg)}>
          Gunakan asumsi VCA
        </button>
      )}
      {!ready && <button onClick={onReview}>Edit landmark</button>}
    </div>
  );
}
function mechanical(p, source, result, patch) {
  if (
    !p.long ||
    !source?.hip ||
    !source.knee ||
    !source.ankle ||
    !result ||
    !p.confirmed
  )
    return null;
  // Both mechanical rays must be non-degenerate before CPAK means anything.
  if (
    !unit(sub(source.knee, source.hip)) ||
    !unit(sub(source.ankle, source.knee))
  )
    return null;
  const j = computeJLA({
    femoralHead: source.hip,
    kneeCenter: source.knee,
    ankleCenter: source.ankle,
    femCondyleMedial: p.femur.m,
    femCondyleLateral: p.femur.l,
    tibPlateauMedial: p.tibia.m,
    tibPlateauLateral: p.tibia.l,
  });
  const alignment = mechanicalComparison(p.long, j.MPTA, j.LDFA);
  if (!alignment) return null;
  return (
    <>
      {" "}
      <p>
        Mekanis · aHKA {fmt(alignment.aHKA, true)}° · JLO {fmt(alignment.JLO)}°
        <br />
        Tungkai penuh · HKA Δ {fmt(source.deviation, true)}° · mLDFA{" "}
        {fmt(j.LDFA)}° · mMPTA {fmt(j.MPTA)}° · CPAK {j.cpakType}
      </p>
      <MechanicalTarget plan={p} patch={patch} />
    </>
  );
}
export default function BonePanel({
  plan: p,
  tab,
  setTab,
  save,
  scale,
  width,
  height,
  side,
  long,
  flip,
  source,
  undo,
  redo,
  choose,
  calibrate,
  saveLocal,
  png,
  createResectionLayer,
  onSavedResectionVisibility,
  onRealCut,
  hasRealCut,
  aligned = null,
  preview = false,
  setPreview,
}) {
  const step = sequence.indexOf(tab);
  const next = sequence[step + 1];
  const [finished, setFinished] = useState(false);
  const [small, collapse] = useState(false);
  const fresh = (left = side === "left") =>
    initialPlan(width, height, left, long);
  const patch = (changes) => save({ ...p, ...changes });
  const unitName = scale ? "mm" : "px",
    factor = scale || 1;
  const sideCode = side === "left" ? "L" : "R";
  const data = report(p, scale, sideCode, flip);
  const resectionBands = boneResectionBands(p, scale);
  const result = (name) => data.manual[name];
  // mLDFA and mMPTA exist only with hip, knee and ankle centres. Without them
  // the mechanical offset has to be assumed instead.
  const jla =
    p.long && source?.hip && source.knee && source.ankle
      ? computeJLA({
          femoralHead: source.hip,
          kneeCenter: source.knee,
          ankleCenter: source.ankle,
          femCondyleMedial: p.femur.m,
          femCondyleLateral: p.femur.l,
          tibPlateauMedial: p.tibia.m,
          tibPlateauLateral: p.tibia.l,
        })
      : null;
  const mechanicalAngleOf = (name) =>
    (name === "femur" ? jla?.LDFA : jla?.MPTA) ?? null;
  // The one thing this stage still needs, as a ready-to-spread button config.
  function primaryAction() {
    if (!p.confirmed)
      return { children: "Pilih sisi lutut dulu", disabled: true };
    if (tab === "Anatomy" && p.needsReview)
      return {
        children: "Konfirmasi titik anatomi ✓",
        disabled: !result("femur") || !result("tibia"),
        onClick: () => patch({ needsReview: false }),
      };
    return {
      children: next ? "Lanjut · " + stages[next] + " →" : "Selesai ✓",
      onClick: () => navigate(next),
    };
  }
  function navigate(stage) {
    if (!stage) {
      setFinished(true);
      collapse(true);
      return;
    }
    if (stage === "Result" && p.hideSummary) patch({ hideSummary: false });
    if (
      stage === "Anatomy" &&
      p.needsReview &&
      bones.some(
        (name) =>
          p[name].axisCortex === undefined && !p[name].layers.Axis.locked,
      )
    ) {
      patch(
        Object.fromEntries(
          bones
            .filter(
              (name) =>
                p[name].axisCortex === undefined && !p[name].layers.Axis.locked,
            )
            .map((name) => [name, startCortexAxis(p[name], p.left, 2)]),
        ),
      );
    }
    setTab(stage);
  }
  function section(name) {
    const b = p[name],
      f = name === "femur",
      r = result(name),
      layers = b.layers;
    const update = (x) => patch({ [name]: { ...b, ...x } });
    const move = (n) => update(translate(b, n));
    const lock = layers.Cut.locked || !!b.frozen;
    return (
      <details key={name + tab} open={f || tab === "Result"}>
        <summary style={{ color: b.layers.Joint.color }}>
          {f ? "Femur · aLDFA" : "Tibia · aMPTA"}
        </summary>
        {tab === "Anatomy" && (
          <>
            <fieldset disabled={layers.Joint.locked}>
              <NumberField
                label={"Geser sendi (" + unitName + ")"}
                value={b.shift * factor}
                set={(n) => move(n / factor - b.shift)}
              />
              <div data-adjust="">
                <button onClick={() => move(-1 / factor)}>− Proksimal</button>
                <button onClick={() => move(1 / factor)}>+ Distal</button>
                <button onClick={() => move(-b.shift)}>Nolkan</button>
              </div>
              <div data-adjust="">
                Putar
                {[-1, 1].map((n) => (
                  <button key={n} onClick={() => update(reshape(b, n))}>
                    {n > 0 ? "+1" : "−1"}°
                  </button>
                ))}
              </div>
              <div data-adjust="">
                Panjang
                {[0.95, 1.05].map((n) => (
                  <button key={n} onClick={() => update(reshape(b, 0, n))}>
                    {n < 1 ? "−5" : "+5"}%
                  </button>
                ))}
              </div>
            </fieldset>
            <p>
              {positions[positionMode(b)]} · Lebar melintang{" "}
              {r?.width != null ? fmt(r.width) + " mm" : "perlu kalibrasi"}
            </p>
          </>
        )}
        {tab === "Cutting" && (
          <>
            <fieldset disabled={layers.Guide.locked || lock}>
              <label>
                Ikuti sumbu anatomi
                <input
                  type="checkbox"
                  checked={b.follow}
                  onChange={() =>
                    update({
                      follow: !b.follow,
                      ...(b.follow && r
                        ? {
                            tip: add(
                              b.entry,
                              r.d,
                              (f ? -1 : 1) *
                                Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y),
                            ),
                          }
                        : {}),
                    })
                  }
                />
              </label>
              <NumberField
                label={f ? "Valgus IM (°)" : "Varus + / valgus − °"}
                value={b.angle}
                min={-89}
                max={89}
                set={(angle) => update({ angle })}
              />
              <div
                className={styles.boneQuickActions}
                aria-label="Preset sudut"
              >
                {(f ? p.instrument.valgus : [-3, 0, 3, 5]).map((n) => (
                  <button
                    key={n}
                    aria-pressed={b.angle === n}
                    onClick={() => update({ angle: n })}
                  >
                    {fmt(n, !f)}°
                  </button>
                ))}
              </div>
            </fieldset>
            <p>Selisih sumbu pemandu {fmt(r?.discrepancy, true)}°</p>
            <MechanicalGuide
              bone={name}
              b={b}
              r={r}
              mechanicalAngle={mechanicalAngleOf(name)}
              update={update}
            />
            <label>
              Bidang potong
              <select
                value={positionMode(b)}
                disabled={layers.Cut.locked || (!r && !b.fixed)}
                onChange={(e) => update(position(b, r, e.target.value))}
              >
                {Object.entries(positions).map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {b.frozen
                ? "Arah & posisi terkunci."
                : b.fixed
                  ? "Pivot tetap · sudut bebas."
                  : "Ikuti M/L & kedalaman."}
            </p>
            {b.fixed && (
              <p>
                Kedalaman pada {b.ref.toUpperCase()} ·{" "}
                {r?.[b.ref] != null ? fmt(r[b.ref]) + " mm" : "perlu kalibrasi"}
              </p>
            )}
            <fieldset disabled={lock}>
              {!b.fixed && (
                <fieldset>
                  <div
                    className={styles.boneQuickActions}
                    aria-label={f ? "Acuan blok" : "Acuan stilus"}
                  >
                    {["m", "l"].map((ref) => (
                      <button
                        key={ref}
                        aria-pressed={b.ref === ref}
                        onClick={() => update({ ref })}
                      >
                        {ref === "m" ? "Medial" : "Lateral"}
                      </button>
                    ))}
                  </div>
                  <NumberField
                    label="Asumsi kedalaman (mm)"
                    min={0}
                    max={100}
                    value={b.depth}
                    set={(depth) => update({ depth })}
                  />
                  <div className={styles.boneQuickActions}>
                    {(f ? profile.instrument.distal : p.instrument.stylus).map(
                      (depth) => (
                        <button
                          key={depth}
                          aria-pressed={b.depth === depth}
                          onClick={() => update({ depth })}
                        >
                          {depth} mm
                        </button>
                      ),
                    )}
                    {!f &&
                      [2, 10].flatMap((depth) =>
                        ["m", "l"].map((ref) => (
                          <button
                            key={depth + ref}
                            aria-pressed={b.depth === depth && b.ref === ref}
                            onClick={() => update({ depth, ref })}
                          >
                            {depth} mm {ref === "m" ? "M" : "LAT"}
                          </button>
                        )),
                      )}
                  </div>
                </fieldset>
              )}
              <NumberField
                label={"Geser bidang (" + unitName + ")"}
                value={b.offset * factor}
                set={(n) => update({ offset: n / factor })}
              />
              <button onClick={() => update({ offset: 0 })}>
                Nolkan pergeseran
              </button>
            </fieldset>
          </>
        )}
        {tab === "Result" && r && (
          <>
            <p>
              Terukur {fmt(r.actual)}° (90° − awal {fmt(90 - r.actual, true)}°)
              · Target {fmt(r.target)}° (90° − target {fmt(90 - r.target, true)}
              °)
            </p>
            <p>
              Pemandu {fmt(b.angle, true)}° ·{" "}
              {b.fixed
                ? positions[positionMode(b)]
                : b.ref.toUpperCase() +
                  " " +
                  fmt(b.depth) +
                  " mm (asumsi)"}{" "}
              · Geser {fmt(b.offset * factor)} {unitName}
            </p>
            {scale && <p>Simulasi M − L {fmt(r.diff, true)} mm</p>}
          </>
        )}
        {tab !== "Result" && (
          <button
            onClick={() => {
              const init = fresh(p.left)[name];
              const { a, b: axis, m, l, shift } = tab === "Anatomy" ? init : b;
              patch({
                needsReview: tab === "Anatomy" || p.needsReview === true,
                [name]: {
                  ...(tab === "Anatomy" ? b : init),
                  a,
                  b: axis,
                  m,
                  l,
                  shift,
                  axisCortex: tab === "Anatomy" ? null : b.axisCortex,
                  layers: b.layers,
                },
              });
            }}
          >
            Reset {tab === "Anatomy" ? "anatomi" : "instrumen"} {name}
          </button>
        )}
      </details>
    );
  }
  const primary = primaryAction();
  return (
    <aside className={styles.bonePanel} aria-label="Reseksi Tulang">
      <header>
        <strong>{finished ? "Hasil reseksi" : "Reseksi Tulang"}</strong>
        <button
          onClick={() => {
            setFinished(false);
            collapse(!small);
          }}
        >
          {finished ? "Tinjau" : small ? "Buka" : "Ciutkan"}
        </button>
        <button aria-label="Tutup perencanaan" onClick={() => setTab(null)}>
          ×
        </button>
      </header>
      {!small && (
        <>
          <div className={styles.boneSteps} aria-label="Tahap perencanaan">
            {sequence.map((key, index) => (
              <button
                key={key}
                aria-pressed={tab === key}
                disabled={
                  (!p.confirmed && key !== "Setup") ||
                  (["Cutting", "Result"].includes(key) && p.needsReview)
                }
                onClick={() => navigate(key)}
              >
                {key === "Cutting" ? (
                  <BoneCuttingIcon size={21} />
                ) : (
                  <b>{index + 1}</b>
                )}
                {stages[key]}
              </button>
            ))}
          </div>
          <small>
            {side === "left" ? "Kiri" : side ? "Kanan" : "Pilih sisi"} ·{" "}
            {long ? "AP tungkai penuh" : "AP lutut"} ·{" "}
            {scale ? "Terkalibrasi" : "Belum dikalibrasi"}
          </small>
          <div
            aria-label="Legenda warna tulang"
            style={{ display: "grid", gap: 4, fontSize: 11, padding: "4px 0" }}
          >
            {bones.map((name) => (
              <div
                key={name}
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: 3,
                  alignItems: "center",
                }}
              >
                <strong>{name === "femur" ? "Femur" : "Tibia"}</strong>
                {[
                  ["Axis", "Sumbu"],
                  ["Reference", "90°"],
                  ["Joint", "Joint"],
                  ["Cut", "Potong"],
                ].map(([layer, label]) => (
                  <span
                    key={layer}
                    style={{
                      color: p[name].layers[layer].color,
                      whiteSpace: "nowrap",
                    }}
                  >
                    ● {label}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <section key={tab}>
            {tab === "Anatomy" && (
              <div className={styles.boneGuide}>
                <strong>Anatomical axis · korteks medial/lateral</strong>
                <div
                  className={styles.boneAxisModes}
                  role="group"
                  aria-label="Metode anatomical axis"
                >
                  {bones.map((name) => {
                    const bone = p[name],
                      levels = bone.axisCortex?.length ?? 0;
                    return (
                      <fieldset key={name} disabled={bone.layers.Axis.locked}>
                        <legend style={{ color: bone.layers.Axis.color }}>
                          {name === "femur" ? "Femur" : "Tibia"}
                        </legend>
                        {[
                          { count: 2, label: "2 level" },
                          { count: 3, label: "3 level" },
                          { count: 0, label: "Manual" },
                        ].map((option) => (
                          <button
                            key={option.count}
                            type="button"
                            aria-pressed={levels === option.count}
                            onClick={() => {
                              if (levels === option.count) return;
                              patch(
                                option.count === 0
                                  ? { [name]: { ...bone, axisCortex: null } }
                                  : {
                                      [name]: startCortexAxis(
                                        bone,
                                        p.left,
                                        option.count,
                                      ),
                                      needsReview: true,
                                    },
                              );
                            }}
                          >
                            {option.label}
                          </button>
                        ))}
                      </fieldset>
                    );
                  })}
                </div>
                {bones.some((name) => p[name].axisCortex?.length >= 2) && (
                  <small>
                    Geser ujung emas pada korteks, center mengikuti otomatis.
                  </small>
                )}
              </div>
            )}
            {tab === "Anatomy" && p.needsReview && (
              <div className={styles.boneGuide}>
                <strong>Titik awal hanya contoh</strong>
                <p>Sesuaikan shaft, M dan LAT, lalu konfirmasi.</p>
              </div>
            )}
            {p.confirmed && tab !== "Setup" && !p.needsReview && (
              <div className={styles.boneResectionDisplay}>
                <ResectionLayerActions
                  bands={resectionBands}
                  femur={resectionBands.some((b) => b.bone === "femur")}
                  tibia={resectionBands.some((b) => b.bone === "tibia")}
                  onCreate={createResectionLayer}
                  hatchVisible={p.showResectionBand !== false}
                  lineVisible={bones.some((name) => p[name].layers.Cut.visible)}
                  onHatch={() => {
                    const visible = p.showResectionBand === false;
                    patch({ showResectionBand: visible });
                    onSavedResectionVisibility?.("hatch", visible);
                  }}
                  onLine={() => {
                    const visible = !bones.some(
                      (name) => p[name].layers.Cut.visible,
                    );
                    patch(
                      Object.fromEntries(
                        bones.map((name) => [
                          name,
                          {
                            ...p[name],
                            layers: {
                              ...p[name].layers,
                              Cut: { ...p[name].layers.Cut, visible },
                            },
                          },
                        ]),
                      ),
                    );
                    onSavedResectionVisibility?.("cut", visible);
                  }}
                />
                <details>
                  <summary>Pengaturan arsiran</summary>
                  <button
                    aria-pressed={bones.some(
                      (name) => p[name].layers.Distances.visible,
                    )}
                    onClick={() => {
                      const visible = !bones.some(
                        (name) => p[name].layers.Distances.visible,
                      );
                      patch(
                        Object.fromEntries(
                          bones.map((name) => [
                            name,
                            {
                              ...p[name],
                              layers: {
                                ...p[name].layers,
                                Distances: {
                                  ...p[name].layers.Distances,
                                  visible,
                                },
                              },
                            },
                          ]),
                        ),
                      );
                    }}
                  >
                    Ketebalan M/LAT
                  </button>
                  <label className={styles.boneHatchSlider}>
                    Intensitas · {Math.round((p.hatchOpacity ?? 0.65) * 100)}%
                    <input
                      type="range"
                      aria-label="Intensitas arsiran"
                      min={15}
                      max={80}
                      step={1}
                      disabled={p.showResectionBand === false}
                      value={Math.round((p.hatchOpacity ?? 0.65) * 100)}
                      onChange={(e) =>
                        patch({ hatchOpacity: Number(e.target.value) / 100 })
                      }
                    />
                  </label>
                </details>
              </div>
            )}
            {p.confirmed && tab !== "Setup" && (
              <Vca
                result={result("femur")}
                measured={measuredVCA(p, source, result("femur"))}
                ready={!p.needsReview}
                onReview={() => navigate("Anatomy")}
                onUseOffset={
                  p.long && measuredVCA(p, source, result("femur")) != null
                    ? undefined
                    : p.femur.layers.Guide.locked ||
                        p.femur.layers.Cut.locked ||
                        p.femur.frozen
                      ? undefined
                      : (manualOffset) => {
                          patch({ femur: { ...p.femur, manualOffset } });
                          navigate("Cutting");
                        }
                }
              />
            )}
            {setPreview &&
              p.confirmed &&
              !p.needsReview &&
              (tab === "Cutting" || tab === "Result") && (
                <CutPreviewControl
                  aligned={aligned}
                  mode={preview}
                  long={p.long}
                  onMode={setPreview}
                  missing="Kalibrasi foto dan periksa titik anatomi dulu."
                  onRealCut={onRealCut}
                  hasRealCut={hasRealCut}
                />
              )}
            {tab === "Cutting" && (
              <Redistribution
                plan={p}
                patch={patch}
                data={data}
                scale={scale}
              />
            )}
            {tab === "Result" && (
              <>
                <Readings
                  plan={p}
                  side={sideCode}
                  scale={scale}
                  data={data}
                  full
                />
                <OutputActions data={data} png={png} saveLocal={saveLocal} />
              </>
            )}
            <StepGuide tab={tab} scale={scale}>
              {tab === "Setup" && (
                <>
                  {["valgus", "stylus"].map((key) => (
                    <label key={key}>
                      Preset {key}
                      <input
                        type="text"
                        defaultValue={p.instrument[key].join(",")}
                        onBlur={(event) => {
                          const list = [
                            ...new Set(
                              event.target.value.split(",").map(Number),
                            ),
                          ];
                          if (
                            list.length <= 12 &&
                            list.every((n) => n >= 0 && n < 90)
                          )
                            patch({
                              instrument: { ...p.instrument, [key]: list },
                            });
                          else event.target.value = p.instrument[key].join(",");
                        }}
                      />
                    </label>
                  ))}
                  <details>
                    <summary>Referensi teknik</summary>
                    <a
                      href={profile.url + "#page=8"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Manual femur ↗
                    </a>{" "}
                    ·{" "}
                    <a
                      href={profile.url + "#page=18"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Manual tibia ↗
                    </a>
                    <p>
                      <a
                        href={alignmentLiterature.vca.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Jurnal VCA ↗
                      </a>{" "}
                      ·{" "}
                      <a
                        href={alignmentLiterature.radiographic.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Jurnal alignment ↗
                      </a>
                    </p>
                  </details>
                </>
              )}
            </StepGuide>
            {p.confirmed &&
              tab !== "Setup" &&
              bones.some((n) => !result(n)) && (
                <p role="alert">
                  Periksa sumbu, arah M ke L, dan pemandu. Pastikan kedua ujung
                  garis tidak berhimpit.
                </p>
              )}
            {tab === "Setup" ? (
              <>
                <div>
                  <select
                    aria-label="Sisi lutut"
                    value={side || ""}
                    onChange={(e) => choose(e.target.value, long)}
                  >
                    <option value="" disabled>
                      Pilih sisi
                    </option>
                    <option value="left">Kiri (L)</option>
                    <option value="right">Kanan (R)</option>
                  </select>
                  <select
                    aria-label="Jenis foto"
                    value={long ? "long" : "ap"}
                    onChange={(e) => choose(side, e.target.value === "long")}
                  >
                    <option value="ap">AP lutut</option>
                    <option value="long">AP tungkai penuh</option>
                  </select>
                </div>
                <small>Orientasi asli · {flip ? "flip aktif" : "normal"}</small>
                <div>
                  {[true, false].map((left) => (
                    <button
                      key={String(left)}
                      disabled={!side}
                      aria-pressed={p.confirmed && p.left === left}
                      onClick={() => {
                        const next = {
                          ...p,
                          left,
                          confirmed: true,
                          needsReview:
                            !p.confirmed ||
                            p.needsReview === true ||
                            left !== p.left,
                        };
                        if (left !== p.left)
                          for (const name of bones)
                            next[name] = {
                              ...p[name],
                              m: p[name].l,
                              l: p[name].m,
                              axisCortex:
                                p[name].axisCortex?.map((pair) => ({
                                  medial: pair.lateral,
                                  lateral: pair.medial,
                                })) ?? p[name].axisCortex,
                            };
                        save(next);
                      }}
                    >
                      Medial di {left ? "kiri" : "kanan"}
                    </button>
                  ))}
                </div>
                <button onClick={calibrate}>Kalibrasi</button>
                {long && (
                  <p>
                    {source
                      ? "Pusat sendi HKA tersedia."
                      : "Lengkapi landmark HKA Long Leg."}
                  </p>
                )}
                {source?.femCondyleMedial &&
                  source.femCondyleLateral &&
                  source.tibPlateauMedial &&
                  source.tibPlateauLateral && (
                    <button
                      disabled={
                        !p.confirmed ||
                        bones.some(
                          (n) =>
                            p[n].layers.Axis.locked || p[n].layers.Joint.locked,
                        )
                      }
                      onClick={() =>
                        patch({
                          femur: {
                            ...p.femur,
                            a:
                              source.anatomicalAxes?.femoral?.start ||
                              p.femur.a,
                            b: source.anatomicalAxes?.femoral?.end || p.femur.b,
                            m: source.femCondyleMedial,
                            l: source.femCondyleLateral,
                            axisCortex: null,
                            shift: 0,
                          },
                          tibia: {
                            ...p.tibia,
                            a:
                              source.anatomicalAxes?.tibial?.start || p.tibia.a,
                            b: source.anatomicalAxes?.tibial?.end || p.tibia.b,
                            m: source.tibPlateauMedial,
                            l: source.tibPlateauLateral,
                            axisCortex: null,
                            shift: 0,
                          },
                        })
                      }
                    >
                      Impor titik dan sumbu lutut
                    </button>
                  )}
                <details>
                  <summary>Lapisan tulang</summary>
                  <table
                    className={styles.boneLayerMatrix}
                    aria-label="Lapisan Femur dan Tibia"
                  >
                    <thead>
                      <tr>
                        <th scope="col">Garis</th>
                        {bones.map((name) => (
                          <th
                            key={name}
                            scope="col"
                            style={{ color: p[name].layers.Joint.color }}
                          >
                            {name === "femur" ? "Femur" : "Tibia"}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries({
                        Axis: "Sumbu",
                        Reference: "90°",
                        Joint: "Sendi",
                        Cut: "Potong",
                        Guide: "Pemandu",
                        Distances: "Jarak",
                      }).map(([key, title]) => (
                        <tr key={key}>
                          <th scope="row">{title}</th>
                          {bones.map((name) => {
                            const layer = p[name].layers[key];
                            const label =
                              (name === "femur" ? "Femur" : "Tibia") +
                              " " +
                              title;
                            const change = (updates) =>
                              patch({
                                [name]: {
                                  ...p[name],
                                  layers: {
                                    ...p[name].layers,
                                    [key]: { ...layer, ...updates },
                                  },
                                },
                              });
                            return (
                              <td key={name}>
                                <span className={styles.boneLayerCell}>
                                  <input
                                    type="color"
                                    aria-label={"Warna " + label}
                                    disabled={layer.locked}
                                    value={layer.color}
                                    onChange={(e) =>
                                      change({ color: e.target.value })
                                    }
                                  />
                                  <button
                                    type="button"
                                    aria-label={
                                      (layer.visible
                                        ? "Sembunyikan "
                                        : "Tampilkan ") + label
                                    }
                                    title={
                                      (layer.visible
                                        ? "Sembunyikan "
                                        : "Tampilkan ") + label
                                    }
                                    onClick={() =>
                                      change({ visible: !layer.visible })
                                    }
                                  >
                                    {layer.visible ? (
                                      <Eye size={14} />
                                    ) : (
                                      <EyeOff size={14} />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={
                                      (layer.locked
                                        ? "Buka kunci "
                                        : "Kunci ") + label
                                    }
                                    title={
                                      (layer.locked
                                        ? "Buka kunci "
                                        : "Kunci ") + label
                                    }
                                    onClick={() =>
                                      change({ locked: !layer.locked })
                                    }
                                  >
                                    {layer.locked ? (
                                      <Lock size={14} />
                                    ) : (
                                      <LockOpen size={14} />
                                    )}
                                  </button>
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
                <button onClick={() => save(fresh())}>Atur ulang semua</button>
              </>
            ) : (
              bones.map(section)
            )}
            {tab === "Result" && (
              <>
                {result("tibia") &&
                  mechanical(p, source, result("femur"), patch)}
                <button
                  aria-pressed={p.compare}
                  onClick={() => patch({ compare: !p.compare })}
                >
                  {p.compare ? "Sembunyikan A/B/C" : "Bandingkan A/B/C"}
                </button>
                <Compare plan={p} patch={patch} scale={scale} />
                <ComparisonList plan={p} scale={scale} />
                <div className={styles.boneQuickActions}>
                  <button onClick={() => navigate("Anatomy")}>
                    Edit anatomi
                  </button>
                  <button onClick={() => navigate("Cutting")}>
                    <span className={styles.boneIconLabel}>
                      <BoneCuttingIcon size={20} hatched={false} />
                      <span>Edit potongan</span>
                    </span>
                  </button>
                </div>
              </>
            )}
            <details>
              <summary>Simulasi edukasi · Batasan</summary>
              <p>
                Geometri 2D. AP pendek tidak mengukur VCA/HKA aktual. Kartilago,
                slope, ligamen dan defek membutuhkan evaluasi klinis.
              </p>
            </details>
          </section>
          {p.confirmed && tab !== "Setup" && (
            <label>
              Ketebalan garis · {(p.lineWidth ?? 2).toFixed(1)} px
              <input
                type="range"
                aria-label="Ketebalan garis"
                min={0.5}
                max={6}
                step={0.5}
                value={p.lineWidth ?? 2}
                onChange={(e) => patch({ lineWidth: Number(e.target.value) })}
              />
            </label>
          )}
          {p.confirmed && tab !== "Setup" && (
            <label>
              Angka di kanvas
              <input
                type="checkbox"
                checked={!p.hideSummary}
                onChange={() => patch({ hideSummary: !p.hideSummary })}
              />
            </label>
          )}
          {p.confirmed &&
            !p.needsReview &&
            tab !== "Setup" &&
            tab !== "Result" && (
              <footer>
                <Readings plan={p} data={data} side={sideCode} scale={scale} />
              </footer>
            )}
          {p.needsReview && tab === "Anatomy" && (
            <small>
              Contoh · aLDFA {fmt(result("femur")?.actual)}° · aMPTA{" "}
              {fmt(result("tibia")?.actual)}°
            </small>
          )}
          <nav aria-label="Navigasi reseksi" className={styles.boneActions}>
            <button type="button" onClick={undo} title="Batalkan perubahan">
              ↶
            </button>
            <button type="button" onClick={redo} title="Ulangi perubahan">
              ↷
            </button>
            {step > 0 && (
              <button type="button" onClick={() => setTab(sequence[step - 1])}>
                ←
              </button>
            )}
            <button type="button" {...primary}>
              {primary.children}
            </button>
          </nav>
        </>
      )}
    </aside>
  );
}
export function useBonePointer({
  boneOpen,
  bonePlan,
  boneScale,
  boneTab,
  saveBone,
  setHistoryPaused,
  screenToImagePoint,
  imageToScreenPoint,
}) {
  const boneDrag = useRef(null);
  const bonePointer = (event, phase) => {
    const drag = boneDrag.current;
    if (drag && phase === "end" && event.pointerId === drag.id) {
      boneDrag.current = null;
      setHistoryPaused(false);
      return true;
    }
    if (drag && drag.id !== event.pointerId) return true;
    if (
      phase === "end" ||
      !boneOpen ||
      !bonePlan ||
      (!drag && phase !== "start")
    )
      return false;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const point = screenToImagePoint(x, y);
    if (phase === "start") {
      if (!event.isPrimary || event.button !== 0) return false;
      const hit = pickBoneHandle(
        boneOverlay(
          null,
          bonePlan,
          boneScale,
          imageToScreenPoint,
          boneTab,
          undefined,
          {
            w: rect.width,
            h: rect.height,
          },
        ),
        { x, y },
        event.pointerType === "touch",
      );
      if (!hit) return false;
      event.currentTarget.setPointerCapture(event.pointerId);
      setHistoryPaused(true);
      boneDrag.current = {
        ...hit,
        id: event.pointerId,
        point,
        start: bonePlan[hit.name],
      };
    } else if (phase === "move" && drag) {
      saveBone({
        ...bonePlan,
        [drag.name]: moveHandle(
          drag.start,
          drag.key,
          sub(point, drag.point),
          drag.normal,
          drag,
        ),
      });
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  return { bonePointer, boneDrag };
}

import { useState } from "react";
import {
  bones,
  dot, sub,
  fmt,
  comparison,
  deviationText as direction,
  deviationWord,
  guideStatus,
  modes,
  notice,
  positionMode,
  positions,
  saveComparison,
  startMode,
  summary,
} from "../../lib/hka/boneResection.mjs";
import { resectionColors } from "../../lib/coronalPlanner/geometry";
import { slotColors } from "../../lib/hka/boneOverlay.mjs";
import styles from "./PlanningWorkspace.module.css";

// Table cells stack the word under the number so a narrow column still reads;
// prose uses the single-line deviationText from the geometry module.
function deviation(n, f) {
  if (!Number.isFinite(n)) return "—";
  return (
    <>
      {fmt(Math.abs(n))}°<small>{deviationWord(n, f)}</small>
    </>
  );
}
function SignedInput({ label, value, change }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        defaultValue={+value.toFixed(4)}
        key={value}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.target.blur();
        }}
        onBlur={(e) => {
          const v = e.target.valueAsNumber;
          if (Number.isFinite(v) && v !== +value.toFixed(4)) change(v);
          else e.target.value = +value.toFixed(4);
        }}
      />
    </label>
  );
}
export function Redistribution({ plan, patch, data, scale }) {
  const { config: c, manual: m, angles: a } = data;
  const fixed = c.mode === "fixed-transfer",
    active = c.mode !== "off";
  const set = (x) => patch({ angularRedistribution: { ...c, ...x } });
  const mode = (k) =>
    patch({
      angularRedistribution: startMode(k, m),
      dimensions: "manual",
      showCandidate: true,
    });
  const change = (v) =>
    set(fixed ? { deltaDeg: v } : { targetTibialVarusDeg: v });
  return (
    <details className={styles.redistribute}>
      <summary>Redistribusi sudut · Eksperimental</summary>
      <p>
        Kandidat lokal · F = 90° − aLDFA, T = 90° − aMPTA.
      </p>
      <p>
        AP lokal · F {direction(m.femur ? 90 - m.femur.actual : null, true)} · T{" "}
        {direction(m.tibia ? 90 - m.tibia.actual : null, false)}
      </p>
      <div data-modes="">
        {Object.keys(modes).map((k, i) => (
          <button
            type="button"
            key={k}
            aria-pressed={c.mode === k}
            disabled={i > 0 && (!m.femur || !m.tibia)}
            onClick={() => {
              if (c.mode !== k) mode(k);
            }}
          >
            {["Nonaktif", "Transfer", "Target sisa"][i]}
          </button>
        ))}
      </div>
      {active && (
        <>
          <p>
            {fixed
              ? "Transfer +: T turun, F naik."
              : "Target T · F independen atau transfer 1:1."}
          </p>
          {fixed && (
            <input
              aria-label="Geser sudut transfer"
              type="range"
              min={Math.min(-15, c.deltaDeg)}
              max={Math.max(15, c.deltaDeg)}
              step=".1"
              value={c.deltaDeg}
              onChange={(e) => change(+e.target.value)}
            />
          )}
          <SignedInput
            label={fixed ? "Sudut transfer (°)" : "Target varus sisa (°)"}
            value={fixed ? c.deltaDeg : c.targetTibialVarusDeg}
            change={change}
          />
          <div>
            {[0, 3].map((n) => (
              <button key={n} onClick={() => change(n)}>
                Contoh {n}°
              </button>
            ))}
          </div>
          {!fixed && (
            <>
              <label>
                Transfer 1:1 ke femur
                <input
                  type="checkbox"
                  checked={c.transferToFemur}
                  onChange={() => set({ transferToFemur: !c.transferToFemur })}
                />
              </label>
              {!c.transferToFemur && (
                <SignedInput
                  label="F independen (°)"
                  value={c.independentFemoralDeg}
                  change={(independentFemoralDeg) =>
                    set({ independentFemoralDeg })
                  }
                />
              )}
            </>
          )}
          {a && (
            <>
              <p>
                T awal {fmt(a.T)}° − sisa {fmt(a.tibia)}° = perubahan{" "}
                {fmt(a.delta, true)}°
              </p>
              <p>
                Tibia · {direction(a.T, false)} → {direction(a.tibia, false)}
                <br />
                Femur · {direction(a.F, true)} → {direction(a.femur, true)}
              </p>
              <label>
                Garis ungu putus-putus
                <input
                  type="checkbox"
                  checked={plan.showCandidate !== false}
                  onChange={(e) =>
                    patch({
                      showCandidate: e.target.checked,
                      dimensions: "manual",
                    })
                  }
                />
              </label>
              <label>
                Panah jarak
                <select
                  value={plan.dimensions || "manual"}
                  onChange={(e) => patch({ dimensions: e.target.value })}
                >
                  <option value="manual">Manual</option>
                  <option
                    value="candidate"
                    disabled={
                      plan.showCandidate === false ||
                      !data.candidate.femur ||
                      !data.candidate.tibia
                    }
                  >
                    Kandidat
                  </option>
                </select>
              </label>
              <Compare plan={plan} patch={patch} scale={scale} candidate />
            </>
          )}
          <button onClick={() => mode("off")}>Reset kandidat</button>
        </>
      )}
    </details>
  );
}
export function Compare({ plan, patch, scale, candidate = false }) {
  const [slot, setSlot] = useState("A");
  const snap = saveComparison(plan, scale, candidate);
  return (
    <div className={styles.compareBone}>
      <select
        aria-label="Slot pembanding"
        value={slot}
        onChange={(e) => setSlot(e.target.value)}
      >
        {Object.keys(slotColors).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <button
        disabled={!snap}
        onClick={() =>
          patch({
            compare: true,
            scenarios: { ...plan.scenarios, [slot]: snap },
          })
        }
      >
        {plan.scenarios[slot] ? "Ganti" : "Simpan"} {slot} ·{" "}
        {candidate ? "Kandidat" : "Manual"}
      </button>
    </div>
  );
}
export function ComparisonList({ plan, scale }) {
  return Object.keys(plan.scenarios).map((slot) => {
    const rows = comparison(plan, slot, scale);
    const saved = plan.scenarios[slot];
    return (
      <article key={slot}>
        <strong style={{ color: slotColors[slot] }}>
          {slot} · {modes[saved.config?.mode || "off"]} · AP lokal
        </strong>
        {bones.map((n) => (
          <p key={n}>
            {summary(n, rows[n])} · pemandu {fmt(rows[n]?.guide)}°
          </p>
        ))}
      </article>
    );
  });
}
function differences(data) {
  const { manual: m, candidate: c } = data;
  const pair = (a, b) =>
    Number.isFinite(a) && Number.isFinite(b) ? [a + b, a - b] : [null, null];
  const measured = pair(90 - m.femur?.actual, 90 - m.tibia?.actual);
  const manual = pair(90 - m.femur?.target, 90 - m.tibia?.target);
  const candidate = pair(90 - c.femur?.target, 90 - c.tibia?.target);
  return [
    [
      "F + T",
      "Jumlah kemiringan lokal femur dan tibia. Mode transfer tidak mengubah angka ini.",
    ],
    [
      "F − T",
      "Selisih arah femur terhadap tibia. Inilah yang bergeser saat sudut dipindahkan.",
    ],
  ].map(([label, hint], i) => ({
    label,
    hint,
    values: [measured[i], manual[i], candidate[i]],
    cell: (v) => fmt(v, true),
  }));
}
export function Readings({ plan, data, side, scale, full = false }) {
  const { manual: m, candidate: c, angles: a, config } = data;
  const active = config.mode !== "off";
  const angleRows = [],
    distances = [];
  for (const n of bones) {
    const f = n === "femur",
      r = m[n],
      q = c[n],
      code = f ? "F" : "T";
    angleRows.push({
      label: f ? "aLDFA" : "aMPTA",
      hint: f
        ? "Sudut anatomis femur distal terhadap sumbu batang femur."
        : "Sudut anatomis tibia proksimal terhadap sumbu batang tibia.",
      values: [r?.actual, r?.target, q?.target],
      cell: (v) => fmt(v),
    });
    if (full)
      angleRows.push(
        {
          label: code + " kemiringan",
          hint:
            "90° dikurangi sudut anatomis, ditulis beserta arahnya. " +
            (f
              ? "Nilai positif femur berarti valgus."
              : "Nilai positif tibia berarti varus."),
          values: [r && 90 - r.actual, r && 90 - r.target, q && 90 - q.target],
          cell: (v) => deviation(v, f),
        },
        {
          label: code + " setelan pemandu",
          hint: "Setelan alat hasil simulasi, bukan VCA aktual pasien.",
          values: [null, r?.guide, q?.guide],
          cell: (v) => fmt(v, true),
        },
        {
          label: code + " Δ sudut",
          hint: "Target dikurangi sudut awal: seberapa jauh arah potongan bergeser.",
          values: [null, r?.change, q?.change],
          cell: (v) => fmt(v, true),
        },
      );
    for (const key of ["m", "l", ...(full ? ["diff"] : [])]) {
      const u = r?.[key],
        v = q?.[key],
        side = key === "m" ? "medial" : "lateral";
      distances.push({
        label: code + " " + (key === "diff" ? "M − L" : key.toUpperCase()),
        hint:
          key === "diff"
            ? "Jarak medial dikurangi lateral. Positif berarti sisi medial lebih tebal."
            : "Jarak tegak lurus dari titik " +
              side +
              " ke bidang potong " +
              n +
              ".",
        values: [u, v, u != null && v != null ? v - u : null],
        // A negative reading is the headline, so flag it on the number itself.
        cell: (value, i) =>
          key !== "diff" && i < 2 && value < 0 ? (
            <span title={"Bidang potong belum mencapai titik " + side + "."}>
              {fmt(value)} ⚠
            </span>
          ) : (
            fmt(value, i === 2)
          ),
      });
    }
  }
  const manualHint = "Hasil pemandu yang Anda atur sendiri.";
  const candidateHint = "Hasil hipotetis dari redistribusi sudut.";
  function table(rows, mm = false) {
    const heads = mm
      ? [
          [
            "mm",
            "Jarak reseksi tegak lurus dari titik M dan L ke bidang potong.",
          ],
          ["Manual", manualHint],
          ...(active
            ? [
                ["Kandidat", candidateHint],
                ["Selisih", "Kandidat dikurangi manual."],
              ]
            : []),
        ]
      : [
          ["°", "Sudut bidang koronal terhadap sumbu anatomi lokal."],
          ["Awal", "Hasil pengukuran titik anatomi, sebelum simulasi."],
          ["Manual", manualHint],
          ...(active ? [["Kandidat", candidateHint]] : []),
        ];
    return (
      <table>
        <thead>
          <tr>
            {heads.map(([t, hint]) => (
              <th key={t} title={hint}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, hint, values, cell }) => (
            <tr key={label}>
              <th title={hint}>{label}</th>
              {values.slice(0, active ? 3 : mm ? 1 : 2).map((v, i) => (
                <td key={i}>{cell(v, i)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const calibrated=Number.isFinite(scale)&&scale>0;
  const useCandidate=active&&plan.dimensions==="candidate"&&plan.showCandidate!==false;
  const value=(bone,q,key)=>{
    if(!q)return null;
    return calibrated?q[key]:dot(sub(q.origin,plan[bone][key]),q.normal);
  };
  const depthCell=(n)=>Number.isFinite(n)?<span className={n<0?"text-rose-500":""}>{fmt(n)}{n<0?" ⚠":""}</span>:"—";
  return (
    <section className={styles.boneReadings}>
      <b>{useCandidate?"Kandidat":"Manual"} · {side} · {calibrated?"mm":"px"}</b>
      <table className={styles.boneCoreTable} aria-label="Hasil reseksi inti">
        <thead><tr><th>Tulang</th><th>Awal</th><th>Target</th><th>M</th><th>LAT</th></tr></thead>
        <tbody>{bones.map(bone=>{
          const r=m[bone],q=useCandidate?c[bone]:r;
          return <tr key={bone}>
            <th scope="row" style={{color:resectionColors[bone]}}>{bone==="femur"?"Femur":"Tibia"}<small>{bone==="femur"?"aLDFA":"aMPTA"}</small></th>
            <td>{fmt(r?.actual)}°</td><td>{fmt(q?.target)}°</td>
            <td>{depthCell(value(bone,q,"m"))}</td><td>{depthCell(value(bone,q,"l"))}</td>
          </tr>;
        })}</tbody>
      </table>
      {!calibrated && <small>Pratinjau px · kalibrasi untuk mm.</small>}
      {data.warnings.length>0 && <p role="alert">{data.warnings[0]}{data.warnings.length>1?" · "+(data.warnings.length-1)+" lainnya":""}</p>}
      <details>
        <summary>Rincian & perbandingan</summary>
        {table([...angleRows, ...(full ? differences(data) : [])])}
        {calibrated ? table(distances, true) : <p>Kalibrasi diperlukan untuk jarak mm.</p>}
        {a && <p>Tibia tersisa {direction(a.tibia,false)} · transfer {fmt(a.delta,true)}°</p>}
        {data.warnings.slice(1).map(t=><p key={t} role="alert">{t}</p>)}
        {(data.advice||[]).map(a=><p key={a.text} className={styles.boneAdvice}>{a.text}<small>{a.sourceUrl?<a href={a.sourceUrl} target="_blank" rel="noreferrer">{a.source} ↗</a>:a.source}</small></p>)}
        {full && bones.map(n=><p key={n}><b>{n} · {positions[positionMode(plan[n])]} · {plan[n].ref.toUpperCase()}</b><br/>Manual · {guideStatus(plan,n,m[n])}{active&&<><br/>Kandidat · {guideStatus(plan,n,c[n])}</>}</p>)}
        {active && <small>{notice}</small>}
      </details>
    </section>
  );
}
export function OutputActions({ data, saveLocal, png }) {
  const [message, set] = useState("");
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "zakzav-reseksi-v4.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <>
      <div>
        <button onClick={saveLocal}>Simpan proyek</button>
        <button onClick={png}>Ekspor PNG</button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(data.summary);
              set("Ringkasan disalin.");
            } catch {
              set("Akses salin ditolak. Gunakan ekspor JSON.");
            }
          }}
        >
          Salin ringkasan
        </button>
        <button onClick={download}>Ekspor JSON</button>
      </div>
      <small role="status">{message}</small>
    </>
  );
}

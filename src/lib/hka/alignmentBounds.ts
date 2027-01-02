// Published coronal boundaries, kept as data so a number never travels without
// the frame it was measured in. None of these is an automatic target: they are
// comparison points for an educational simulation.
//
// Frames matter here. Tibial mechanical and anatomical axes are normally
// coincident, so a tibial boundary published against the mechanical axis
// transfers to this local anatomical measurement. The femoral axes differ by
// the FMAA (about 6 deg), so femoral MECHANICAL boundaries are deliberately
// NOT applied to the local femoral measurement anywhere in this file.

export const personaTechnique = {
  id: "zimmer-persona-primary",
  manufacturer: "Zimmer Biomet",
  system: "Persona Primary Knee",
  source: "Persona The Personalized Knee Surgical Technique",
  url: "https://www.zimmerbiomet.com/content/dam/zimmer-biomet-OUS-Surg-techniques/knee/persona-knee-surgical-technique.pdf",
  instrument: {
    name: "Persona surgical technique reference",
    valgus: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    distal: [8, 9, 10, 11, 12, 13, 14],
    stylus: [2, 10],
  },
  defaultDepth: 10,
} as const;

export const alignmentLiterature = {
  radiographic: {
    title: "Radiological assessment of lower limb alignment (2021)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8246117/",
  },
  vca: {
    title: "Distal femoral valgus resection angle in conventional TKA (2023)",
    url: "https://pubmed.ncbi.nlm.nih.gov/37168584/",
  },
  rbCpak: {
    title: "Restriction boundary-based CPAK classification (2024)",
    url: "https://pubmed.ncbi.nlm.nih.gov/39583347/",
  },
  caliper: {
    title: "Caliper-based restricted kinematic alignment TKA (2024)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10882637/",
  },
  tibialFailure: {
    title: "Tibial component failure mechanisms in TKA (2004)",
    url: "https://pubmed.ncbi.nlm.nih.gov/15534515/",
  },
} as const;

export type AdviceBone = "femur" | "tibia" | "scenario";
export interface Advice {
  bone: AdviceBone;
  text: string;
  source: string;
  sourceUrl?: string;
}

// Signed local deviations: positive femur = valgus, positive tibia = varus.
export const tibialVarusLimits = [
  {
    deg: 6,
    source: "Rb-CPAK (2024): MPTA 0–6° varus",
    sourceUrl: alignmentLiterature.rbCpak.url,
  },
  {
    deg: 5.5,
    source: "Caliper rKA (2024): batas teknik sekitar 5–6°",
    sourceUrl: alignmentLiterature.caliper.url,
  },
  {
    deg: 3,
    source:
      "Berend et al. (2004): >3° varus terkait kolaps medial pada komponen yang diteliti",
    sourceUrl: alignmentLiterature.tibialFailure.url,
  },
] as const;

// Range of the femoral valgus cut angle normally dialled on an IM guide.
export const femoralCutRange = { min: 5, max: 7 } as const;
export const normalALDFA = { min: 79, max: 83 } as const;
export const normalAMPTA = { min: 85, max: 90 } as const;

const fmt1 = (n: number) => n.toFixed(1);

// A cut that is about to be created, checked against the published bands.
function cutAdvice(
  bone: AdviceBone,
  deviation: number,
  kind: string,
): Advice[] {
  if (!Number.isFinite(deviation)) return [];
  const out: Advice[] = [];
  if (bone === "tibia") {
    // Limits run widest first, so the first hit is the widest band exceeded —
    // saying "past 6" already implies 5.5 and 3 are past too.
    const hit = tibialVarusLimits.find((b) => deviation > b.deg);
    if (hit)
      out.push({
        bone,
        text: `${kind}: varus tibia ${fmt1(deviation)}° melewati ${fmt1(hit.deg)}°.`,
        source: hit.source,
        sourceUrl: hit.sourceUrl,
      });
    if (deviation < 0)
      out.push({
        bone,
        text: `${kind}: potongan tibia miring valgus ${fmt1(-deviation)}°.`,
        source: "Rentang MPTA dalam studi Rb-CPAK (2024)",
        sourceUrl: alignmentLiterature.rbCpak.url,
      });
  } else if (bone === "femur" && deviation > femoralCutRange.max)
    out.push({
      bone,
      text: `${kind}: valgus femur ${fmt1(deviation)}° di atas rentang lazim ${femoralCutRange.min}–${femoralCutRange.max}°.`,
      source:
        "Studi DFVA (2023): rentang konvensional 5–7°, VCA bervariasi antar pasien",
      sourceUrl: alignmentLiterature.vca.url,
    });
  return out;
}

export interface AdviseInput {
  long: boolean;
  measuredTibia: number | null;
  manual: { femur: number | null; tibia: number | null };
  candidate: { femur: number | null; tibia: number | null };
  transferDelta: number | null;
}

export function advise(input: AdviseInput): Advice[] {
  const out: Advice[] = [];
  const T = input.measuredTibia,
    delta = input.transferDelta;

  // The headline guard. Moving varus off the tibia onto the femur only makes
  // sense while the tibia actually carries varus. On a valgus-inclined tibia a
  // positive transfer drives BOTH bones further into valgus.
  if (T != null && delta != null && Number.isFinite(T) && delta > 0) {
    if (T <= 0)
      out.push({
        bone: "scenario",
        text: `Garis sendi tibia sudah miring valgus (${fmt1(-T)}°). Transfer positif menggeser femur dan tibia sama-sama ke valgus.`,
        source:
          "Simulasi aritmetis lokal; evaluasi sumbu mekanis dengan Long Leg",
        sourceUrl: alignmentLiterature.radiographic.url,
      });
    else if (T - delta < 0)
      out.push({
        bone: "scenario",
        text: `Transfer ${fmt1(delta)}° melampaui varus tibia ${fmt1(T)}° dan membalikkannya menjadi valgus.`,
        source: "Rentang MPTA dalam studi Rb-CPAK (2024)",
        sourceUrl: alignmentLiterature.rbCpak.url,
      });
  }

  for (const [kind, plan] of [
    ["Manual", input.manual],
    ["Kandidat", input.candidate],
  ] as const)
    for (const bone of ["femur", "tibia"] as const)
      if (plan[bone] != null)
        out.push(...cutAdvice(bone, plan[bone] as number, kind));

  if (out.length && !input.long)
    out.push({
      bone: "scenario",
      text: "Pita di atas diterbitkan dalam kerangka mekanis.",
      source: "AP pendek: penilaian mekanis memerlukan Long Leg",
      sourceUrl: alignmentLiterature.radiographic.url,
    });
  return out;
}

// ---------------------------------------------------------------------------
// VCA from a knee-only AP
//
// mLDFA = aLDFA + VCA, because the mechanical axis sits VCA degrees valgus of
// the anatomical axis. A knee AP yields aLDFA but never mLDFA, so the identity
// has two unknowns. Assuming a population-normal mLDFA closes it:
//
//     VCA = assumedMLDFA - aLDFA        (= F - 3 when the assumption is 87)
//
// This is an ASSUMPTION, not a measurement. The error equals however far this
// patient's real mLDFA sits from the assumed value, so the estimate carries
// the stated mLDFA reference range. At aLDFA 81°, the simulated offset is 6°.
//
// It cannot be derived by moving angles between the tibia and the femur: no
// amount of arithmetic inside the knee introduces the hip centre.

export const assumedMLDFA = 87;
// Radiological assessment of lower limb alignment (2021), standard mLDFA 87 ± 3°.
// This is the reference range assumption, not a patient-specific confidence interval.
export const mldfaSpread = 3;

export interface VCAEstimate {
  deg: number;
  assumed: number;
  spread: number;
  provenance: "assumed-mldfa";
}

export function estimateVCA(
  aLDFA: number | null,
  assumed: number = assumedMLDFA,
): VCAEstimate | null {
  if (aLDFA == null || !Number.isFinite(aLDFA) || !Number.isFinite(assumed))
    return null;
  const deg = assumed - aLDFA;
  // Outside this the input is not a distal femoral joint angle at all.
  if (Math.abs(deg) > 45) return null;
  return { deg, assumed, spread: mldfaSpread, provenance: "assumed-mldfa" };
}

// With a hip centre the angle is measured, and the assumption can be scored.
export function scoreVCA(
  estimate: VCAEstimate | null,
  measured: number | null,
) {
  if (!estimate || measured == null || !Number.isFinite(measured)) return null;
  return {
    measured,
    estimated: estimate.deg,
    error: estimate.deg - measured,
    // The assumption the estimate was really making, now checkable.
    impliedMLDFA: estimate.assumed - estimate.deg + measured,
  };
}

// ---------------------------------------------------------------------------
// Planning against a mechanical target
//
// offset = mechanical joint angle - anatomical joint angle. For the femur that
// offset IS the VCA. Once it exists, a target stated in the mechanical frame
// converts into a cut orientation relative to the anatomical axis:
//
//     cut deviation from the anatomical axis = 90 - targetMechanical + offset
//
// At target 90 (cut perpendicular to the mechanical axis) this reduces to the
// offset itself, which is the classical "dial the VCA on the IM guide".
//
// The offset is measured only when a hip or ankle centre is present. Otherwise
// it is assumed, and the source travels with the number so an assumption is
// never mistaken for a measurement.

export type OffsetSource =
  | "measured"
  | "assumed-mldfa"
  | "assumed-manual"
  | "assumed-coincident";

export interface AxisOffset {
  deg: number;
  source: OffsetSource;
}

export interface OffsetInput {
  anatomicalAngle: number | null;
  mechanicalAngle?: number | null;
  manualOffset?: number | null;
}

export function resolveOffset(
  bone: "femur" | "tibia",
  input: OffsetInput,
): AxisOffset | null {
  const { anatomicalAngle: a, mechanicalAngle: m, manualOffset } = input;
  if (a == null || !Number.isFinite(a)) return null;
  if (m != null && Number.isFinite(m))
    return { deg: m - a, source: "measured" };
  if (manualOffset != null && Number.isFinite(manualOffset))
    return { deg: manualOffset, source: "assumed-manual" };
  if (bone === "femur") {
    const vca = estimateVCA(a);
    return vca && { deg: vca.deg, source: "assumed-mldfa" };
  }
  // Tibial mechanical and anatomical axes normally coincide. Still an
  // assumption, and wrong in tibial shaft deformity.
  return { deg: 0, source: "assumed-coincident" };
}

export interface MechanicalPlan {
  guideDeg: number;
  cutDeviationDeg: number;
  targetMechanicalDeg: number;
  offset: AxisOffset;
}

// `discrepancy` is the signed tilt of the guide rod off the anatomical axis;
// the dial reads relative to the rod, so it is subtracted last.
export function mechanicalGuide(
  targetMechanicalDeg: number,
  offset: AxisOffset | null,
  discrepancy: number = 0,
): MechanicalPlan | null {
  if (
    !offset ||
    !Number.isFinite(targetMechanicalDeg) ||
    !Number.isFinite(offset.deg) ||
    !Number.isFinite(discrepancy) ||
    targetMechanicalDeg < 45 ||
    targetMechanicalDeg > 135
  )
    return null;
  const cutDeviationDeg = 90 - targetMechanicalDeg + offset.deg;
  const guideDeg = cutDeviationDeg - discrepancy;
  if (Math.abs(cutDeviationDeg) > 45 || Math.abs(guideDeg) > 45) return null;
  return { guideDeg, cutDeviationDeg, targetMechanicalDeg, offset };
}

// ---------------------------------------------------------------------------
// CPAK phenotype, with the joint line convergence angle kept in
//
// CPAK (MacDessi) is a classification, not a technique: aHKA says where the
// limb sits, JLO says how the joint line is tilted.
//
//     aHKA = mMPTA - mLDFA          JLO = mMPTA + mLDFA
//
// Both are read off the bony joint lines, which silently assumes the two lines
// are parallel. They are not: the gap between them is the JLCA, and it carries
// the soft-tissue share of the deformity.
//
//     mHKA = aHKA - JLCA
//
// Ignoring that term misplaces close to half of knees (reported CPAK phenotype
// concordance 51.7%), so JLCA is taken here whenever it is known. The gap
// between aHKA and mHKA is the part no bone cut can reach.

export const cpakNeutral = { hka: 2, jloLow: 177, jloHigh: 183 } as const;
/** Above this the deformity is not mostly bony. */
export const jlcaAttention = 3;

export type CpakAlignment = "varus" | "neutral" | "valgus";
export type CpakObliquity = "apex-distal" | "neutral" | "apex-proximal";

export interface Cpak {
  aHKA: number;
  jlo: number;
  jlca: number | null;
  /** Standing alignment once the soft-tissue share is added back. */
  mHKA: number | null;
  /** aHKA - mHKA: the share a bone cut cannot reach. Null without JLCA. */
  softTissueDeg: number | null;
  alignment: CpakAlignment;
  obliquity: CpakObliquity;
  /** 1-9, the MacDessi grid. Type V is neutral on both axes. */
  type: number;
  typeLabel: string;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];

export function cpak(
  mLDFA: number | null,
  mMPTA: number | null,
  jlca: number | null = null,
): Cpak | null {
  if (
    mLDFA == null ||
    mMPTA == null ||
    !Number.isFinite(mLDFA) ||
    !Number.isFinite(mMPTA)
  )
    return null;
  const aHKA = mMPTA - mLDFA;
  const jlo = mMPTA + mLDFA;
  const known = jlca != null && Number.isFinite(jlca);
  const mHKA = known ? aHKA - jlca : null;
  // Classify on the standing value when it is available: that is the one the
  // patient actually walks on.
  const forType = mHKA ?? aHKA;
  const alignment: CpakAlignment =
    forType < -cpakNeutral.hka
      ? "varus"
      : forType > cpakNeutral.hka
        ? "valgus"
        : "neutral";
  const obliquity: CpakObliquity =
    jlo < cpakNeutral.jloLow
      ? "apex-distal"
      : jlo > cpakNeutral.jloHigh
        ? "apex-proximal"
        : "neutral";
  const row = { "apex-distal": 0, neutral: 1, "apex-proximal": 2 }[obliquity];
  const column = { varus: 0, neutral: 1, valgus: 2 }[alignment];
  const type = row * 3 + column + 1;
  return {
    aHKA,
    jlo,
    jlca: known ? jlca : null,
    mHKA,
    softTissueDeg: known ? jlca : null,
    alignment,
    obliquity,
    type,
    typeLabel: ROMAN[type - 1],
  };
}

// ---------------------------------------------------------------------------
// Redistribution with its working shown
//
// The arithmetic is three lines; the part worth carrying is why one shape
// suits a knee and the other does not. Both are returned together so the UI
// never has to restate the reasoning and drift from it.

import type { RedistributionConfig } from "./angularRedistribution.ts";
import { redistribute } from "./angularRedistribution.ts";

export interface RedistributionPlan {
  mode: string;
  deltaDeg: number;
  femur: { before: number; after: number };
  tibia: { before: number; after: number };
  /** Guide readings, rod tilt already taken out. */
  guide: { femur: number; tibia: number };
  cpakBefore: Cpak | null;
  cpakAfter: Cpak | null;
  /** How the numbers were reached, in order. */
  steps: string[];
  /** Why this shape does or does not suit this knee. */
  rationale: { level: "good" | "caution"; text: string }[];
}

const d1 = (n: number) => n.toFixed(1);
const sign1 = (n: number) => (n > 0 ? "+" : "") + n.toFixed(1);

export function redistributionPlan(
  femoralDeviation: number,
  tibialDeviation: number,
  config: RedistributionConfig,
  context: {
    vca?: number | null;
    jlca?: number | null;
    femoralRodTilt?: number;
    tibialRodTilt?: number;
  } = {},
): RedistributionPlan | null {
  const r = redistribute(femoralDeviation, tibialDeviation, config);
  if (!r) return null;
  const { vca = null, jlca = null } = context;
  const fTilt = context.femoralRodTilt ?? 0;
  const tTilt = context.tibialRodTilt ?? 0;
  // The anatomical pair only reaches CPAK once the femoral offset is known.
  const toCpak = (F: number, T: number) =>
    vca == null || !Number.isFinite(vca)
      ? null
      : cpak(90 - F + vca, 90 - T, jlca);
  const cpakBefore = toCpak(femoralDeviation, tibialDeviation);
  const cpakAfter = toCpak(r.femur, r.tibia);
  const holdsJlo = config.mode === "fixed-transfer";
  const steps = [
    `Terukur · F ${d1(femoralDeviation)}° · T ${d1(tibialDeviation)}°`,
    holdsJlo
      ? `Pindahkan ${d1(r.delta)}° dari tibia ke femur · T − ${d1(r.delta)}° , F + ${d1(r.delta)}°`
      : `Kurangi keduanya ${d1(r.delta)}° · T − ${d1(r.delta)}° , F − ${d1(r.delta)}°`,
    `Kandidat · F ${d1(r.femur)}° · T ${d1(r.tibia)}°`,
    `Pemandu = kandidat − simpangan batang · femur ${d1(r.femur)} − ${d1(fTilt)} = ${sign1(r.femur - fTilt)}° · tibia ${sign1(r.tibia - tTilt)}°`,
  ];
  const rationale: RedistributionPlan["rationale"] = [
    {
      level: "good",
      text: holdsJlo
        ? `Perubahan berlawanan arah: F + T tetap ${d1(r.sum)}°, jadi JLO tidak bergeser dan aHKA berubah ${sign1(2 * r.delta)}°.`
        : `Perubahan searah: F − T tetap ${d1(r.difference)}°, jadi aHKA dipertahankan dan JLO bergeser ${sign1(2 * r.delta)}°.`,
    },
  ];
  if (cpakBefore && cpakAfter) {
    const jloWrong = cpakBefore.obliquity !== "neutral";
    const hkaWrong = cpakBefore.alignment !== "neutral";
    rationale.push({
      level:
        (holdsJlo && hkaWrong && !jloWrong) || (!holdsJlo && jloWrong)
          ? "good"
          : "caution",
      text: holdsJlo
        ? jloWrong
          ? `JLO awal ${d1(cpakBefore.jlo)}° (${cpakBefore.obliquity}) dan mode ini menahannya, jadi obliquity tidak membaik.`
          : `JLO awal sudah netral, jadi menahannya tepat di sini.`
        : hkaWrong
          ? `aHKA awal ${d1(cpakBefore.aHKA)}° (${cpakBefore.alignment}) dan mode ini menahannya, jadi alignment tidak membaik.`
          : `aHKA awal sudah netral, jadi menahannya tepat di sini.`,
    });
    rationale.push({
      level: cpakAfter.type === cpakBefore.type ? "caution" : "good",
      text: `CPAK tipe ${cpakBefore.typeLabel} → ${cpakAfter.typeLabel}.`,
    });
  } else
    rationale.push({
      level: "caution",
      text: "VCA belum diketahui, jadi dampaknya pada CPAK tidak dapat dihitung.",
    });
  // The boundary bands already know the rest.
  rationale.push(
    ...advise({
      long: false,
      measuredTibia: tibialDeviation,
      manual: { femur: null, tibia: null },
      candidate: { femur: r.femur, tibia: r.tibia },
      transferDelta: holdsJlo ? r.delta : null,
    }).map((a) => ({
      level: "caution" as const,
      text: `${a.text} (${a.source})`,
    })),
  );
  return {
    mode: config.mode,
    deltaDeg: r.delta,
    femur: { before: femoralDeviation, after: r.femur },
    tibia: { before: tibialDeviation, after: r.tibia },
    guide: { femur: r.femur - fTilt, tibia: r.tibia - tTilt },
    cpakBefore,
    cpakAfter,
    steps,
    rationale,
  };
}

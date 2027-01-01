export type RedistributionConfig =
  | { mode: "off" }
  // Equal and opposite: holds F + T, so JLO stays and aHKA moves by 2 delta.
  | { mode: "fixed-transfer"; deltaDeg: number }
  // Equal and same direction: holds F - T, so aHKA stays and JLO normalises.
  // This is the published JLO-KA shape (femoral valgus and tibial varus both
  // reduced), not a transfer between the bones.
  | { mode: "jlo-normalise"; deltaDeg: number }
  | {
      mode: "residual-tibial-target";
      targetTibialVarusDeg: number;
      transferToFemur: boolean;
      independentFemoralDeg: number;
    };

export function redistribute(
  F: number,
  T: number,
  config?: RedistributionConfig,
) {
  if (!config || config.mode === "off" || ![F, T].every(Number.isFinite))
    return null;
  const fixed = config.mode === "fixed-transfer";
  const jlo = config.mode === "jlo-normalise";
  const delta =
    fixed || jlo ? config.deltaDeg : T - config.targetTibialVarusDeg;
  // Both transfer shapes take the same amount off the tibia; only the femur
  // differs in direction.
  const tibia = fixed || jlo ? T - delta : config.targetTibialVarusDeg;
  const femur = jlo
    ? F - delta
    : fixed || config.transferToFemur === true
      ? F + delta
      : config.independentFemoralDeg;
  if (
    ![delta, tibia, femur].every(Number.isFinite) ||
    Math.max(Math.abs(femur), Math.abs(tibia)) >= 90
  )
    return null;
  return {
    F,
    T,
    delta,
    femur,
    tibia,
    aLDFA: 90 - femur,
    aMPTA: 90 - tibia,
    originalSum: F + T,
    sum: femur + tibia,
    originalDifference: F - T,
    difference: femur - tibia,
    referenceFrame: "local-anatomical",
    validationStatus: "experimental",
  };
}
export function mechanicalComparison(
  long: boolean,
  mMPTA: number,
  mLDFA: number,
) {
  if (
    !long ||
    ![mMPTA, mLDFA].every((n) => Number.isFinite(n) && n > 0 && n < 180)
  )
    return null;
  return { aHKA: mMPTA - mLDFA, JLO: mMPTA + mLDFA };
}

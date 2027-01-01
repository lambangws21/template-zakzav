# Zakzav — Bone Resection Planning

## Codex execution instructions
Audit the existing repository, then implement this module directly. Reuse the existing canvas, calibration, state management, design system, authentication, Knee/HKA/CPAK tools and save/export infrastructure. Do not rewrite the application. Work incrementally, run tests, lint, typecheck and production build. Do not push or deploy without approval. Report changed files, test results, limitations and unfinished work.

## Objective
Add **Knee → Bone Resection Planning** to the existing X-ray canvas. Workflow: Measure → Analyze → Simulate → Verify. Support Knee AP and eventually Long Leg AP. This is a geometric educational simulation, not validated clinical planning.

## 1. Setup
- Reuse current X-ray; allow new upload through existing workflow.
- Select R/L and image mode; confirm medial/lateral orientation independently of image flip.
- Reuse calibration; show status. Without valid calibration, show angles but suppress measured mm results.
- Store all landmarks in original image coordinates; zoom, pan and rotation must not alter measurements.

## 2. Anatomy
- Femoral and tibial anatomical axes: two independently draggable points each.
- Distal femoral and proximal tibial joint lines: independently draggable medial/lateral endpoints, whole-line translation, rotation, length adjustment, lock, visibility and undo/redo.
- Automatically draw perpendicular 90° reference for each axis.
- Compute aLDFA and aMPTA from anatomical rays using vector math, not screen-horizontal slopes.
- Local coordinate frame: transverse positive medial to lateral, longitudinal positive distal. In this frame, aLDFA and aMPTA = 90° minus the signed angle by which the joint line rises toward lateral. Verify ray definitions with tests.
- Do not distort the original radiograph when adjusting landmarks.

## 3. Femoral IM guide
- Controls: R/L, IM rod axis, entry point, valgus angle, cutting block, medial/lateral reference, depth, visibility and lock.
- Default rod follows anatomical axis; allow independent adjustment and display rod-axis discrepancy.
- Zimmer Biomet Persona adjustable valgus guide reference: 0–9°; simulation permits custom angles outside the quick presets.
- For aligned rod, target aLDFA = 90° − valgus setting. Otherwise derive target from actual rod and cut vectors.
- Orientation change = target aLDFA − actual aLDFA. Do not label this as actual VCA.
- R/L mirrors visual orientation on standard AP, not clinical angle. For left knee with medial on screen left, positive valgus cut rises toward screen right; right knee mirrors this. Confirm image orientation; do not flip source automatically.

## 4. Tibial guide
- Controls: guide axis, coronal angle, stylus reference M/L, depth, visibility and lock.
- Positive angle = varus; negative = valgus; zero = perpendicular to guide axis.
- If guide follows anatomical axis, target aMPTA = 90° − guide angle; otherwise derive from vectors.
- Zimmer Persona stylus reference: 2 mm on the defective plateau and 10 mm on the less affected plateau. Medial/lateral reference remains user-selected; custom depth is available.
- Posterior slope is sagittal; do not infer from AP.

## 5. Resection geometry
- Construct cut plane from guide orientation and selected reference landmark.
- Offset by selected depth perpendicular to cut: proximally for femur, distally for tibia.
- Compute signed perpendicular point-to-line distance for both medial and lateral landmarks, with correct bone-specific normal and calibration.
- Negative result means plane does not reach landmark; never use absolute value to conceal it.
- Render perpendicular measurement arrows, optional shaded resection area clipped to bone contour when available.
- Distinguish measured, assumed and simulated values; display one decimal, calculate at full precision.
- Do not infer cartilage thickness or ligament gaps from these distances.

## 6. UI/UX
Desktop: top bar (side, mode, calibration), left toolbar, central X-ray canvas, right configuration panel, bottom live results. Tabs: Setup / Anatomy / Cutting / Result. Collapsible femur/tibia sections.

Mobile: full canvas with collapsible bottom sheet; touch-friendly handles, pinch zoom, pointer capture where compatible, prevent drag/pan/resize conflicts and scrolling during active drag.

Default layer colors (user configurable): axis/reference cyan #38BDF8 (reference dashed), actual joint line red #EF4444, cut green #22C55E, IM rod yellow #EAB308, distances purple #A855F7. Each layer supports visibility and lock.

## 7. Results and compare
- Actual and target aLDFA/aMPTA, signed deviation from 90°, guide settings, signed orientation change, four resection distances and medial/lateral difference.
- Reset femur/tibia/all; save and export through existing infrastructure.
- Compare A/B/C scenarios (e.g. IM 3/5/7°) without changing original landmarks. Overlay cuts and compare numerical results; no automatic clinical recommendation.

## 8. Implant profiles
Zimmer Biomet Persona Primary Knee surgical technique is the reference for the instrument presets. The adjustable distal tower uses 10 mm at zero with 1 mm increments to 14 mm; optional fixed resection plates permit 8 and 9 mm. The tibial stylus uses 2 and 10 mm. These are instrument settings; digital AP geometry cannot model cartilage thickness or verify component thickness. Future joint-line restoration comparison must use verified size-specific component geometry. See [official Persona technique, pp. 6, 15–16, 52](https://www.zimmerbiomet.com/content/dam/zimmer-biomet-OUS-Surg-techniques/knee/persona-knee-surgical-technique.pdf). Existing saved plans preserve their chosen depths, including 9 mm, as user inputs.

## 9. Suggested TypeScript model
```ts
type Point = { x: number; y: number };
type Line = { start: Point; end: Point };
type Side = 'R' | 'L';
type ReferenceSide = 'medial' | 'lateral';
interface BoneResectionPlan {
  id: string;
  side: Side;
  imageMode: 'knee-ap' | 'long-leg-ap';
  imageFlipped: boolean;
  calibration: { mmPerPixel: number | null; calibrated: boolean };
  femur: { anatomicalAxis: Line; medialLandmark: Point; lateralLandmark: Point; imRodAxis: Line; imEntryPoint: Point; valgusGuideAngle: number; referenceSide: ReferenceSide; resectionDepthMm: number };
  tibia: { anatomicalAxis: Line; medialLandmark: Point; lateralLandmark: Point; guideAxis: Line; coronalGuideAngle: number; referenceSide: ReferenceSide; resectionDepthMm: number };
  implantProfileId?: string;
}
```
Adapt to existing architecture; derived values must recompute on input changes. Persist scenarios and image orientation explicitly.

## 10. Long Leg extension
Add hip/knee/ankle centers, mechanical axes, actual VCA, HKA, mLDFA, mMPTA and CPAK integration when required landmarks exist. Never present these as measured from short AP alone.

## 11. Acceptance tests
- Vector angles, perpendicular reference, signed distance, calibration, rotation/zoom invariance, mirrored R/L, reference switching, independent rod angle, negative distances and invalid/degenerate landmarks.
- A: aLDFA 85°, IM 5°, reference 9 mm → target 85°, both 9 mm.
- B: aLDFA 82.6°, IM 5°, transverse separation 65 mm, medial reference 9 mm → target 85°, change +2.4°, medial 9 mm, lateral approximately 6.3 mm.
- C: aMPTA 87.9°, guide 0°, transverse separation 70 mm, lateral reference 9 mm → target 90°, medial approximately 6.4 mm, lateral 9 mm.
- D: identical R/L configuration → mirrored visual cut, same clinical angles and named medial/lateral distances.
- E: uncalibrated image → angles available, measured mm unavailable.
- F: independently adjust IM rod axis → cut and target recompute, anatomical measurement unchanged.
- Test mobile drag, undo/redo, save/load, export and existing Knee/HKA/CPAK regressions.

## 12. Implementation phases
1. Audit and geometry utilities; anatomy tools and orientation.
2. IM and tibial guides; resection calculator.
3. Responsive UI and result panel.
4. Compare, persistence, export and provisional implant profiles.
5. Tests, lint, typecheck, build and regression verification.

## 13. Clinical limitations
Display: “Bone Resection Planning is a geometric simulation and educational planning tool. It does not replace clinical assessment, validated surgical planning, or intraoperative verification.”

Do not automatically prescribe patient-specific VCA, definitive cuts, ligament release, implant constraint or final alignment. Short AP cannot establish mechanical alignment or soft-tissue balancing. Radiographic rotation, magnification, cartilage loss and bone defects limit estimates. Require independent clinical verification before clinical use.

## Additional requirement — Femoral Joint Line Position Adjustment

Implement independent vertical translation of the actual distal femoral joint line in original image coordinates. Define proximal/distal relative to the local femoral anatomical axis, not screen Y. Provide a draggable midpoint, independent medial/lateral endpoint handles, and proximal/distal +/- controls with a numeric offset (mm only when calibrated; otherwise image pixels). Whole-line translation moves both endpoints by the same vector and preserves aLDFA, line length and orientation. Endpoint adjustment recalculates aLDFA. Do not move or distort the underlying radiograph or anatomical axis.

Provide a separate cutting-plane position control. Support two explicit modes: (1) landmark-anchored resection depth, where the plane follows the selected reference landmark and preserves its prescribed perpendicular depth; (2) locked cutting plane, where moving the joint line leaves the plane fixed and recalculates both signed resection distances. Show the active mode clearly. Changing cutting-plane offset must not change IM guide angle. Support undo/redo, reset offset, zoom/pan invariance, and right/left orientation. Test that translating both endpoints preserves aLDFA, that locked-plane distances update correctly, and that anchor mode preserves reference depth. Keep all outputs educational simulations and require calibration for mm.

## 14. Angular Redistribution — Tibia-to-Femur simulation (revision 3)

### 14.1 Purpose and evidence
Add an optional **Angular Redistribution** section under Knee > Bone Resection Planning > Cutting. It must compare alternative coronal-angle scenarios, not select patient-specific cutting angles or prescribe a surgical technique. Keep femoral joint line position and tibial joint line position independently adjustable, with the landmark/cutting-plane modes defined above.

Historical anatomical alignment describes roughly 2–3° of tibial varus paired with corresponding femoral valgus relative to mechanical references; classical mechanical alignment instead uses cuts perpendicular to mechanical axes. The 3° figure is a historical alignment concept, not a validated fixed correction or mandatory transfer derived from short knee AP.

References for context (not validation of the experimental algorithm):
- Mechanical and kinematic alignment in total knee arthroplasty (2016): https://pmc.ncbi.nlm.nih.gov/articles/PMC4842389/
- Coronal alignment in total knee arthroplasty: a review (2023): https://doi.org/10.1186/s10195-023-00702-w
- Mechanical, Anatomical, and Kinematic Axis in TKA: Concepts and Practical Applications: https://pmc.ncbi.nlm.nih.gov/articles/PMC4092202/

### 14.2 Angle conventions
Use the existing vector-based anatomical measurement engine. Keep signed deviations (not absolute magnitudes):
- F = 90° − actual aLDFA (positive = femoral valgus relative to local anatomical reference).
- T = 90° − actual aMPTA (positive = tibial varus relative to local anatomical reference).
- Label anatomical and mechanical reference frames distinctly. Do not derive actual VCA or HKA from F and T alone.
- A manually selected IM guide angle is an independent simulation input, not necessarily F. An independently adjusted rod axis must still determine the actual simulated cut orientation.

### 14.3 Explicit modes
Default: Off / Manual guides. Existing behavior must remain unchanged.

Mode A — Fixed transfer (experimental):
- User enters signed transfer delta (illustrative preset 3°, editable; default when activating is 0°).
- T' = T − delta.
- F' = F + delta.
- Positive delta reduces tibial varus input and increases femoral valgus input; a negative delta reverses the experiment.
- This preserves F + T, but does NOT preserve F − T. It is not a neutral-alignment calculation.
- Example: F=3.5°, T=7.4°, delta=3° → F'=6.5°, T'=4.4°.

Mode B — Residual tibial target (experimental):
- User specifies signed target tibial angle T_target. Provide illustrative 0° and 3° presets and custom; don't automatically select the 3° preset. On activation initialize target to measured T.
- delta = T − T_target.
- T' = T_target.
- F' = F + delta ONLY when the user explicitly enables the experimental 1:1 transfer checkbox. Otherwise F' remains the independently selected femoral simulation angle.
- Example: F=3.5°, T=7.4°, T_target=3° → delta=4.4°, experimental F'=7.9°, T'=3.0°.
- Never label 4.4° as the residual tibial angle in this mode.
- If target exceeds actual T, delta becomes negative. Preserve signed values; no silent clamping or absolute value.

For both modes, show outputs as hypothetical geometry only:
- Candidate aLDFA = 90° − F'; candidate aMPTA = 90° − T'.
- Original and simulated F+T, and signed difference F−T, to illustrate what changes.
- Do not label either sum/difference as HKA or CPAK JLO on short AP.
- Never automatically overwrite original measured landmarks, IM guide settings or independently adjusted rod axis. Preview as separate scenario; user can explicitly copy candidate orientations to a planning comparison scenario (not a surgery recommendation). Derive its guide-relative angles using the existing vector engine; do not blindly copy F' to IM guide when rod and anatomical axes differ. If angles fall outside configured instrument presets, show unsupported simulation rather than rounding or silently substituting.
- Preserve bone-side-specific normal directions, resection anchors, locked-plane positions, calibration and R/L behavior. Recompute simulated distances only after a valid scenario plane is constructed. No mm without valid calibration.
- Do not predict ligament balance from coronal geometry.

### 14.4 Mechanical alignment mode (separate future extension)
Only enable with valid mechanical-axis landmarks in long-leg mode.
- Define signed aHKA = mMPTA − mLDFA and JLO = mMPTA + mLDFA.
- A mathematical comparison that holds aHKA constant requires equal signed changes in mMPTA and mLDFA, not the opposite changes in Mode A.
- If a user manually selects a target mMPTA and a target aHKA for a purely geometric scenario, corresponding target mLDFA = target mMPTA − target aHKA. Label this derived arithmetic target, not predicted postoperative HKA or clinical recommendation.
- Never use an assumed anatomical VCA as a measured mechanical axis. Keep mechanical mode disabled in short AP; do not apply any mechanical target automatically.

### 14.5 TypeScript extension
Adapt names to existing codebase; persist only scenario inputs and provenance, calculate outputs using pure functions.

```ts
type RedistributionConfig =
  | { mode: "off" }
  | { mode: "fixed-transfer"; deltaDeg: number }
  | { mode: "residual-tibial-target"; targetTibialVarusDeg: number; transferToFemur: boolean; independentFemoralDeg: number };

interface RedistributionResult {
  originalFemoralDeg: number;
  originalTibialDeg: number;
  transferDeltaDeg: number;
  candidateFemoralDeg: number;
  candidateTibialDeg: number;
  candidateALDFADeg: number;
  candidateAMPTADeg: number;
  originalAngleSumDeg: number;
  candidateAngleSumDeg: number;
  originalAngleDifferenceDeg: number;
  candidateAngleDifferenceDeg: number;
  referenceFrame: "local-anatomical";
  validationStatus: "experimental";
}

// Add to existing BoneResectionPlan:
interface RedistributionExtension {
  angularRedistribution?: RedistributionConfig;
}
```

Derive F and T from source landmarks, reject non-finite results and invalid landmarks, retain full precision internally, round only display to 0.1°. Existing saved plans lacking this field migrate to mode off. Do not persist derived values as independent measurement truth. Persist scenario and reference frame in comparison/export.

### 14.6 UI/UX
- Add collapsible card "Angular Redistribution (Experimental)" to Cutting tab; default collapsed and Off.
- Show source aLDFA/aMPTA and signed deviations from 90° with a Measured/Local AP label.
- Segmented mode control: Off / Transfer angle / Tibial target.
- Mode A slider and numerical input: "Transfer angle (°)", optional 3° preset.
- Mode B numerical input: "Residual tibial varus target (°)", 0° and 3° illustrative presets; explicit checkbox "Simulate 1:1 transfer to femur".
- Display calculation: actual tibial deviation, target/residual tibial deviation, difference (angular correction), original and candidate femoral deviation. Include directional labels (varus/valgus); do not show a negative magnitude with contradictory text.
- Show red actual joint line; green existing cut; separate dashed violet candidate line, plus numeric before/after results. Do not mutate the X-ray or original landmark positions. Keep existing proximal/distal translation of joint lines and independent cutting-plane controls.
- Add "Add to compare" and "Reset scenario" actions. No automatic guide change or recommended plan.
- On mobile use existing collapsible bottom sheet, retain canvas and touch-friendly controls.
- Show persistent notice: "Experimental angular redistribution. A 3° target is not a 3° correction. Short AP cannot establish actual VCA or mechanical HKA."

### 14.7 Acceptance tests
- G: F=3.5°, T=7.4°, fixed transfer 3° → F'=6.5°, T'=4.4°. Sum 10.9° unchanged; F−T changes from −3.9° to +2.1° (+6°). Candidate aLDFA 83.5°, aMPTA 85.6°.
- H: same initial angles, residual target 3° with transfer enabled → correction 4.4°, F'=7.9°, T'=3.0°, candidate aLDFA 82.1°, aMPTA 87.0°. Sum 10.9° unchanged. F−T changes from −3.9° to +4.9° (+8.8°).
- I: same target, transfer disabled, independent F'=3.5° → F' stays 3.5°, T'=3°. No auto transfer.
- J: transfer 0° → candidate angles equal starting values. Negative delta remains signed; invalid/degenerate input returns unavailable.
- K: R/L mirrored display with identical clinical values; image flip and rotation do not alter derived values. Adjusting joint line translation preserves source angles; moving endpoint recomputes them.
- L: uncalibrated image → angle comparison works, mm unavailable. Existing locked/anchor modes remain valid.
- M: short AP → no mechanical HKA, mechanical JLO, patient-specific VCA or recommended guide output.
- N: hypothetical mechanical mMPTA=87°, mLDFA=87° → arithmetic HKA=0°, JLO=174°. Changing both to 89° maintains arithmetic HKA=0°, JLO=178°. This tests arithmetic only, not clinical outcome.
- O: mode off, old plan migration, undo/redo, compare/save/export round trip preserves existing behavior and original landmarks. Manual IM rod offset remains independent.
- P: verify all results and visual cut orientation using signed anatomical vectors, not mirrored screen coordinates.

### 14.8 Execution
Implement as an incremental extension to phases 1–5; geometry tests before UI integration. Start with pure TypeScript functions, then integrate scenario state, preview overlay, compare/export, responsive UI and tests. Fix existing angle convention regressions rather than duplicating calculation logic. Do not convert this experimental calculation into an automatic patient-specific cutting prescription. Run project tests, lint, typecheck and build. Report limitations and files changed; no push or production deployment without approval.

## 15. Revision 4 — Integrated Simulator and Quantitative Result Panel

This section extends Sections 1–14 with the interactive prototype's result layout. Retain all existing requirements, including independent joint-line position, laterality, the two redistribution modes, manual instrumentation and safety limits. Where the prior prototype called a center-pivot lock "Lock cutting level", use the explicit lock terminology below; do not confuse it with locking the entire plane.

### 15.1 Unified workspace

Implement the three control groups inside the existing Knee > Bone Resection Planning workspace, with the result panel visible continuously (including while changing controls).

| Control group | Controls |
| --- | --- |
| Anatomy | R/L, landmark measurement, aLDFA/aMPTA, signed deviations, independent femoral and tibial proximal/distal translations, independent endpoints, calibrated transverse landmark separation |
| Instrument | IM rod axis and entry point, IM valgus angle, tibial guide axis/coronal angle, femoral reference M/L, tibial stylus M/L, depth, plane position/lock controls |
| Redistribution | Off / Fixed Transfer / Residual Tibial Target, signed delta or target input, 0° and 3° example presets, explicit transfer checkbox in residual-target mode, independent femoral candidate angle |
| Always-visible Results | Measured vs manual vs candidate angles, manual and candidate four-point resection distances, warnings, compare/reset/save/export |

Reuse the existing canvas, dark/light theme and color settings. On desktop place the control panel to the right of the X-ray and results below or at the bottom of the sidebar. On mobile use collapsible bottom sheet and compact result cards; preserve the visible radiograph and avoid touch/pan/drag conflicts.

#### Canvas overlays

- Cyan dashed: anatomical axes and automatic perpendicular 90° references.
- Red: actual joint lines with independently draggable M/L endpoint handles and whole-line translation.
- Yellow: IM rod with independent orientation and entry point.
- Green solid: manual guide cutting planes.
- Violet dashed: candidate cutting planes (only while redistribution is enabled).
- Purple dimension arrows: signed perpendicular distances from actual M/L landmarks to the selected plane; label manual versus candidate.
- Never move or deform the original image, mirror it automatically with laterality, or overwrite measured landmarks when changing instruments or candidate scenarios.
- Render overlays from the same derived geometry that generates numerical results. Do not use a separate visual approximation that can disagree with the calculation. Clip to the canvas and make labels legible when overlays coincide. Include layer visibility controls and point hit targets that scale correctly under zoom/pan.
- Show M/L labels from confirmed image orientation. Mirror visual geometry for R/L comparisons, while preserving clinical sign conventions.
- The educational model preview may use illustrative widths 65 mm femur and 70 mm tibia. Do not use these assumed widths as calibration of a patient's image. In actual-image mode derive distances using valid calibration only.

### 15.2 Keep three sources of data separate

1. Measured anatomy: actual landmark-derived F, T, aLDFA, aMPTA.
2. Manual planning: explicit guide axes, angles, levels, reference sides and depths.
3. Candidate planning: hypothetical angles derived by Section 14's selected mode; independent preview using identical anatomy and documented positioning constraints.

Off mode shows only measured and manual data; candidate values must be unavailable (not persisted as an active candidate). Fixed Transfer starts at delta 0°. Residual Tibial Target initializes to actual T, transfer off, independent femoral angle initialized from manual femoral cut orientation. A 3° preset is never silently auto-selected. Preserve signed negative transfer and direction labels. Switching mode, modifying the candidate, or copying comparison output must not overwrite manual guide settings.

If measured inputs are missing or degenerate, show unavailable with a clear explanation. Do not fabricate measurements, select clinical targets, or auto-rank plans.

### 15.3 Guide-relative candidate orientation

For a local anatomical frame with positive femoral deviation defined as valgus:
- Let r_f = signed IM rod offset from femoral anatomical axis, with signs defined so that positive offset increases resulting valgus cut deviation.
- Manual femoral cut deviation F_manual = g_manual + r_f.
- Candidate IM-relative setting g_candidate = F_candidate − r_f, i.e. the angle relative to the actual simulated rod.
- In the tibia use an analogous signed offset r_t defined to increase local varus deviation: T_manual = t_manual + r_t; t_candidate = T_candidate − r_t.
- These scalar identities apply to the local 2D coplanar sign convention. In the actual canvas derive signed angles using normalized axis/plane vectors and verify coordinate orientation, rather than relying on screen slopes.
- Candidate aLDFA = 90° − F_candidate and candidate aMPTA = 90° − T_candidate.
- Display candidate guide-relative angle with R/L, labeled as simulated, not actual VCA. If the corresponding instrument setting is unsupported or not verified, show "instrument setting unverified/unsupported"; never round to the nearest preset or write it back automatically.
- An independently adjusted tibial guide must be accounted for as well as the IM rod.

### 15.4 Positioning and lock modes

Provide a separate control for each bone and preserve the selected mode in comparison scenarios:

**Follow Landmark (anchor):** orient the plane by the selected guide and offset it inward from the selected M/L landmark by the requested perpendicular depth. Moving both joint line endpoints proximally/distally translates the anchored plane and preserves its reference depth; rotation or endpoint edits recalculate other distances.

**Lock cutting level (center pivot):** capture a specific plane pivot in ORIGINAL image coordinates (e.g., the current cut intersection with a chosen anatomical reference point). Moving landmarks alone does not change this pivot. Explicit angle adjustments rotate the plane about that fixed pivot. A dedicated position control can translate the pivot independently without changing angle. Compare the manual and candidate planes using the same explicitly selected pivot when enabled. Depth controls become derived/read-only while level is locked. This is the mode shown by the interactive V3 preview.

**Lock entire cutting plane:** freeze both orientation and location in original image coordinates (the prior V2 full-lock behavior). Landmark edits update signed distances but must not alter the locked plane. Disable edits to the locked guide/plane or require an explicit unlock first. If user requests candidate preview with a different angle, do not silently rotate the locked plane; use a separate comparison scenario or prompt to use center-pivot mode.

All modes must support reset, undo/redo, zoom/pan and image rotation invariance. Differentiate locking a layer for interaction from locking plane geometry. Ensure R/L and source orientation changes do not change measured geometry unintentionally.

### 15.5 Signed distance algorithm and demo calculation

Use a common geometry utility for manual and candidate planes. Work in original image coordinates; convert to calibrated physical coordinates where valid (handle anisotropic pixel spacing if available). In a normalized illustrative coordinate frame with x positive from medial to lateral and y positive distal, joint line y = b − x*tan(a), where a is the signed angular deviation and b is its vertical intercept. For a cut with positive deviation a_cut, a unit normal directed distally is n = (sin(a_cut), cos(a_cut)).

Given reference landmark p and perpendicular depth h:
- Femur: plane anchor q = p − h*n (proximal); signed resection at landmark z = dot(z−q,n).
- Tibia: plane anchor q = p + h*n (distal); signed resection at landmark z = dot(q−z,n).
- Distance from landmark to the plane for drawing its dimension arrow is computed by orthogonal projection z_proj = z − dot(z−q,n)*n.
- The normal must remain anatomically distal after transformations, even with R/L mirroring.
- Values below zero mean the simulated plane does not reach the selected landmark. Preserve sign, display warning, do not show absolute values or silently clamp. Invalid calibration returns null/unavailable for actual-image mm output. A model-based illustration is separately labeled as an assumed synthetic scale.
- Separate offset translation along anatomical axis from perpendicular reference depth. Convert correctly, never equate screen-vertical delta with perpendicular mm.
- Do not infer cartilage depth, actual surgical cuts, ligament tension or implant fit from these distances.

For regression tests in a common local frame only, with transverse landmark separations W_f and W_t, medial femoral and lateral tibial anchors with depth h_f and h_t, the other-side distances are:
- Femoral lateral = h_f + W_f * (tan(F_cut) − tan(F_actual)) * cos(F_cut).
- Tibial medial = h_t + W_t * (tan(T_cut) − tan(T_actual)) * cos(T_cut).
Angles in radians inside trig functions. Use vector math as the canonical production calculation, not these special-case expressions.

### 15.6 Result panel (real-time)

Show a result table with separate columns for **Actual anatomy | Manual plan | Candidate redistribution**. At minimum include:
- aLDFA and aMPTA.
- Femoral and tibial local signed deviations.
- Manual and candidate guide-relative settings with laterality and support status (no actual VCA on short AP).
- Signed change in source-to-plan angle and separate tibial residual vs correction quantity.
- F + T and F − T, explicitly labeled local angular sum and difference, not HKA/JLO.

Display four live resection readouts: femoral medial/lateral and tibial medial/lateral. Each includes manual value, candidate value, candidate-minus-manual difference, and respective side-specific difference (medial minus lateral, preserving sign). Use one decimal and mm only if calibrated. Color is supplementary; warnings must have text. Show active reference/anchor and selected plane positioning mode.

Provide compact result cards for mobile, numeric comparison table for larger screens. Keep results visible while Anatomy, Instrument or Redistribution controls are edited. When candidate is Off, omit or mark its column unavailable, and hide violet overlays. When no calibration or landmarks are invalid, still show angular results if valid, while showing "calibration required" or "landmarks incomplete" for distance outputs.

#### Result actions
- Reset current group, reset candidate only (returns to Off), reset all.
- Copy planning summary with side, reference frame, active mode, both guide settings, measured/assumed/candidate angles, four signed distances with calibration status and caveats.
- Add to compare, with explicit scenario creation, preserve measured landmarks, guide axes, positioning mode and plane pivot/geometry per scenario.
- Reuse existing save/export infrastructure: X-ray overlay PNG and numerical plan data, versioned with schema and provenance. Protect patient data; follow existing access controls. Export must preserve experimental status and no-clinical-recommendation notice.
- No automatic selection of a candidate, no automatic system-specific cut or patient-specific surgical guidance.

### 15.7 Additional data model

Extend the existing plan with independent positioning state and labels. Example; integrate existing types rather than duplicating them.

```ts
type PlanePosition =
  | { mode: "follow-landmark"; reference: ReferenceSide; depthMm: number }
  | { mode: "lock-level"; pivot: Point }
  | { mode: "lock-plane"; plane: Line };

interface ResultPanelSettings {
  activeTab: "anatomy" | "instrument" | "redistribution" | "result";
  femoralPosition: PlanePosition;
  tibialPosition: PlanePosition;
  showManualPlane: boolean;
  showCandidatePlane: boolean;
  showActualJointLine: boolean;
  showResectionDimensions: boolean;
}
interface ResectionReadout {
  medialMm: number | null;
  lateralMm: number | null;
  medialMinusLateralMm: number | null;
  status: "valid" | "uncalibrated" | "invalid-landmarks" | "plane-misses-landmark";
  provenance: "calibrated-image-simulation" | "assumed-model";
}
```

Keep the redistribution configuration in Section 14, not in a separate duplicated global store. Persist raw geometry and inputs; derive readouts in the same engine for canvas, results, comparison and export.

### 15.8 Acceptance tests — quantitative demo only

Set a synthetic local model with F_actual=3.5°, T_actual=7.4°, W_f=65 mm, W_t=70 mm, femoral M anchor 9 mm, tibial L anchor 9 mm, both Follow Landmark, aligned guides. Use manual IM angle 5° and tibial guide 0°.

| Scenario | Femoral deviation | Tibial deviation | Femur M | Femur L | Tibia M | Tibia L |
|---|---:|---:|---:|---:|---:|---:|
| Manual | 5.0° | 0.0° | 9.0 | 10.7 | -0.1 | 9.0 |
| Transfer 3° | 6.5° | 4.4° | 9.0 | 12.4 | 5.3 | 9.0 |
| Residual target 3° + explicit 1:1 | 7.9° | 3.0° | 9.0 | 14.0 | 3.6 | 9.0 |

Distances are synthetic mm, rounded to one decimal. Negative manual tibial M must trigger plane-misses-landmark warning, not display +0.1 or 0.0. This example tests mathematical consistency, not clinical acceptability.

Add tests:
- Q: with signed femoral rod offset +2°, manual IM 5° gives local cut deviation 7°; candidate F=7.9° gives relative guide angle 5.9°, not 7.9°. No mutation of manual state. Test analogous tibial offset.
- R: translate both actual femoral endpoints +2 mm distally: Follow Landmark preserves reference depth; locked level and locked plane maintain fixed position and recalculate signed distances. Translating line alone preserves angle. Test tibia with correct opposite normal.
- S: change guide orientation while level-locked; pivot stays fixed. Whole-plane lock prevents angle change until unlocked. Candidate never mutates a locked manual plane.
- T: mirrored R/L and rotated/zoomed views preserve signed named M/L distances and clinical angles; drawing arrows end on plane and are perpendicular.
- U: switching tabs must not lose scenario inputs, overwrite manual plan or hide results. Default and legacy plans remain Off. Reset candidate returns to Off without changing manual or measured data.
- V: target mode transfer disabled keeps independently set F; target mode enabled derives F from signed delta. Transfer 3° != residual target 3°. Negative correction remains signed.
- W: no calibration, invalid axes, insufficient landmarks and unsupported guide setting display explicit labels. No patient-image mm from synthetic defaults. Copy/export matches live results, labels provenance, and preserves signs and active mode.
- X: mobile bottom sheet, drag handles, pinch zoom, keyboard/focus and existing canvas undo/redo, compare/save/export regression checks.

### 15.9 Implementation handoff

Codex: audit existing code first, then implement Section 15 alongside Sections 1–14. Do not replace the whole application. Prioritize shared vector utilities, immutable measured state, guide-relative candidate angles, independent reference/lock state, and live result readouts. Reuse existing component design and calibration paths. Verify the synthetic regression values above, typecheck/lint, run unit/integration tests and production build. Report unfinished items, clinical limitations and changed files. No push or deployment without approval.

This is a development specification for an educational geometric simulation. It is not a clinical validation of the experimental 1:1 angular transfer, does not establish actual VCA from Knee AP, and does not recommend patient-specific bone cuts.

## Source reference update
- [Zimmer Biomet Persona surgical technique](https://www.zimmerbiomet.com/content/dam/zimmer-biomet-OUS-Surg-techniques/knee/persona-knee-surgical-technique.pdf): printed pp. 6 (IM valgus 0–9°, adjustable distal tower 10–14 mm), 15–16 (2/10 mm stylus), 52 (optional 8/9 mm plates).
- [Radiological assessment of lower limb alignment (2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8246117/): standard mLDFA 87 ± 3° used as an explicit reference assumption in the short-AP estimate. This range does not establish patient-specific uncertainty.
- [Distal Femoral Valgus Resection Angle (2023)](https://pubmed.ncbi.nlm.nih.gov/37168584/): FMAA varies, and full-length radiographs support individual measurement.
- [Rb-CPAK (2024)](https://pubmed.ncbi.nlm.nih.gov/39583347/), [caliper-based rKA (2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10882637/), and [Berend et al. (2004)](https://pubmed.ncbi.nlm.nih.gov/15534515/) provide context for experimental alignment comparisons. Their mechanical/component findings are not validated clinical thresholds for local anatomical AP measurements.

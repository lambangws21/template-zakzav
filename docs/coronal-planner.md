# Coronal Alignment Planner — Zakzav Templating

Open Simple workspace → TKA → planning/correction controls → **Coronal Alignment Planner — AP / Long Leg**. The modal uses the current radiograph's original pixel coordinates and the selected side/mode. It does not replace the existing HKA/JLA, resection, implant, free-cut, or export flow.

## Data handling
- The image, raw compatible landmark set, and a positive current calibration are copied into an isolated in-memory snapshot. It does not autosave or modify the active case, image, guides, or implants.
- If crop is active, the full original image opens with no imported points or scale because cropped model coordinates may differ. Rotation/flip/inversion of the canvas display is not transferred; confirm medial/lateral orientation.
- AP imports only observed shaft/condyle/plateau points. Estimated AP hip/ankle and prior offsets are not carried over. Long-leg imports only compatible raw hip/knee/ankle and joint points. Missing shaft points are manually placed, especially on long-leg.
- Inherited calibration is tagged and must be verified; changing calibration points or the known distance clears the inherited scale. Uncalibrated images do not produce millimetre resection outputs.
- Compare mode keeps datasets separate; confirm comparable images/sides before interpreting differences. JSON export contains the geometric data, not image pixels or source URLs.
- Close discards the isolated working state; export beforehand if necessary. No new API, database, account permission, or dependency.

## Clinical scope
Educational coronal-plane simulation, not clinically validated or a surgical navigation device. Target angles and resection depths are user inputs. Short AP cannot establish true mechanical alignment or actual VCA. The explicit AP offset is an assumption. Long-leg requires real landmarks; correct projection/positioning, scale, implant technique, soft tissue and surgeon assessment are outside this model. Positive signed HKA deviation in this module is varus; the application's individual native metrics may use other conventions. No fixed tibial 3° subtraction.

## Verification checklist
- Run `node --test tests/coronalPlanner.test.cjs` (geometry and snapshot tests).
- Run the project's `npm run check` with dependencies installed.
- Open AP and long-leg cases, verify points and scale, open/close via button and Escape, drag points on desktop and mobile, confirm the main templating state is unchanged and export JSON excludes images.
- Verify the full app build, authentication, styling and regression workflows before merging or deployment.

# Next session

**Milestone 1 and the atlas upgrade are implemented.** Keep the current dark interface, mint controls and translucent body. Models and lesson text are preauthored. All interactions use local calculations.

## Current scope

- main.js owns the renderer, pivot, three scene roots, UI state, selection, frame loop, sliders and projected labels. Frame time is in seconds. Camera looks along −Z. Anatomy is front-facing, so negative X is the person's right. The opening view frames the torso. Zoom out to see the legs.
- anatomy.js decodes atlas.gz and builds the anatomy groups. models.js builds the circulation overlay, molecules and circuit. Organ group names must match content.js exactly. Shell holds context geometry that disappears during isolation. The heart and lungs animate independently. Other organs have guided inspection only. Labels anchor to static local positions and can cross after large rotations.
- physics.js defines cardiac output in L/min, a net reaction with integer molecule counts, and ideal DC current and power. Minute ventilation is currently computed inline in main.js. The cardiac trace is illustrative. Changing rate redraws the whole trace. There is no pressure, blood oxygen prediction or ECG solver.
- Chemistry uses one glucose plus 1–6 oxygen molecules. The button changes reactants to products in a discrete step. Ball clusters illustrate counts only. There are no molecular dynamics, enzyme kinetics or chemical bonds.
- Circuits has one ideal battery, switch and resistor. The dots show conventional current. Speed and resistor glow are illustrative.
- smoke.cjs exercises a local build in Chromium. Inspect /tmp/desk.png, /tmp/mob.png, /tmp/chem.png and /tmp/circ.png. Physical iOS and Android devices remain untested.

## Anatomy and vessel views

The normal build embeds the existing atlas.gz through esbuild. No Python or network access is required for that build. The small-vessel view in bloodstream.js initializes on the first visit and reuses the main WebGL renderer. The artery and vein overlay in models.js uses an independent closed path through the ten teaching points. Its ring follows a biconcave cell. Blue is a map convention. The vessel scene shows red cells at both oxygen levels.

Atlas coordinates are in millimetres. The scene maps them to (x, z − 1220, −y − 100) / 100. Geometry preparation preserves a shared reference frame, except for modeled motion. Selected structures end at atlas cuts. Short interpolations join two pairs of carotid endpoints, and the overlaid route separates overlapping chambers for legibility. The coronary shading is based on proximity to the atlas vessel surfaces. Tissue colors, texture, contraction, breathing and cell motion are illustrative. This is a selected anatomy atlas with simplified movement, without a coupled pressure, oxygen transport or cell collision solver. Cells are spaced for visibility and can occasionally overlap.

### Optional mesh preparation

Run `python3 pack_atlas.py /path/to/inputs` in forma only when changing the meshes. The prepared file is included. The tested environment used Python 3.9, numpy 2.0.2, scipy 1.13.1, trimesh 4.12.2 and fast-simplification 0.1.12. Inputs belong outside the project.

- Get isa_element_parts.txt, partof_element_parts.txt and the extracted isa_BP3D_4.0_obj_99 directory from [BodyParts3D 4.0](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/).
- Put FMA7333.stl, FMA7337.stl, FMA7370.stl, FMA7371.stl, FMA7383.stl, FMA7197.stl, FMA7148.stl, FMA7207.stl and FMA7208.stl beside the text files from [Kevin Mattheus Moerman’s STL conversion](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D/tree/2c83c698788cff57f6317bddcf712e7acfbea7d8/assets/BodyParts3D_data/stl).
- See [DBCLS license](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), [the archive's clarification](https://dbarchive.biosciencedbc.jp/update_histories/180) and NOTICES.txt for attribution and terms. Preserve the STL collection’s share-alike notice.

### Science and limitations

- [American Society of Hematology, Blood Basics](https://www.hematology.org/Resources/Patients/Blood-Basics) covers biconcave red cells, hemoglobin, platelets, white cells and plasma. Their relative numbers and visibility in the scene are exaggerated for instruction.
- [Red cell motion near microvessel walls](https://pmc.ncbi.nlm.nih.gov/articles/PMC3593644/) and [retinal microcirculation modeling](https://pmc.ncbi.nlm.nih.gov/articles/PMC11580294/) inform the slower near-wall motion and cell tumbling. The relative velocity profile, pulsation and deformation are artistic approximations. No particle speed in real units is calculated.
- smoke.cjs also captures /tmp/bloodstream.png and /tmp/bloodstream-mobile.png and checks that a paused cell has a stable transform. Its frame timing is a short browser sample, not a guarantee for phones.

## 1 • Follow one blood cell (completed)

Goal — let a learner predict where blood picks up oxygen. Add a “Trace blood flow” button only to the Heart and Lungs panels. Use a separate overlay group in anatomy with curved red and blue paths and one contrasting moving marker. Do not reuse the decorative shell tubes as a physiological route. Hide those tubes while tracing. Mark the overlay as a simplified route and distinguish oxygen levels in words. Keep it separate from the cardiac output calculation.

1. Define an ordered array of waypoints in a new circulation.js. Each entry holds a label, 3D position, oxygen state and one sentence of explanation. Route from body tissues through venae cavae, right atrium, right ventricle, pulmonary arteries, lung capillaries, pulmonary veins, left atrium, left ventricle, aorta and back to tissues. One representative lung is enough. Use positions from models.js, with a small forward offset for visibility.
2. Add a pure function mapping elapsed simulation seconds to segment index and fraction. Use 2 seconds per segment as a teaching speed. Oxygen changes at lung and tissue capillaries only. Use the existing scaled dt. Play, pause and speed should work unchanged. Provide Previous and Next buttons that pause and land exactly on a waypoint.
3. On trace start, exit isolation, restore front view and hide labels. Show a stage caption and oxygen state. Restore labels on exit. Stop the trace on tab or organ changes. A single overlay instance should be reused.
4. Add a prediction before the pulmonary veins. Ask “Does blood returning from the lungs carry more or less oxygen?” Explain the answer after selection. Avoid blocking the rest of the app.

Acceptance checks

- Unit tests cover every transition, wraparound, and both oxygen changes. No automatic time advance while paused.
- Browser test starts the trace, advances to lungs, answers, exits, isolates the heart and switches tabs. No duplicate overlays or errors after three repetitions.
- A learner can see the marker and read the current stage on a 390 px wide screen. No horizontal scrolling. Existing checks still pass.

## Later milestones

2. Add a side-by-side prediction and result for minute ventilation. Move the formula into physics.js. Test that 10 × 600 mL and 20 × 300 mL each give 6 L/min. Explain dead space without equating minute ventilation with gas exchange.

3. Support two glucose molecules and up to twelve oxygen molecules. Lay out leftovers and products separately. Show C, H and O counts before and after. Test 2 glucose + 7 oxygen gives 1 glucose, 1 oxygen, 6 carbon dioxide and 6 water remaining.

4. Add a second resistor with series and parallel modes. At 6 V and two 12 Ω resistors, expect 0.25 A in series and 1 A total in parallel. Derive branch currents separately. Show a break in the correct branch when a switch opens.

5. Seek educator and anatomy review of the selected meshes, tissue motion and teaching route. Check a real iPhone and low-end Android device for readability and frame rate before classroom release.

## Reading and verification

- NHLBI blood flow https://www.nhlbi.nih.gov/health/heart/blood-flow
- NHLBI electrical sequence https://www.nhlbi.nih.gov/health/heart/heart-beats
- NHLBI respiratory anatomy https://www.nhlbi.nih.gov/health/lungs/respiratory-system
- Further review for curriculum work — OpenStax Biology 2e chapter 7, Cellular Respiration, and College Physics 2e chapter 20, Electric Current, Resistance, and Ohm's Law. Arrange educator review before using these prototypes for assessment.

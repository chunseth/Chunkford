# Next session

**The 11-system atlas, two lesson levels, expanded experiments and offline web app are implemented.** Keep the current dark interface, mint controls and translucent body. Models and lesson text are preauthored. All interactions use local calculations.

## Current scope

- main.js owns rendering, anatomy selection, the study panel, touch, trace and activity state. Frame time is in seconds. The camera looks along −Z. Negative X is the person's right. The opening view frames the torso. Zoom out to see the legs.
- content.js lists selectable structures and system groupings. Numeric labels in Find it in 3D follow the same ordered groups. challenges.js has two levels for each of the 11 systems and two other labs. Progress and lesson depth stay on the device. The challenge scores are practice feedback.
- anatomy.js decodes the main atlas and lazily builds the supplemental structures on first selection. diagrams.js supplies separate skin and female reproductive teaching models. Label targets snap to the nearest surface vertex at rest. Leaders can cross after large rotations.
- physics.js calculates cardiac output and total minute ventilation in L/min, whole reaction batches, atomic counts, and ideal DC currents and power. No medical predictions are made. The rhythm trace is illustrative. Changing rate redraws the whole trace.
- models.js draws reactants, products, remaining molecules and three circuit layouts. A parallel switch affects only branch A. The dots indicate conventional current direction. Speed, band colors and glow are illustrative. The switch and wires have ideal behavior.
- build.js writes the single-file app and hashes it with the manifest, icons and worker source to generate sw.js. The install test in pwa-smoke.cjs covers the scoped worker, local progress, responsive views and offline navigation with the server stopped. Chrome emulation does not verify physical iOS installation or low-end Android performance.

## Anatomy and vessel views

The normal build embeds the existing atlas.gz through esbuild. No Python or network access is required for that build. The small-vessel view in bloodstream.js initializes on the first visit and reuses the main WebGL renderer. The artery and vein overlay in models.js uses an independent closed path through the ten teaching points. Its ring follows a biconcave cell. Blue is a map convention. The vessel scene shows red cells at both oxygen levels.

Atlas coordinates are in millimetres. The scene maps them to (x, z − 1220, −y − 100) / 100. Geometry preparation preserves a shared reference frame, except for modeled motion. Selected structures end at atlas cuts. Short interpolations join two pairs of carotid endpoints, and the overlaid route separates overlapping chambers for legibility. The coronary shading is based on proximity to the atlas vessel surfaces. Tissue colors, texture, contraction, breathing and cell motion are illustrative. This is a selected anatomy atlas with simplified movement, without a coupled pressure, oxygen transport or cell collision solver. Cells are spaced for visibility and can occasionally overlap.

### Optional mesh preparation

Run `python3 pack_atlas.py /path/to/inputs` in forma only when changing the meshes. For the supplemental archive, run the same command with --systems after the input path. It uses only the DBCLS OBJ files and concept tables. Both prepared files are included. The tested environment used Python 3.9, numpy 2.0.2, scipy 1.13.1, trimesh 4.12.2 and fast-simplification 0.1.12. Inputs belong outside the project.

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

## Expanded lessons and limits

- The [OpenStax 11-system overview](https://openstax.org/books/anatomy-and-physiology/pages/1-2-structural-organization-of-the-human-body) guides grouping. Only representative structures are selectable. BodyParts3D does not supply every pathway. Bones and muscles outside the highlighted groups provide context. See [skeletal protection](https://training.seer.cancer.gov/anatomy/skeletal/), [upper limbs](https://openstax.org/books/anatomy-and-physiology/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs), [knee extension](https://openstax.org/books/anatomy-and-physiology/pages/9-6-anatomy-of-selected-synovial-joints) and [optic pathways](https://openstax.org/books/anatomy-and-physiology-2e/pages/14-key-terms). The model does not solve joint motion or neural signals.
- See NCI SEER on the [pituitary](https://training.seer.cancer.gov/anatomy/endocrine/glands/pituitary.html), [pancreas](https://training.seer.cancer.gov/anatomy/endocrine/glands/pancreas.html), [lymphatic organs](https://training.seer.cancer.gov/hematopoietic1/intro-to-lymphatic-system.html), [thymus](https://training.seer.cancer.gov/anatomy/lymphatic/components/thymus.html) and [urinary tract](https://training.seer.cancer.gov/bladder/anatomy/). These are inspection views, without hormone or filtration calculations.
- The [skin section](https://openstax.org/books/anatomy-and-physiology-2e/pages/5-1-layers-of-the-skin) and female [reproductive structures](https://training.seer.cancer.gov/anatomy/reproductive/review.html) are enlarged schematics without atlas registration or a shared scale. The [male reproductive view](https://training.seer.cancer.gov/anatomy/reproductive/male/) uses selected atlas structures. Sperm ducts include the epididymides.
- [Minute ventilation and dead space](https://www.ncbi.nlm.nih.gov/books/NBK482501/) explain why 10 × 600 mL and 20 × 300 mL both move 6 L/min without necessarily giving the same gas exchange.
- [Aerobic respiration](https://openstax.org/books/microbiology/pages/8-3-cellular-respiration) is reduced to whole batches with up to two glucose and twelve oxygen molecules. Atom placement shows counts only. Reactions omit bonds, intermediates, kinetics and ATP yields.
- [Series and parallel resistance](https://openstax.org/books/university-physics-volume-2/pages/10-2-resistors-in-series-and-parallel) supplies the circuit rules. At 6 V with two 12 Ω resistors the total is 0.25 A in series or 1 A in parallel with both paths closed.

## Reading and verification

- NHLBI blood flow https://www.nhlbi.nih.gov/health/heart/blood-flow
- NHLBI electrical sequence https://www.nhlbi.nih.gov/health/heart/heart-beats
- NHLBI respiratory anatomy https://www.nhlbi.nih.gov/health/lungs/respiratory-system
- Further review for curriculum work — OpenStax Biology 2e chapter 7, Cellular Respiration, and College Physics 2e chapter 20, Electric Current, Resistance, and Ohm's Law. Arrange educator review before using these prototypes for assessment.

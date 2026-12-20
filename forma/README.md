# Forma • interactive science lab

Open Forma.html directly in a WebGL 2 browser for a self-contained offline lab. Three.js, Manrope, the meshes, the lessons and the calculations are embedded. External reading links need internet.

## Exploring

- Pick a system from the left or use the system menu above the model on a phone. Select a label, mesh, or the part name in the lesson. Use Isolate for a closer look. Drag to turn, pinch or scroll to zoom, or focus the canvas and use the arrow keys, +, − and Space.
- Tap or swipe the handle above the lesson to change its height. Switch between Basics and In depth. Try Find it in 3D to identify the current view’s parts. Challenge offers a question per system and lab at each level. Completed challenges and reading level use local storage when available.
- Select Heart or Lungs to visit the bloodstream or trace a cell. Try changing the heart rate or comparing two breathing patterns. Chemistry counts atoms and unused molecules. Circuits compares a single resistor with series and parallel arrangements.

These are selected teaching models. See HANDOFF.md and NOTICES.txt for sources and limits.

## Development

Use Node 22.12+ or Node 24. Run npm ci, npm test and npm run build. Run the browser suite with npm run smoke. The default browser is Linux Chromium. On macOS set CHROME to an installed executable, for example

    export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    npm run smoke

For a local preview run python3 -m http.server 8000 and open http://localhost:8000/. The build reads template.html, atlas.gz and systems.gz. No atlas downloads are needed. Screenshots go to /tmp. Test a real iPhone and low-end Android device before classroom rollout.

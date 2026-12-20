# Forma • interactive science lab

Open Forma.html directly in a WebGL 2 browser for a self-contained offline lab. Three.js, Manrope, the meshes, the lessons and the calculations are embedded. External reading links need internet.

## Install on an iPhone

Serve this directory over HTTPS and open its directory URL in Safari, for example /forma/. Tap Share, then Add to Home Screen. Enable Open as Web App if shown and tap Add. Open the Home Screen app once online and look for “Ready offline on this device” in Lab guide. Safari may place Share under the page menu. See [Apple’s instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios).

The manifest and service worker use relative URLs. Keep Forma.html, index.html (the symlink to Forma.html), sw.js, manifest.webmanifest, apple-touch-icon.png and both icon PNGs together. Serve sw.js as JavaScript. The worker caches one copy of the lab for the directory, index.html and Forma.html. Rebuild after source changes to update the cache version. Clearing website data can remove progress and offline files. A local file does not install a service worker.

## Exploring

- Pick a system from the left or use the system menu above the model on a phone. Select a label, mesh, or the part name in the lesson. Use Isolate for a closer look. Drag to turn, pinch or scroll to zoom, or focus the canvas and use the arrow keys, +, − and Space.
- Tap or swipe the handle above the lesson to change its height. Switch between Basics and In depth. Try Find it in 3D to identify the current view’s parts. Challenge offers a question per system and lab at each level. Completed challenges and reading level use local storage when available.
- Select Heart or Lungs to visit the bloodstream or trace a cell. Try changing the heart rate or comparing two breathing patterns. Chemistry counts atoms and unused molecules. Circuits compares a single resistor with series and parallel arrangements.

These are selected teaching models. See HANDOFF.md and NOTICES.txt for sources and limits.

## Development

Use Node 22.12+ or Node 24. Run npm ci, npm test and npm run build. Run both browser suites with npm run smoke and npm run smoke:pwa. The latter starts a temporary loopback server and stops it before offline navigation. The default browser is Linux Chromium. On macOS set CHROME to an installed executable, for example

    export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    npm run smoke
    npm run smoke:pwa

For a local preview run python3 -m http.server 8000 and open http://localhost:8000/. The build reads template.html, worker.js, atlas.gz and systems.gz. No atlas downloads are needed. Screenshots go to /tmp. Test a real iPhone and low-end Android device before classroom rollout.

# Forma • interactive science lab

Open Forma.html in a WebGL 2 browser. The file includes Three.js, Manrope, all models, lesson text and the calculation code. It works offline. External reading links need internet. On a phone, use a website serving the file if the file viewer blocks scripts.

## Exploring the body

Select an organ from its label or the menu. Choose Isolate to examine it from any angle. With Heart or Lungs selected, choose Bloodstream to look inside a small vessel. Drag or use the arrow keys to look around, and pause or zoom for a closer look. Trace blood flow follows the oxygen exchange lesson. You can switch between the route and the vessel during the lesson.

The anatomical surfaces are adapted from BodyParts3D. The blood flow, lighting, tissue colors and deformation are educational illustrations. See HANDOFF.md and NOTICES.txt for sources and limitations.

## Development

Use Node 22.12+ or Node 24. Run npm ci, npm test, npm run build, then npm run smoke. The smoke script uses a bundled Linux Chromium. On macOS set CHROME to the executable path of an installed Chrome, for example

    CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run smoke

For a local HTTP preview run python3 -m http.server 8000 and open http://localhost:8000/Forma.html. The template is template.html. The index.html symlink points to the same offline build. The included atlas.gz is a build input and requires no additional downloads. Open Forma.html directly for offline use. Tests write temporary images under /tmp. Rebuild after every source change.

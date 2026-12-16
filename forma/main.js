import * as T from "three";
import { molecules, electronics, circulationOverlay } from "./models.js";
import { bloodstream } from "./bloodstream.js";
import { anatomy } from "./anatomy.js";
import { organs } from "./content.js";
import { waypoints, lungIndex } from "./circulation.js";
import {
  cardiac,
  reaction,
  circuit,
  flowAt,
  advanceFlow,
  stepFlow,
} from "./physics.js";
const $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
camera.position.z = 30;
let renderer;
try {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
} catch {
  $("viewport").innerHTML =
    "<article>3D requires WebGL 2. Open this file in a browser with hardware acceleration enabled.</article>";
  throw Error("No WebGL2");
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.ariaLabel = "Interactive 3D model";
$("viewport").append(canvas);
const key = new T.DirectionalLight(0xffeee8, 2.65),
  rim = new T.DirectionalLight(0x99cdff, 2.2);
key.position.set(-4, 6, 5);
rim.position.set(4, 1, -3);
scene.add(key, rim, new T.HemisphereLight(0xffffff, 0x8698bf, 1.45));
const pivot = new T.Group(),
  roots = [0, 1, 2].map(() => new T.Group());
scene.add(pivot);
pivot.add(...roots);
const body = anatomy(roots[0]),
  flow = circulationOverlay(roots[0], waypoints),
  drawAtoms = molecules(roots[1]),
  drawCircuit = electronics(roots[2]);
let micro,
  inside = false,
  trace = null,
  tab = 0,
  name = "Heart",
  solo = false,
  labels = true,
  running = true,
  speed = 1,
  zoom = 1,
  w,
  h,
  beat = 0,
  breath = 0,
  phase = 0,
  dirty = true;
let defaults = {
  rate: 72,
  volume: 70,
  resp: 15,
  depth: 500,
  oxygen: 6,
  reacted: false,
  volts: 6,
  ohms: 12,
  closed: true,
};
const state = { ...defaults };
const tabs = [...document.querySelectorAll("nav button")];
function resize() {
  w = $("viewport").clientWidth;
  h = $("viewport").clientHeight;
  renderer.setSize(w, h);
  if (inside) micro.resize(w, h, renderer.getPixelRatio(), zoom);
  const height = solo
    ? {
        Heart: 2.12,
        Brain: 2.35,
        Lungs: 3.85,
        Stomach: 2.05,
        Liver: 2.95,
        Kidneys: 2.5,
        Intestines: 4.25,
      }[name]
    : tab === 0
      ? 9.9
      : 9;
  const span = trace
    ? Math.max(4.66, (3.75 * h) / w) / zoom
    : Math.max(height, ((solo ? height : tab ? 8.4 : 7.1) * h) / w) / zoom;
  Object.assign(camera, {
    left: (-span * w) / h / 2,
    right: (span * w) / h / 2,
    top: span / 2,
    bottom: -span / 2,
  });
  pivot.position.y = trace
    ? 0.56
    : !tab && !solo
      ? Math.min(4.38, 0.28 + Math.max(0, (span - 9.9) * 0.5))
      : 0;
  camera.updateProjectionMatrix();
  dirty = true;
}
new ResizeObserver(resize).observe($("viewport"));
function resetView() {
  zoom = 1;
  pivot.rotation.set(0, 0, 0);
  resize();
}
function show() {
  resize();
  roots.forEach((g, i) => {
    g.visible = i === tab;
    g.position.set(0, 0, 0);
  });
  const g = roots[0];
  g.children.forEach((child) => (child.visible = !solo || child.name === name));
  flow.overlay.visible = !!trace;
  body.vessels.visible = !trace;
  body.focus(name, !!trace);
  key.intensity = trace ? 1.15 : 2.65;
  rim.intensity = trace ? 1 : 2.2;
  $("exit-trace").hidden = !trace;
  $("cell-key").hidden = !trace || inside;
  $("inside").hidden =
    tab !== 0 || (!trace && !["Heart", "Lungs"].includes(name));
  $("inside").querySelector("span").textContent = inside
    ? trace
      ? "View route"
      : "Back to anatomy"
    : "Bloodstream";
  $("inside").setAttribute("aria-pressed", String(inside));
  $("inside").classList.toggle("active", inside);
  document.querySelector("main").classList.toggle("inside", inside);
  document.querySelector("footer small").textContent = inside
    ? "Drag to look around"
    : "Drag to rotate";
  canvas.ariaLabel = inside
    ? "Inside a blood vessel. Use arrow keys to look around."
    : "Interactive 3D model";
  if (solo) g.position.copy(g.getObjectByName(name).position).negate();
  $("labels").hidden = $("solo").hidden = tab !== 0 || !!trace || inside;
  $("labels").hidden ||= solo;
  $("labels").disabled = solo;
  $("solo").textContent = solo ? "Show body" : "Isolate";
  $("solo").title = solo ? "Show all organs" : "Isolate " + name.toLowerCase();
  $("labels").textContent = labels ? "Labels on" : "Labels off";
  $("labels").classList.toggle("active", labels && !solo);
  tabs.forEach((b, i) => b.classList.toggle("active", i === tab));
  $("tags").replaceChildren();
  if (!tab && labels && !solo && !trace && !inside)
    for (const k in organs) {
      const b = document.createElement("button");
      b.textContent = k;
      b.className = k === name ? "active" : "";
      b.onclick = () => select(k);
      $("tags").append(b);
    }
  dirty = true;
}
function select(k) {
  if (trace && k === name) return;
  endTrace();
  name = k;
  show();
  panel();
}
function leaders() {
  let html = "";
  for (const b of $("tags").children) {
    const k = b.textContent,
      [, , point, side] = organs[k];
    const p = new T.Vector3(...point)
      .applyMatrix4(pivot.matrixWorld)
      .project(camera);
    const x = ((p.x + 1) * w) / 2,
      y = ((1 - p.y) * h) / 2;
    const tx = w / 2 + side * Math.min(w / 2 - 49, h * 0.385),
      ty =
        h * (0.5 - point[1] / 11.4) +
        (k === "Kidneys" ? 9 : k === "Intestines" ? -9 : 0);
    b.style.left = tx + "px";
    b.style.top = ty + "px";
    if (x < 0 || x > w || y < 0 || y > h) continue;
    const color = k === name ? "#68efd0" : "#b4d6e5";
    html +=
      '<path d="M' +
      x +
      " " +
      y +
      " L" +
      (tx - side * 54) +
      " " +
      ty +
      " H" +
      tx +
      '" fill="none" stroke="' +
      color +
      '" opacity=".7"/><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="3.5" fill="' +
      color +
      '"/>';
  }
  $("lines").innerHTML = html;
}
const slider = (id, title, min, max, step, unit) =>
  `<label for="${id}" class="row">${title}<output id="${id}Out">${state[id]} ${unit}</output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${state[id]}" data-unit="${unit}">`;
function setRunning(value) {
  running = value;
  $("play").textContent = running ? "Ⅱ　Pause" : "▶　Play";
}

function toggleVessel(value) {
  inside = value;
  if (inside) micro ??= bloodstream();
  resetView();
  show();
  if (!trace) panel();
  else $("route-note").hidden = inside;
  $("info").parentElement.scrollTop = 0;
  window.scrollTo(0, 0);
}
$("inside").onclick = () => toggleVessel(!inside);
function endTrace() {
  if (inside) {
    inside = false;
    resetView();
  }
  if (!trace) return;
  trace = null;
  document.querySelector("main").classList.remove("tracing");
  $("play").disabled = false;
  resetView();
}

function startTrace() {
  inside = false;
  solo = false;
  trace = { seconds: 0, index: -1, answer: null };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) setRunning(false);
  document.querySelector("main").classList.add("tracing");
  resetView();
  show();
  panel();
  $("info").parentElement.scrollTop = 0;
  window.scrollTo(0, 0);
  $("exit-trace").focus({ preventScroll: true });
}

function updateTrace(forceCaption = false) {
  const { index, fraction, oxygen } = flowAt(trace.seconds);
  flow.move(index, fraction);
  if (!forceCaption && trace.index === index) return;
  trace.index = index;
  const point = waypoints[index];
  const atLung = index === lungIndex;
  const asking = atLung && !trace.answer;
  // At the prediction, describe incoming blood until the learner answers.
  const level = asking ? waypoints[index - 1].oxygen : oxygen;
  $("stage-count").textContent =
    "Step " + (index + 1) + " of " + waypoints.length;
  [...$("stage-steps").children].forEach((step, i) => {
    step.className = i === index ? "current" : i < index ? "past" : "";
  });
  $("stage-name").textContent = point.label;
  $("blood-oxygen").dataset.level = level;
  $("blood-oxygen").textContent = asking
    ? "Arrives with less oxygen"
    : level === "high"
      ? "More oxygen"
      : "Less oxygen";
  $("explanation").textContent = point.explanation;
  $("explanation").hidden = asking;
  $("prediction").hidden = !asking;
  $("feedback").hidden = !atLung || asking;
  $("feedback").textContent =
    trace.answer === "more"
      ? "Correct. Blood returns with more oxygen."
      : "Blood returns with more oxygen.";
  const focusAnswer =
    asking && [$("next"), $("play")].includes(document.activeElement);
  $("play").disabled = $("next").disabled = asking;
  if (focusAnswer) $("more").focus({ preventScroll: true });
  dirty = true;
}

function tracePanel() {
  $("info").append($("flow-panel").content.cloneNode(true));
  $("stage-steps").replaceChildren(
    ...waypoints.map(() => document.createElement("span")),
  );
  for (const id of ["previous", "next"]) {
    $(id).onclick = () => {
      setRunning(false);
      trace.seconds = stepFlow(trace.seconds, id === "next" ? 1 : -1);
      updateTrace();
    };
  }
  for (const id of ["more", "less"]) {
    $(id).onclick = () => {
      trace.answer = id;
      updateTrace(true);
      $("next").focus({ preventScroll: true });
    };
  }
  updateTrace();
}

$("exit-trace").onclick = () => {
  endTrace();
  show();
  panel();
  $("trace").focus({ preventScroll: true });
};

function panel() {
  const [system, desc] = organs[name];
  let controls = "",
    intro = "",
    tip = "";
  if (!tab) {
    intro = `<div class="row"><b>${trace ? "Blood flow" : system + " system"}</b><select id="organ" aria-label="Choose organ">${Object.keys(
      organs,
    )
      .map(
        (k) =>
          "<option " + (name === k ? "selected" : "") + ">" + k + "</option>",
      )
      .join("")}</select></div>`;
    if (trace) {
      $("info").innerHTML = intro;
      $("organ").onchange = (e) => select(e.target.value);
      tracePanel();
      return;
    }
    const launch =
      name === "Heart" || name === "Lungs"
        ? '<button id="trace"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="5" cy="6" r="3"/><circle cx="19" cy="18" r="3"/><path d="M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9"/></svg>Trace blood flow</button>'
        : "";
    if (inside) {
      $("info").innerHTML =
        intro +
        `<div class="row organ-title"><h1>Bloodstream</h1></div>
      <p>Red blood cells carry oxygen. Pause and turn the view to see the shallow dip on each side of a cell.</p>
      ` +
        launch +
        `
      <hr><h3>Inside a small vessel</h3>
      <p>The red discs move through liquid plasma. Look for a larger, pale white blood cell and tiny platelets that help blood clot.</p>
      ` +
        slider("rate", "Heart rate", 40, 160, 1, "bpm") +
        `
      <p>Watch how often the flow surges as you change the heart rate. Cells near the wall move more slowly.</p>
      <hr><b>Model limits</b><p>This magnified view spreads cells apart so you can see them. Speed, lighting and cell counts are illustrative.</p>`;
      $("organ").onchange = (e) => select(e.target.value);
      $("trace").onclick = startTrace;
      $("rate").oninput = (e) => {
        state.rate = Number(e.target.value);
        $("rateOut").textContent = state.rate + " bpm";
        dirty = true;
      };
      return;
    }
    intro += `<div class="row organ-title"><h1>${name}</h1>${launch}</div><p>${desc}</p>`;
    if (name === "Heart") {
      controls =
        slider("rate", "Heart rate", 40, 160, 1, "bpm") +
        slider("volume", "Stroke volume", 40, 120, 5, "mL");
      tip =
        "Set the heart rate to 144 bpm. With the same volume pumped per beat, what happens to the amount pumped each minute?";
    } else if (name === "Lungs") {
      controls =
        slider("resp", "Breathing rate", 6, 32, 1, "/ min") +
        slider("depth", "Air per breath", 250, 900, 50, "mL");
      tip =
        "Compare 10 breaths of 600 mL with 20 breaths of 300 mL. Total air moved is equal, but some air stays in the conducting airways on each breath.";
    } else {
      controls =
        '<button id="focus">' +
        (solo ? "Show body" : "Isolate " + name.toLowerCase()) +
        "</button>";
      tip = {
        Kidneys:
          "Rotate to the back to find the kidneys behind the digestive organs.",
        Brain:
          "Select the lungs and change the breathing rate. In your body, the brainstem helps set this rhythm.",
        Liver:
          "Switch to Chemistry to see how cells use glucose released by the liver.",
        Stomach:
          "Find the intestines below the stomach. Follow the route food takes as digestion continues.",
        Intestines:
          "Choose Liver to see where many nutrients travel after absorption.",
      }[name];
    }
  } else if (tab === 1) {
    intro =
      "<b>Biochemistry</b><h1>Cellular respiration</h1><p>Cells use oxygen to break down glucose and transfer energy to ATP. Each cluster represents one molecule. White is hydrogen, red is oxygen and slate is carbon.</p>";
    controls =
      slider("oxygen", "Oxygen molecules", 1, 6, 1, "O₂") +
      '<button id="react">' +
      (state.reacted ? "Restore reactants" : "Run reaction") +
      "</button>";
    tip =
      "Try five oxygen molecules, then six. This counting model requires a complete batch. It omits intermediate reactions and alternative pathways. Atom positions only illustrate counts.";
  } else {
    intro =
      "<b>Electricity</b><h1>Simple circuit</h1><p>A battery provides voltage. Close the switch to drive current through the resistor. The moving dots follow conventional current from + to − outside the battery.</p>";
    controls =
      slider("volts", "Voltage", 0, 12, 1, "V") +
      slider("ohms", "Resistance", 4, 40, 2, "Ω") +
      '<button id="switch">' +
      (state.closed ? "Open switch" : "Close switch") +
      "</button>";
    tip =
      "Double the resistance at a fixed voltage. Watch the current and compare the power dissipated as heat. This model assumes ideal wires and a fixed resistance.";
  }
  $("info").innerHTML =
    intro +
    '<article id="reading"></article><div class="row"><h3>' +
    (controls.startsWith("<label") ? "Experiment" : "View") +
    '</h3><button id="reset">Reset</button></div>' +
    controls +
    "<hr><b>Try it</b><p>" +
    tip +
    "</p>";
  if ($("organ")) $("organ").onchange = (e) => select(e.target.value);
  if ($("trace")) $("trace").onclick = startTrace;
  if ($("focus")) $("focus").onclick = () => $("solo").click();
  if ($("switch"))
    $("switch").onclick = () => {
      state.closed = !state.closed;
      panel();
    };
  if ($("react"))
    $("react").onclick = () => {
      state.reacted = !state.reacted;
      panel();
    };
  $("reset").onclick = () => {
    Object.assign(state, defaults);
    solo = false;
    labels = true;
    resetView();
    show();
    panel();
  };
  document.querySelectorAll("input").forEach(
    (el) =>
      (el.oninput = () => {
        state[el.id] = Number(el.value);
        $(el.id + "Out").textContent = el.value + " " + el.dataset.unit;
        if (tab === 1) {
          state.reacted = false;
          $("react").textContent = "Run reaction";
        }
        read();
      }),
  );
  read();
}
function read() {
  const s = state;
  let result;
  if (tab === 1) {
    const counts = s.reacted
      ? reaction(1, s.oxygen)
      : { glucose: 1, oxygen: s.oxygen };
    drawAtoms(counts);
    result =
      '<b>Net reaction</b><h3 style="margin:12px 0">C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O</h3>' +
      (counts.batches
        ? "6 carbon dioxide + 6 water molecules"
        : s.reacted
          ? "Insufficient oxygen. Add " + (6 - s.oxygen) + " more O₂."
          : "1 glucose + " + s.oxygen + " oxygen molecules");
  } else if (tab === 2) {
    const { current, power } = circuit(s.volts, s.ohms, s.closed);
    result =
      "<b>" +
      (s.closed ? "Closed • I = V / R" : "Open • no current") +
      "</b><div><em>" +
      current.toFixed(2) +
      "</em> A　" +
      power.toFixed(2) +
      " W</div>";
  } else if (name === "Heart" || name === "Lungs") {
    const isHeart = name === "Heart";
    result =
      '<div class="row"><b>' +
      (isHeart ? "Cardiac output" : "Minute ventilation") +
      "</b><small>Model</small></div><em>" +
      (isHeart ? cardiac(s.rate, s.volume) : (s.resp * s.depth) / 1000).toFixed(
        2,
      ) +
      '</em> L/min<svg viewBox="0 0 300 56" preserveAspectRatio="none"><path stroke="#304458" d="M0 28H300 M0 10H300 M0 46H300"/><path id="wave" fill="none" stroke="#68efd0" stroke-width="2"/></svg><small>' +
      (isHeart
        ? "Heart rate × volume per beat"
        : "Breaths per minute × air per breath") +
      "</small>";
  } else result = "<b>System</b><h3>" + organs[name][0] + "</h3>";
  $("reading").innerHTML = result;
  dirty = true;
}
function frame(now) {
  const dt =
    running && !document.hidden
      ? Math.min(0.1, (now - last) / 1000) * speed
      : 0;
  last = now;
  if (trace && dt) {
    const { seconds, stop } = advanceFlow(trace.seconds, dt, !!trace.answer);
    trace.seconds = seconds;
    if (stop) setRunning(false);
    updateTrace();
  }
  beat += (dt * state.rate) / 60;
  breath += (dt * state.resp) / 60;
  body.animate(beat, breath, state.depth);
  const current = circuit(state.volts, state.ohms, state.closed).current;
  phase = (phase + dt * current * 0.21) % 1;
  if (tab === 2) drawCircuit(phase, current, state.closed);
  if (tab === 1 && running)
    roots[1].children.forEach(
      (g, i) => (g.rotation.y += dt * (0.35 + i * 0.014)),
    );
  if ($("wave") && (running || dirty)) {
    let path = "";
    for (let x = 0; x <= 300; x++) {
      const t = (beat + 100 - ((300 - x) * state.rate) / 4500) % 1;
      const peak = (a, b) => Math.exp(-((t - a) ** 2) / b);
      const val =
        name === "Heart"
          ? 23 * peak(0.3, 0.00055) -
            9 * peak(0.35, 0.0008) +
            6 * peak(0.62, 0.006) +
            3 * peak(0.13, 0.002)
          : state.depth *
            0.023 *
            Math.sin(
              2 *
                Math.PI *
                (breath - (x * -state.resp) / 1800 - state.resp / 6),
            );
      path += (x ? "L" : "M") + x + " " + (28 - val).toFixed(1);
    }
    $("wave").setAttribute("d", path);
  }
  if (
    dirty ||
    (running && !(solo && !inside && !["Heart", "Lungs"].includes(name)))
  ) {
    if (inside) {
      const level = trace ? $("blood-oxygen").dataset.level : "high";
      micro.draw(renderer, dt, beat, level, pivot.rotation);
    } else {
      if (trace) flow.faceCamera();
      renderer.render(scene, camera);
    }
  }
  if (dirty) leaders();
  dirty = false;
  requestAnimationFrame(frame);
}
tabs.forEach(
  (b, i) =>
    (b.onclick = () => {
      endTrace();
      tab = i;
      solo = false;
      resetView();
      show();
      panel();
      $("info").parentElement.scrollTop = 0;
    }),
);
$("labels").onclick = () => {
  labels = !labels;
  show();
};
$("solo").onclick = () => {
  solo = !solo;
  resetView();
  show();
  panel();
};
$("help").onclick = () => $("helpDialog").showModal();
document.querySelector("dialog").id = "helpDialog";
$("close").onclick = () => $("helpDialog").close();
$("play").onclick = () => setRunning(!running);
$("speed").onclick = () => {
  speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1;
  $("speed").textContent = speed + "×";
};
function scale(f) {
  zoom = T.MathUtils.clamp(zoom * f, inside ? 0.7 : 0.43, inside ? 2 : 3);
  resize();
}
$("plus").onclick = () => scale(1.25);
$("minus").onclick = () => scale(0.8);
$("home").onclick = resetView;
canvas.onwheel = (e) => {
  e.preventDefault();
  scale(Math.exp(-0.001 * e.deltaY));
};
function turn(x, y) {
  pivot.rotation.order = "YXZ";
  pivot.rotation.y += x;
  if (inside)
    pivot.rotation.y = T.MathUtils.clamp(pivot.rotation.y, -1.32, 1.32);
  pivot.rotation.x = T.MathUtils.clamp(pivot.rotation.x + y, -1.4, 1.4);
  dirty = true;
}
canvas.onkeydown = (e) => {
  const d = {
    ArrowLeft: [-0.15, 0],
    ArrowRight: [0.15, 0],
    ArrowUp: [0, -0.15],
    ArrowDown: [0, 0.15],
  }[e.key];
  if (d) {
    e.preventDefault();
    turn(...d);
  }
};
let drag;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY, 0];
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  let dx = e.clientX - drag[0],
    dy = e.clientY - drag[1];
  drag = [e.clientX, e.clientY, drag[2] + Math.hypot(dx, dy)];
  turn(dx * 0.009, dy * 0.009);
};
canvas.onpointercancel = () => (drag = null);
canvas.onpointerup = (e) => {
  const click = drag && drag[2] < 6;
  drag = null;
  if (!click || tab || solo || inside || trace) return;
  const r = canvas.getBoundingClientRect(),
    ray = new T.Raycaster();
  ray.setFromCamera(
    new T.Vector2(
      (2 * (e.clientX - r.left)) / w - 1,
      1 - (2 * (e.clientY - r.top)) / h,
    ),
    camera,
  );
  let obj = ray.intersectObjects(
    roots[0].children.filter((g) => g.name in organs),
  )[0]?.object;
  if (obj) {
    while (obj.parent !== roots[0]) obj = obj.parent;
    select(obj.name);
  }
};
let last = performance.now();
resize();
show();
panel();
requestAnimationFrame(frame);

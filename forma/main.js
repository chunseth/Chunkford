import "./install.js";
import * as T from "three";
import { molecules, electronics, circulationOverlay } from "./models.js";
import { bloodstream } from "./bloodstream.js";
import { anatomy } from "./anatomy.js";
import { icon } from "./icons.js";
import { challenges } from "./challenges.js";
import { organs, description, systems, colors } from "./content.js";
import { waypoints, lungIndex } from "./circulation.js";
import {
  cardiac,
  reaction,
  ventilation,
  atoms,
  network,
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
  dirty = true;
let defaults = {
  rate: 72,
  volume: 70,
  resp: 15,
  depth: 500,
  glucose: 1,
  oxygen: 6,
  reacted: false,
  volts: 6,
  ohms: 12,
  closed: true,
  second: 12,
  layout: "single",
};
const state = { ...defaults };
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const saved = {
  read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem("forma." + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem("forma." + key, JSON.stringify(value));
    } catch {}
  },
};
let deep = saved.read("depth", false) === true,
  system = "Overview",
  quiz = false;
const completed = new Set([].concat(saved.read("completed", [])));
const topics = Object.keys(challenges),
  modes = Object.keys(systems);
const topic = () => (tab ? topics[10 + tab] : organs[name][0]);
const lessonKey = (key = topic()) => key + Number(deep);
const anatomical = () => !tab && !trace && !inside;
const female = () => systems.Reproductive.indexOf(name) < 3;
const diagram = () =>
  system === "Integumentary" || (system === "Reproductive" && female());
function parts() {
  if (system === "Reproductive")
    return systems.Reproductive.slice(female() ? 0 : 3, female() ? 3 : 6);
  return systems[system];
}
const main = document.querySelector("main");
const detail = $("info").parentElement;
const container = $("viewport").parentElement;
const tabs = [...document.querySelectorAll("nav button")];
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
$("loading").remove();
function systemList() {
  const html = modes
    .map(
      (s, i) =>
        `<button data-system="${s}" aria-pressed="${s === system}" style="--color:${colors[i]}">${icon(s)}${s === "Overview" ? "All systems" : s}${completed.has(lessonKey(s)) ? icon("check") : ""}</button>`,
    )
    .join("");
  $("rail").innerHTML = "<h2>Body systems</h2>" + html;
  $("choices").innerHTML = html;
  $("systems").innerHTML =
    icon("Integumentary") +
    (system === "Overview" ? "All systems" : system) +
    icon("down");
}
function newLesson() {
  detail.scrollTop = 0;
  main.classList.remove("large");
  $("grip").setAttribute("aria-expanded", "false");
  $("grip").ariaLabel = "Expand lesson";
}
function browse(s, structure = systems[s][0]) {
  hunt = null;
  endTrace();
  tab = 0;
  system = s;
  name = structure;
  quiz = solo = false;
  labels = true;
  if (s !== "Overview") body.loadSystems();
  newLesson();
  show(true);
  panel();
}
for (const list of [$("rail"), $("choices")])
  list.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const s = b.dataset.system;
    $("drawer").close();
    browse(s);
    if (list === $("rail"))
      list.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  };
$("systems").onclick = () => $("drawer").showModal();
$("dismiss").onclick = () => $("drawer").close();
for (const id of ["basic", "deep"])
  $(id).onclick = () => {
    deep = id === "deep";
    saved.write("depth", deep);
    systemList();
    if (trace) updateTrace(true);
    else panel();
    syncDepth();
    detail.scrollTop = 0;
  };
function syncDepth() {
  $("basic").setAttribute("aria-pressed", !deep);
  $("deep").setAttribute("aria-pressed", deep);
}
syncDepth();
const framing = {
  Overview: [9.95, 0.28, 7.2],
  Circulatory: [10, 0.28, 7.2],
  Respiratory: [6, 0, 5.5],
  Nervous: [3.65, -3.33, 3.9],
  Digestive: [7.9, 1.22, 6.2],
  Skeletal: [19.6, 4.4, 10],
  Muscular: [19.6, 4.4, 10],
  Urinary: [5.45, 2.8, 4.6],
  Endocrine: [8, -0.55, 4.7],
  Lymphatic: [5.5, 0.3, 5],
  Integumentary: [6.9, -0.27, 8],
  Reproductive: [3.95, 4.35, 4.9],
};
const framingCache = {};
const anchors = new Map();
// Project the closest real surface point to each authored label target.
function anchor(k) {
  if (!anchors.has(k)) {
    const node = body.nodes[k];
    const target = new T.Vector3(...organs[k][2]);
    let best = Infinity;
    const hit = target.clone(),
      point = new T.Vector3();
    node.updateWorldMatrix(true, true);
    const local = roots[0].matrixWorld.clone().invert();
    node.traverse((m) => {
      if (!m.geometry) return;
      const transform = local.clone().multiply(m.matrixWorld);
      const a = m.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        point.fromBufferAttribute(a, i).applyMatrix4(transform);
        const d = point.distanceToSquared(target);
        if (d < best) {
          best = d;
          hit.copy(point);
        }
      }
    });
    anchors.set(k, hit);
  }
  return anchors.get(k).clone();
}
function focusBounds() {
  if (!framingCache[name]) {
    const node = body.nodes[name],
      box = new T.Box3();
    node.updateWorldMatrix(true, true);
    const local = new T.Matrix4().copy(roots[0].matrixWorld).invert();
    node.traverse((m) => {
      if (!m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(
        m.geometry.boundingBox
          .clone()
          .applyMatrix4(local.clone().multiply(m.matrixWorld)),
      );
    });
    const size = box.getSize(new T.Vector3());
    framingCache[name] = {
      center: box.getCenter(new T.Vector3()),
      span: Math.max(size.x, size.y, size.z) * 1.52,
    };
  }
  return framingCache[name];
}
function resize() {
  w = $("viewport").clientWidth;
  h = $("viewport").clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  if (inside) micro.resize(w, h, renderer.getPixelRatio(), zoom);
  let [height, offset, width] = trace
    ? [4.85, 0.56, 4.25]
    : tab
      ? [9, 0, 8.55]
      : solo
        ? [focusBounds().span, 0, focusBounds().span]
        : system === "Reproductive" && female()
          ? [5.2, 0.22, 7.95]
          : framing[system];
  const span = Math.max(height, (width * h) / w) / zoom;
  Object.assign(camera, {
    left: (-span * w) / h / 2,
    right: (span * w) / h / 2,
    top: span / 2,
    bottom: -span / 2,
  });
  pivot.position.y = 0;
  if (!tab) {
    if (!solo && !trace && ["Overview", "Circulatory"].includes(system))
      offset = Math.min(4.38, offset + Math.max(0, (span - height) * 0.5));
    roots[0].position.set(0, offset, 0);
    if (solo) roots[0].position.copy(focusBounds().center).negate();
  }
  camera.updateProjectionMatrix();
  dirty = true;
}
new ResizeObserver(resize).observe($("viewport"));
function resetView() {
  zoom = 1;
  pivot.rotation.set(0, 0, 0);
  resize();
}
let spinning = false;
const staticView = () =>
  anatomical() &&
  (solo
    ? !["Heart", "Lungs"].includes(name)
    : !parts().some((k) => ["Heart", "Lungs"].includes(k)));
function show(reset = false) {
  main.classList.toggle("lab", !!tab);
  main.classList.toggle("hunting", !!hunt);
  main.classList.toggle("inside", inside);
  main.classList.toggle("tracing", !!trace);
  const filtered = system !== "Overview" && !trace;
  const visible = new Set(trace ? systems.Overview : parts());
  if (!filtered || !diagram()) visible.add("Shell");
  if (!trace && system === "Skeletal") visible.add("Other bones");
  if (!trace && system === "Muscular") visible.add("Other muscles");
  roots.forEach((g, i) => (g.visible = i === tab));
  roots[0].children.forEach(
    (child) =>
      (child.visible = solo ? child.name === name : visible.has(child.name)),
  );
  flow.overlay.visible = !!trace;
  body.vessels.visible = !trace && !filtered;
  for (const mesh of body.nodes.Shell.children) {
    if (mesh === body.vessels) continue;
    mesh.visible =
      !filtered ||
      mesh.name === "skin" ||
      (mesh.name === "bone" && ["Muscular", "Circulatory"].includes(system));
  }
  body.focus(hunt && !hunt.solved ? "" : name, !!trace, filtered);
  key.intensity = trace ? 1.15 : 2.65;
  rim.intensity = trace ? 1 : 2.2;
  $("exit-trace").hidden = !trace;
  $("cell-key").hidden = !trace || inside;
  $("inside").hidden =
    !!hunt ||
    !!tab ||
    (!trace && !["Heart", "Lungs", "Arteries", "Veins"].includes(name));
  const insideText = inside
    ? trace
      ? "View route"
      : "Back to anatomy"
    : "Bloodstream";
  $("inside").querySelector("span").textContent = insideText;
  $("inside").ariaLabel = insideText;
  $("inside").setAttribute("aria-pressed", inside);
  $("inside").classList.toggle("active", inside);
  document.querySelector("footer small").innerHTML =
    icon("rotate") + (inside ? "Drag to look around" : "Drag to rotate");
  canvas.ariaLabel =
    (inside
      ? "Inside a blood vessel"
      : tab === 1
        ? "Molecules"
        : tab === 2
          ? "Electrical circuit"
          : trace
            ? "Blood flow"
            : name) + ". Use arrow keys to rotate.";
  container.classList.toggle("has-vessel", !$("inside").hidden);
  $("systems").hidden = !!tab || !!trace || inside;
  $("labels").hidden = !!hunt || !anatomical() || solo;
  $("solo").hidden = !!hunt || !anatomical();
  $("solo").setAttribute("aria-pressed", solo);
  $("solo").innerHTML =
    icon("solo") + "<span>" + (solo ? "Show body" : "Isolate") + "</span>";
  $("solo").ariaLabel = $("solo").title = solo
    ? "Show body"
    : "Isolate " + name.toLowerCase();
  $("labels").innerHTML =
    icon("labels") +
    "<span>" +
    (labels ? "Labels on" : "Labels off") +
    "</span>";
  $("labels").ariaLabel = $("labels").title = labels
    ? "Hide labels"
    : "Show labels";
  $("labels").setAttribute("aria-pressed", labels);
  $("legend").hidden = !tab;
  $("legend").classList.toggle("electric", tab === 2);
  tabs.forEach((b, i) => b.setAttribute("aria-pressed", i === tab));
  systemList();
  $("tags").replaceChildren();
  if (anatomical() && labels && !solo)
    for (const k of parts()) {
      const b = document.createElement("button");
      b.dataset.part = k;
      b.textContent =
        hunt && (!hunt.solved || k !== name) ? parts().indexOf(k) + 1 : k;
      b.setAttribute("aria-pressed", k === name && (!hunt || hunt.solved));
      if (hunt) b.ariaLabel = "Marker " + b.textContent;
      b.onclick = () => select(k, true);
      $("tags").append(b);
    }
  if (reset) spinning = false;

  updatePlay();
  if (reset) resetView();
  else resize();
}
function select(k, tag = false) {
  if (hunt) return guess(k);
  if (trace && k === name) return;
  endTrace();
  const change = !systems[system].includes(k);
  const swap = system === "Reproductive" && !parts().includes(k);
  if (change) {
    system = organs[k][0];
    body.loadSystems();
  }
  name = k;
  quiz = false;
  show(change || swap || solo);
  panel();
  detail.scrollTop = 0;
  if (tag)
    [...$("tags").children]
      .find((b) => b.textContent === k)
      ?.focus({ preventScroll: true });
  else if ($("organ")) $("organ").focus({ preventScroll: true });
}
function leaders() {
  const rows = [...$("tags").children].map((b) => {
    const k = b.dataset.part;
    const side = organs[k][3];
    const p = anchor(k).applyMatrix4(roots[0].matrixWorld).project(camera);
    const x = ((p.x + 1) * w) / 2,
      y = ((1 - p.y) * h) / 2;
    const mx = b.offsetWidth / 2 + 10;
    const tx =
      w / 2 + side * Math.min(w / 2 - mx, Math.max(w * 0.335, h * 0.34));
    return { b, k, x, y, tx, side };
  });
  let html = "";
  for (const side of [-1, 1]) {
    const stack = rows.filter((r) => r.side === side).sort((a, b) => a.y - b.y);
    const inset = h > 510 ? 90 : Math.min(75, Math.max(68, h * 0.21));
    const gap = Math.min(48, (h - 2 * inset) / Math.max(1, stack.length - 1));
    let last = inset - gap;
    stack.forEach(({ b, k, x, y, tx }, i) => {
      const ty = Math.max(
        last + gap,
        Math.min(y, h - inset - gap * (stack.length - 1 - i)),
      );
      last = ty;
      b.style.left = tx + "px";
      b.style.top = ty + "px";
      if (x < 0 || x > w || y < 0 || y > h) return;
      const color =
        k === name && (!hunt || hunt.solved) ? "#63f2ce" : "#b5d5e5";
      const elbow = tx - side * (b.offsetWidth / 2 + Math.min(24, w * 0.026));
      html += `<path d="M${x} ${y} L${elbow} ${ty} H${tx}" fill="none" stroke="${color}" opacity=".78"/><circle cx="${x}" cy="${y}" r="3.3" stroke="${color}" stroke-opacity=".28" stroke-width="6" fill="${color}"/>`;
    });
  }
  $("lines").innerHTML = html;
}
const slider = (id, title, min, max, step, unit) =>
  `<div class="control"><label for="${id}" class="row">${title}<output id="${id}Out">${state[id]} ${unit}</output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${state[id]}" data-unit="${unit}"></div>`;
function setRunning(value) {
  running = value;
  updatePlay();
}
function updatePlay() {
  const value = staticView() ? spinning : running;
  const action = value ? "Pause" : staticView() ? "Rotate" : "Play";
  $("play").innerHTML =
    icon(value ? "pause" : staticView() ? "rotate" : "play") +
    "<span>" +
    action +
    "</span>";
  $("play").ariaLabel = action;
}
function toggleVessel(value) {
  inside = value;
  quiz = false;
  newLesson();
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
  quiz = false;
  newLesson();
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

// A round uses the parts currently on screen, including either reproductive view.
let hunt = null;
function startHunt() {
  const order = parts().slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  hunt = { order, index: 0, solved: false };
  solo = quiz = false;
  labels = true;
  newLesson();
  show(true);
  panel();
  $("hunt-title").focus({ preventScroll: true });
}
function huntPanel() {
  const { order, index, solved } = hunt;
  const target = order[index],
    last = index === order.length - 1;
  $("info").innerHTML =
    `<div class="row"><h3>${icon("target")} Find it in 3D</h3><button id="finish">Exit</button></div>
    <progress max="${order.length}" value="${index + Number(solved)}" aria-label="Parts found"></progress>
    <div id="round" role="status">
      <small>${index + Number(solved)} of ${order.length} found</small>
      <h2 id="hunt-title" tabindex="-1">${solved ? (last ? "You found them all!" : "You found it!") : "Find the " + target.toLowerCase()}</h2>
      <p id="clue">${solved ? description(target, deep) : "Tap a number or the part itself. Drag to look from a different angle."}</p>
    </div>
    ${solved ? `<button class="primary" id="another">${last ? "Explore " + target.toLowerCase() : "Next part"}${icon("next")}</button>` : '<button id="hint">Show a clue</button>'}`;
  $("finish").onclick = () => {
    hunt = null;
    show();
    panel();
    detail.scrollTop = 0;
    $("organ").focus({ preventScroll: true });
  };
  if ($("hint"))
    $("hint").onclick = () => {
      $("clue").textContent = description(target, deep);
      $("hint").hidden = true;
    };
  if ($("another"))
    $("another").onclick = () => {
      if (last) {
        $("finish").click();
        return;
      }
      hunt.index++;
      hunt.solved = false;
      detail.scrollTop = 0;
      show(true);
      panel();
      $("hunt-title").focus({ preventScroll: true });
    };
}
function guess(k) {
  if (hunt.solved) return;
  if (k !== hunt.order[hunt.index]) {
    const b = [...$("tags").children].find((b) => b.dataset.part === k);
    b.classList.add("miss");
    $("clue").textContent =
      "That’s the " + k.toLowerCase() + ". Try another part.";
    return;
  }
  hunt.solved = true;
  name = k;
  show();
  panel();
  detail.scrollTop = 0;
  $("another").focus({ preventScroll: true });
}

function organPicker() {
  const options = Object.keys(organs)
    .map((k) => `<option ${k === name ? "selected" : ""}>${k}</option>`)
    .join("");
  return `<div class="picker"><h1>${name}</h1>${icon("down")}<select id="organ" aria-label="Choose organ">${options}</select></div>`;
}
function connectPicker() {
  if ($("organ")) $("organ").onchange = (e) => select(e.target.value);
}
function titleRow() {
  const systemName = topic();
  const label =
    tab === 1
      ? "Cellular respiration"
      : tab === 2
        ? "Electric circuits"
        : inside
          ? "Bloodstream"
          : "";
  return (
    `<div class="row title">${label ? `<h1>${label}</h1>` : organPicker()}<button id="challenge" aria-pressed="${quiz}">${icon(quiz ? "prev" : "quiz")}${quiz ? "Explore" : completed.has(lessonKey()) ? "Review" : "Challenge"}</button></div>` +
    (!tab
      ? `<div class="subject" style="color:${colors[modes.indexOf(systemName)]}">${icon(systemName)}${systemName} system${diagram() ? " · Diagram" : ""}</div>`
      : "")
  );
}
function progress() {
  return topics.filter((k) => completed.has(lessonKey(k))).length;
}
function quizPanel() {
  const [q, answer, b, c, why] = challenges[topic()][Number(deep)];
  const options = [answer, b, c];
  const at = (topics.indexOf(topic()) + Number(deep) + 1) % 3;
  const ordered = options.slice(at).concat(options.slice(0, at));
  const count = progress();
  return `<div class="quiz"><div class="row"><h3>${deep ? "In depth" : "Basics"} challenge</h3><small id="score">${count} / ${topics.length} solved</small></div>
  <progress value="${count}" max="${topics.length}" aria-label="Solved challenges"></progress>
  <h2>${q}</h2>${ordered.map((v, i) => `<button class="answer" data-correct="${v === answer}"><span>${"ABC"[i]}</span>${v}</button>`).join("")}
  <p id="response" role="status"></p><button class="primary" id="continue" hidden>Next challenge ${icon("next")}</button></div>`;
}
function bindQuiz() {
  const key = lessonKey(),
    currentTopic = topic();
  for (const button of document.querySelectorAll(".answer"))
    button.onclick = () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      const correct = button.dataset.correct === "true";
      button.classList.add(correct ? "right" : "wrong");
      button.setAttribute("aria-disabled", "true");
      button.firstElementChild.innerHTML = icon(correct ? "check" : "close");
      if (!correct) {
        $("response").textContent =
          "Try another answer. You can also choose Explore to look for clues.";
        return;
      }
      completed.add(key);
      saved.write("completed", [...completed]);
      systemList();
      for (const b of document.querySelectorAll(".answer"))
        b.setAttribute("aria-disabled", "true");
      $("score").textContent = progress() + " / " + topics.length + " solved";
      document.querySelector("progress").value = progress();
      $("response").innerHTML =
        "<b>That’s right!</b> " + challenges[currentTopic][Number(deep)][4];
      $("continue").hidden = false;
      if (progress() === topics.length)
        $("continue").textContent = "Level complete · Back to lab";
      $("continue").scrollIntoView({ block: "nearest" });
    };
  $("continue").onclick = () => {
    const i = topics.indexOf(currentTopic);
    const next = [...topics.slice(i + 1), ...topics.slice(0, i)].find(
      (t) => !completed.has(lessonKey(t)),
    );
    if (!next) {
      quiz = false;
      panel();
      detail.scrollTop = 0;
      return;
    }
    if (systems[next]) browse(next);
    else tabs[next === "Chemistry" ? 1 : 2].click();
    quiz = true;
    expand(true);
    panel();
    detail.scrollTop = 0;
    $("challenge").focus({ preventScroll: true });
  };
}
const visibility = new IntersectionObserver(
  ([entry]) => {
    if (entry.target === $("reading")) $("live").hidden = entry.isIntersecting;
  },
  { root: detail, threshold: 0 },
);
function panel() {
  visibility.disconnect();
  $("live").hidden = true;
  if (hunt) {
    huntPanel();
    return;
  }
  if (trace) {
    $("info").innerHTML =
      '<div class="row"><h3>Blood flow</h3>' + organPicker() + "</div>";
    connectPicker();
    tracePanel();
    return;
  }
  const s = state;
  const heart = name === "Heart";
  const breathing = name === "Lungs";
  const route =
    '<button class="primary" id="trace">' +
    icon("trace") +
    "Trace blood flow" +
    icon("next") +
    "</button>";
  const reset =
    '<div class="row experiment"><h3>Experiment</h3><button id="reset">' +
    icon("home") +
    "Reset</button></div>";
  const meter = '<article id="reading" aria-live="polite"></article>';
  const rate = slider("rate", "Heart rate", 40, 160, 1, "bpm");
  let text = "",
    work = "";
  if (inside) {
    text =
      "Red blood cells carry oxygen. Pause and turn the view to see the shallow dip on each side of a cell.";
    work =
      route +
      reset +
      rate +
      "<p>Change the heart rate and watch how often the flow surges. Look for a pale white blood cell and the tiny platelets that help blood clot.</p><small>Illustration · Cell spacing and speed are exaggerated for visibility.</small>";
  } else if (tab === 1) {
    text = deep
      ? "Aerobic respiration transfers energy from glucose to ATP. The overall equation combines many reactions into one step."
      : "Cells use sugar and oxygen to release energy. Try changing how much oxygen the cells get.";
    work =
      meter +
      reset +
      slider("glucose", "Glucose molecules", 1, 2, 1, "") +
      slider("oxygen", "Oxygen molecules", 0, 12, 1, "") +
      '<button class="primary" id="react"></button><p class="note">Each cluster stands for one molecule. The model counts whole batches and leaves out bonds and intermediate steps.</p>';
  } else if (tab === 2) {
    text = deep
      ? "In series the current is the same through both resistors. In parallel each closed branch gets the full battery voltage."
      : "A battery pushes electric charge around a loop. Try opening a switch or adding a second path.";
    work =
      '<div class="seg layouts" role="group" aria-label="Circuit type">' +
      ["single", "series", "parallel"]
        .map(
          (k) =>
            `<button data-layout="${k}" aria-pressed="${s.layout === k}">${k[0].toUpperCase() + k.slice(1)}</button>`,
        )
        .join("") +
      "</div>" +
      meter +
      reset +
      slider("volts", "Voltage", 0, 12, 1, "V") +
      slider(
        "ohms",
        s.layout === "single" ? "Resistance" : "Resistor A",
        4,
        40,
        2,
        "Ω",
      ) +
      (s.layout === "single"
        ? ""
        : slider("second", "Resistor B", 4, 40, 2, "Ω")) +
      '<button class="primary" id="switch"></button><p class="note">Ideal wires and fixed resistances. Dots show conventional current from + to − outside the battery. Their speed and the resistor glow are illustrative.</p>';
  } else {
    text = description(name, deep);
    if (heart || breathing) {
      work =
        meter +
        reset +
        (heart
          ? rate +
            slider(
              "volume",
              deep ? "Stroke volume" : "Blood per beat",
              40,
              120,
              5,
              "mL",
            )
          : slider("resp", "Breathing rate", 6, 32, 1, "/ min") +
            slider("depth", "Air per breath", 250, 900, 50, "mL")) +
        route +
        (breathing
          ? '<div id="compare"><h3>Which moves more air?</h3><p>Compare two ways to breathe in one minute.</p><div class="pair"><button data-breath="10">10 × 600 mL</button><button data-breath="20">20 × 300 mL</button></div><button id="equal">They move the same amount</button><p id="result" role="status"></p></div>'
          : "");
    } else {
      const group = organs[name][0],
        members = systems[group];
      const isRep = group === "Reproductive";
      work =
        (isRep
          ? `<div class="seg layouts"><button data-rep="Uterus" aria-pressed="${female()}">Female</button><button data-rep="Testes" aria-pressed="${!female()}">Male</button></div>`
          : "") +
        `<div class="pair view"><button id="focus">${icon("solo")}${solo ? "Show body" : "Isolate"}</button><button id="turn">${icon("rotate")}Turn over</button></div>
        <div class="row experiment"><h3>Explore this system</h3><button id="reset">${icon("home")}Reset</button></div>
        <div class="members">${(isRep ? parts() : members).map((k) => `<button data-member="${k}" aria-pressed="${k === name}">${k}${icon(k === name ? "check" : "next")}</button>`).join("")}</div>` +
        (group === "Circulatory" ? route : "") +
        (diagram()
          ? '<p class="note">Enlarged diagram. Colors and proportions are simplified.</p>'
          : '<p class="note">Selected structures from the 3D atlas. Isolate a part and drag to see it from a new angle.</p>');
    }
  }
  if (anatomical() && !quiz)
    work += `<button id="find">${icon("target")}Find it in 3D${icon("next")}</button>`;
  $("info").innerHTML =
    titleRow() +
    (quiz ? quizPanel() : '<p class="description">' + text + "</p>" + work);
  if ($("reading") && tab !== 1) visibility.observe($("reading"));
  connectPicker();
  $("challenge").onclick = () => {
    quiz = !quiz;
    expand(quiz);
    panel();
    detail.scrollTop = 0;
    $("challenge").focus({ preventScroll: true });
  };
  if (quiz) {
    bindQuiz();
    read();
    return;
  }
  if ($("trace")) $("trace").onclick = startTrace;
  if ($("find")) $("find").onclick = startHunt;
  if ($("focus")) $("focus").onclick = () => $("solo").click();
  if ($("turn")) $("turn").onclick = () => turn(Math.PI, 0);
  document
    .querySelectorAll("[data-member]")
    .forEach((b) => (b.onclick = () => browse(topic(), b.dataset.member)));
  document
    .querySelectorAll("[data-rep]")
    .forEach((b) => (b.onclick = () => browse("Reproductive", b.dataset.rep)));
  document.querySelectorAll("[data-layout]").forEach(
    (b) =>
      (b.onclick = () => {
        s.layout = b.dataset.layout;
        panel();
        document
          .querySelector('[data-layout="' + s.layout + '"]')
          .focus({ preventScroll: true });
      }),
  );
  if ($("compare"))
    for (const button of document.querySelectorAll("#compare button"))
      button.onclick = () => {
        const a = ventilation(10, 600),
          b = ventilation(20, 300);
        $("result").textContent =
          (button.id === "equal" ? "Exactly! " : "Compare the totals. ") +
          "Both move " +
          a +
          " L/min. Air in the conducting airways (dead space) doesn’t exchange gases, so equal totals can give different gas exchange.";
        document
          .querySelectorAll("[data-breath]")
          .forEach(
            (el, i) =>
              (el.innerHTML =
                el.dataset.breath +
                (i ? " × 300" : " × 600") +
                " mL<br>" +
                [a, b][i] +
                " L/min"),
          );
        $("result").scrollIntoView({ block: "nearest" });
      };
  if ($("switch"))
    $("switch").onclick = () => {
      s.closed = !s.closed;
      read();
    };
  if ($("react"))
    $("react").onclick = () => {
      s.reacted = !s.reacted;
      read();
      if (s.reacted) $("reading").scrollIntoView({ block: "nearest" });
    };
  $("reset").onclick = () => {
    const keys = inside
      ? ["rate"]
      : tab === 1
        ? ["glucose", "oxygen", "reacted"]
        : tab === 2
          ? ["volts", "ohms", "second", "closed"]
          : heart
            ? ["rate", "volume"]
            : breathing
              ? ["resp", "depth"]
              : [];
    for (const key of keys) s[key] = defaults[key];
    solo = false;
    labels = true;
    show(true);
    panel();
    $("reset").focus({ preventScroll: true });
  };
  for (const el of document.querySelectorAll("input")) {
    function update() {
      $(el.id + "Out").textContent = el.value + " " + el.dataset.unit;
      el.style.setProperty(
        "--fill",
        (100 * (Number(el.value) - Number(el.min))) /
          (Number(el.max) - Number(el.min)) +
          "%",
      );
      el.setAttribute("aria-valuetext", $(el.id + "Out").textContent);
    }
    update();
    el.oninput = () => {
      s[el.id] = Number(el.value);
      update();
      if (tab === 1) s.reacted = false;
      read();
    };
  }
  read();
}
function read() {
  const s = state;
  let result = "";
  if (tab === 1) {
    const before = { glucose: s.glucose, oxygen: s.oxygen };
    const counts = s.reacted ? reaction(s.glucose, s.oxygen) : before;
    drawAtoms(counts);
    const message = !s.reacted
      ? s.glucose + " glucose + " + s.oxygen + " oxygen molecules"
      : !counts.batches
        ? "Insufficient oxygen. Add " + (6 - s.oxygen) + " more O₂."
        : counts.carbon +
          " carbon dioxide + " +
          counts.water +
          " water" +
          (counts.glucose || counts.oxygen
            ? "<br>Unused: " +
              counts.glucose +
              " glucose, " +
              counts.oxygen +
              " oxygen"
            : "");
    result =
      "<h3>C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O</h3><p>" +
      message +
      "</p>" +
      '<div class="counts"><small>Atoms</small><b>C</b><b>H</b><b>O</b><small>Before</small>' +
      atoms(before)
        .map((n) => "<span>" + n + "</span>")
        .join("") +
      (s.reacted
        ? "<small>After</small>" +
          atoms(counts)
            .map((n) => "<span>" + n + "</span>")
            .join("")
        : "") +
      "</div>";
    if ($("react"))
      $("react").textContent = s.reacted ? "Restore reactants" : "Run reaction";
    $("legend").innerHTML =
      "<span>Carbon</span><span>Oxygen</span><span>Hydrogen</span>";
  } else if (tab === 2) {
    const { a, b, current, power } = network(s);
    const parallel = s.layout === "parallel";
    result =
      `<div class="row"><h3>Total current</h3><small>${s.closed ? "Closed" : parallel ? "A open" : "Open"}</small></div><div class="amps">${current.toFixed(2)} A <small>${power.toFixed(2)} W</small></div>` +
      (s.layout === "single"
        ? "<small>Current = voltage ÷ resistance</small>"
        : `<small>A: ${a.toFixed(2)} A　 B: ${b.toFixed(2)} A</small>`);
    if ($("switch"))
      $("switch").textContent =
        (s.closed ? "Open" : "Close") + " switch" + (parallel ? " A" : "");
    $("legend").innerHTML =
      "<span>" +
      s.volts +
      " V</span><span>" +
      (s.layout === "single" ? "" : "A ") +
      s.ohms +
      " Ω</span>" +
      (s.layout !== "single" ? "<span>B " + s.second + " Ω</span>" : "");
  } else if (!inside && ["Heart", "Lungs"].includes(name)) {
    const heart = name === "Heart";
    const value = heart
      ? cardiac(s.rate, s.volume)
      : ventilation(s.resp, s.depth);
    result = `<div class="row"><h3>${heart ? "Cardiac output" : "Minute ventilation"}</h3><small>Model</small></div>
    <div class="signal"><div><em>${value.toFixed(2)}</em> L/min</div>
    <svg viewBox="0 0 300 56" preserveAspectRatio="none" aria-label="Illustrative rhythm"><path stroke="#30505a" d="M0 28H300 M0 10H300 M0 46H300"/><path id="wave" fill="none" stroke="#67f5ce" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>
    <small>${heart ? "Heart rate × blood per beat" : "Breaths per minute × air per breath"}</small>`;
  }
  if ($("reading")) $("reading").innerHTML = result;
  if ($("reading") && tab !== 1) {
    $("live").textContent =
      tab === 2
        ? network(s).current.toFixed(2) + " A"
        : $("reading").querySelector("em").textContent + " L/min";
  }
  dirty = true;
}
function frame(now) {
  const dt =
    (staticView() ? spinning : running) &&
    !document.hidden &&
    !$("helpDialog").open &&
    !$("drawer").open
      ? Math.min(0.1, (now - last) / 1000) * speed
      : 0;
  last = now;
  if (dt && staticView()) turn(dt * 0.45, 0);
  if (trace && dt) {
    const { seconds, stop } = advanceFlow(trace.seconds, dt, !!trace.answer);
    trace.seconds = seconds;
    if (stop) setRunning(false);
    updateTrace();
  }
  beat += (dt * state.rate) / 60;
  breath += (dt * state.resp) / 60;
  body.animate(beat, breath, state.depth);
  if (tab === 2 && (dirty || dt)) drawCircuit(dt, state, network(state));
  if (tab === 1 && dt)
    roots[1].children.forEach(
      (g, i) => (g.rotation.y += dt * (0.35 + i * 0.014)),
    );
  if ($("wave") && (dt || dirty)) {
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
    (dt &&
      (tab ||
        inside ||
        trace ||
        ["Heart", "Lungs"].some((k) => body.nodes[k].visible)))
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
      hunt = null;
      endTrace();
      tab = i;
      solo = quiz = false;
      newLesson();
      show(true);
      panel();
    }),
);
$("labels").onclick = () => {
  labels = !labels;
  show();
};
$("solo").onclick = () => {
  solo = !solo;
  show(true);
  panel();
};
$("help").onclick = () => $("helpDialog").showModal();
$("close").onclick = () => $("helpDialog").close();
$("play").onclick = () => {
  if (staticView()) {
    spinning = !spinning;
    updatePlay();
  } else setRunning(!running);
};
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
  } else if (e.key === "+" || e.key === "=") scale(1.25);
  else if (e.key === "-") scale(0.8);
  else if (e.key === " ") {
    e.preventDefault();
    $("play").click();
  }
};
const pointers = new Map();
let movement = 0;
function distance() {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
}
canvas.onpointerdown = (e) => {
  if (spinning) {
    spinning = false;
    updatePlay();
  }
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  movement = pointers.size === 1 ? 0 : 10;
};
canvas.onpointermove = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const before = pointers.size === 2 ? distance() : null;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y;
  movement += Math.hypot(dx, dy);
  p.x = e.clientX;
  p.y = e.clientY;
  if (before) scale(distance() / before);
  else if (pointers.size === 1) turn(dx * 0.009, dy * 0.009);
};
canvas.onlostpointercapture = canvas.onpointercancel = (e) =>
  pointers.delete(e.pointerId);
canvas.onpointerup = (e) => {
  if (!pointers.delete(e.pointerId) || movement >= 6 || !anatomical() || solo)
    return;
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
    roots[0].children.filter((g) => g.visible && parts().includes(g.name)),
  )[0]?.object;
  if (obj) {
    while (obj.parent !== roots[0]) obj = obj.parent;
    select(obj.name, true);
  }
};
let touchStart;
const grip = $("grip");
function expand(on) {
  main.classList.toggle("large", on);
  grip.ariaLabel = on ? "Shrink lesson" : "Expand lesson";
  grip.setAttribute("aria-expanded", on);
}
grip.onpointerdown = (e) => {
  touchStart = e.clientY;
  grip.setPointerCapture(e.pointerId);
};
grip.onpointerup = (e) => {
  const dy = e.clientY - touchStart;
  expand(Math.abs(dy) > 12 ? dy < 0 : !main.classList.contains("large"));
};
grip.onclick = (e) => {
  if (!e.detail) expand(!main.classList.contains("large"));
};
motion.addEventListener("change", () => {
  if (motion.matches) {
    spinning = false;
    setRunning(false);
  }
});
setRunning(!motion.matches);
let last = performance.now();
show(true);
panel();
requestAnimationFrame(frame);

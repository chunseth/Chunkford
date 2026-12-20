import * as T from "three";
import { redCellGeometry } from "./bloodstream.js";
const v = (p) => new T.Vector3(...p);
function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const sphere = new T.SphereGeometry(1, 32, 20);
function mesh(g, geo, c, p) {
  const m = new T.Mesh(
    geo,
    c.isMaterial
      ? c
      : new T.MeshStandardMaterial({ color: c, roughness: 0.56 }),
  );
  m.position.copy(v(p));
  g.add(m);
  return m;
}
function oval(g, c, p, s, r = 0) {
  const m = mesh(g, sphere, c, p);
  m.scale.set(...s);
  m.rotation.z = r;
  return m;
}
function tube(g, c, r, points) {
  const path = new T.CatmullRomCurve3(points.map(v));
  return mesh(
    g,
    new T.TubeGeometry(path, Math.max(16, points.length * 5), r, 10),
    c,
    [0, 0, 0],
  );
}
export function molecules(root) {
  const O = 0xff5057,
    H = 0xe2f6ff,
    C = 0x7789a4;
  function molecule(kind, x, y, size) {
    const g = group(root, kind, x, y);
    g.scale.setScalar(size);
    const atom = (color, x, y, z = 0) =>
      oval(g, color, [x, y, z], Array(3).fill(color === H ? 0.19 : 0.32));
    if (kind === "water") {
      atom(O, 0, 0);
      atom(H, -0.34, -0.27);
      atom(H, 0.34, -0.27);
    }
    if (kind === "oxygen") {
      atom(O, -0.25, 0);
      atom(O, 0.25, 0);
    }
    if (kind === "carbon") {
      atom(C, 0, 0);
      atom(O, -0.54, 0);
      atom(O, 0.54, 0);
    }
    // Count diagram only. Positions do not represent chemical bonds.
    if (kind === "glucose")
      for (let i = 0; i < 6; i++) {
        let t = (i * Math.PI) / 3;
        atom(C, 0.54 * Math.cos(t), 0.54 * Math.sin(t));
        atom(O, 1.06 * Math.cos(t), 1.06 * Math.sin(t));
        for (let s of [-1, 1])
          atom(
            H,
            0.83 * Math.cos(t + 0.42),
            0.83 * Math.sin(t + 0.42),
            s * 0.32,
          );
      }
  }
  return (counts) => {
    root.traverse((o) => o.material?.dispose());
    root.clear();
    const products = !!counts.carbon;
    // Products occupy separate rows. Unused reactants stay below both rows.
    const leftover = products && !!(counts.glucose || counts.oxygen);
    const units = (kind, columns, gap, y, dy, size) => {
      for (let i = 0; i < counts[kind]; i++) {
        const row = Math.floor(i / columns);
        const n = Math.min(columns, counts[kind] - row * columns);
        molecule(kind, ((i % columns) - (n - 1) / 2) * gap, y - row * dy, size);
      }
    };
    if (!products) {
      units("glucose", 2, 3.2, 1.72, 0, 1.02);
      units("oxygen", 4, 1.62, -0.68, 1.03, 0.99);
    } else {
      const double = counts.carbon > 6;
      units(
        "carbon",
        double ? 4 : 3,
        double ? 1.77 : 2.22,
        leftover ? 2.84 : 2.56,
        0.96,
        double ? 0.82 : 0.98,
      );
      units("water", double ? 4 : 3, 1.72, leftover ? 0.51 : -0.63, 0.96, 0.91);
      if (counts.glucose)
        molecule("glucose", counts.oxygen ? -2.38 : 0, -2.45, 0.64);
      for (let i = 0; i < counts.oxygen; i++)
        molecule(
          "oxygen",
          (counts.glucose ? 1 : 0) +
            ((i % 3) - (Math.min(3, counts.oxygen) - 1) / 2) * 1.42,
          -2.08 - Math.floor(i / 3) * 0.88,
          0.88,
        );
    }
  };
}

export function electronics(root) {
  const brass = 0xf4b853;
  function circuitModel(mode) {
    const parallel = mode === "parallel",
      series = mode === "series";
    const board = group(root, mode);
    const wire = (a, b) => tube(board, 0x5797af, 0.084, [a, b]);
    const paths = [];
    function track(points, key) {
      const path = new T.CurvePath();
      points
        .slice(1)
        .forEach((p, i) => path.add(new T.LineCurve3(v(points[i]), v(p))));
      const count = Math.ceil(path.getLength() * 1.65);
      const material = new T.MeshBasicMaterial({ color: 0x70ffe6 });
      const dots = Array.from({ length: count }, () =>
        oval(board, material, [0, 0, 0], [0.116, 0.116, 0.116]),
      );
      paths.push({ dots, path, key, distance: 0, length: path.getLength() });
    }
    const left = -2.65,
      right = 2.65,
      top = 2.17,
      low = -top,
      split = -1.43;
    const hi = (x) => [x, top, 0],
      lo = (x) => [x, low, 0];
    const batteryTop = [left, 0.86, 0],
      batteryBottom = [left, -0.86, 0];
    const start = parallel ? 0.46 : -1.15,
      end = start + 1.37;
    wire(batteryTop, hi(left));
    wire(hi(left), hi(start));
    wire(hi(end), hi(right));
    wire(hi(right), lo(right));
    wire(lo(right), lo(left));
    wire(lo(left), batteryBottom);
    if (parallel) {
      wire(hi(split), lo(split));
      for (const p of [hi(split), lo(split)])
        oval(board, brass, p, [0.146, 0.146, 0.146]);
      track([lo(split), lo(left), hi(left), hi(split)], "current");
      track([hi(split), lo(split)], "b");
      track([hi(split), hi(right), lo(right), lo(split)], "a");
    } else track([hi(left), hi(right), lo(right), lo(left), hi(left)], "a");
    for (const x of [start, end])
      oval(board, brass, hi(x), [0.176, 0.176, 0.176]);
    const lever = group(board, "lever", ...hi(start));
    tube(lever, brass, 0.096, [
      [0, 0, 0],
      [end - start, 0, 0],
    ]);
    function cylinder(owner, c, r, h, y) {
      return mesh(owner, new T.CylinderGeometry(r, r, h, 36), c, [0, y, 0]);
    }
    const battery = group(board, "Battery", left);
    cylinder(battery, 0x244363, 0.46, 1.6, -0.14);
    cylinder(battery, brass, 0.464, 0.47, 0.45);
    cylinder(battery, 0xdde6ec, 0.2, 0.2, 0.78);
    for (const y of [0.45, -0.61])
      tube(battery, 0xffffff, 0.034, [
        [-0.2, y, 0.46],
        [0.2, y, 0.46],
      ]);
    tube(battery, 0xffffff, 0.034, [
      [0, 0.25, 0.46],
      [0, 0.65, 0.46],
    ]);
    function resistor(key, x, y, turn) {
      const node = group(board, key, x, y);
      node.rotation.z = turn;
      const core = cylinder(node, 0xe3ba87, 0.4, 1.8, 0);
      for (const pos of [-0.82, 0.82])
        cylinder(node, 0x868a9a, 0.414, 0.13, pos);
      for (const pos of [-0.45, -0.22, 0.36])
        cylinder(node, key === "A" ? 0x814130 : 0x3e5490, 0.405, 0.088, pos);
      return core;
    }
    const a = resistor("A", right, 0, 0);
    const b = parallel
      ? resistor("B", split, 0, 0)
      : series
        ? resistor("B", 0, low, Math.PI / 2)
        : null;
    return {
      board,
      draw(dt, closed, values) {
        lever.rotation.z = closed ? 0 : 0.64;
        a.material.emissive.setRGB(values.a * 0.22, values.a * 0.045, 0);
        if (b) b.material.emissive.setRGB(values.b * 0.22, values.b * 0.045, 0);
        for (const segment of paths) {
          const { dots, path, key, length } = segment,
            current = values[key];
          segment.distance = (segment.distance + dt * current * 3.6) % length;
          dots.forEach((dot, i) => {
            dot.visible = current > 0;
            if (dot.visible)
              path.getPoint(
                (segment.distance / length + i / dots.length) % 1,
                dot.position,
              );
          });
        }
      },
    };
  }
  const modes = {};
  return (dt, state, values) => {
    const active = (modes[state.layout] ??= circuitModel(state.layout));
    for (const m of Object.values(modes)) m.board.visible = m === active;
    active.draw(dt, state.closed, values);
  };
}

// Draw the teaching route above the translucent shell, even when rotated.
// The marker and tubes share the same arc-length parameterization.
export function circulationOverlay(root, points) {
  const overlay = group(root, "Blood flow");
  overlay.visible = false;
  overlay.renderOrder = 10;
  const time = { value: 0 };
  // Share tangents across the waypoints, including the wrap back to tissues.
  const anchors = points
    .flatMap(({ position, bends }) => [position, ...bends])
    .map(v);
  const loop = new T.CatmullRomCurve3(anchors, true);
  let start = 0;
  const curves = points.map(({ bends, oxygen }) => {
    const first = start;
    start += bends.length + 1;
    const curve = new T.Curve();
    curve.getPoint = (t, target) =>
      loop.getPoint((first + t * (bends.length + 1)) / anchors.length, target);
    const tint = new T.Color(oxygen === "low" ? 0x3188b5 : 0xd82d2c);
    const material = new T.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tint: { value: tint },
        time,
        cycles: { value: Math.max(2, Math.round(curve.getLength() * 7)) },
      },
      vertexShader: `varying vec3 n;varying float u;
      void main(){u=uv.x;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 n; varying float u;
      uniform vec3 tint;uniform float time,cycles;
      void main(){
        vec3 N=normalize(n);
        float along=fract(u*cycles-time*1.9);
        float flow=exp(-30.*pow(abs(along-.58),2.));
        float stripe=pow(max(dot(N,normalize(vec3(-.45,.49,.75))),0.),12.);
        vec3 c=tint*(.30+.81*N.z)+vec3(.12,.12,.13)*stripe;
        c+=flow*vec3(.49,.31,.21)*pow(max(N.z,0.),11.);
        gl_FragColor=vec4(c,.86);
        #include <colorspace_fragment>
      }`,
    });
    const geo = new T.TubeGeometry(curve, 72, 0.028, 18);
    mesh(overlay, geo, material, [0, 0, 0]).renderOrder = 1;
    return curve;
  });
  const marker = group(overlay, "Blood cell");
  marker.renderOrder = 11;
  const overlayStyle = {
    transparent: true,
    depthWrite: false,
    depthTest: false,
  };
  const halo = mesh(
    marker,
    new T.RingGeometry(0.115, 0.133, 64),
    new T.MeshBasicMaterial({ ...overlayStyle, color: 0xffe4a0 }),
    [0, 0, 0],
  );
  const cell = mesh(
    marker,
    redCellGeometry(),
    new T.MeshStandardMaterial({
      ...overlayStyle,
      color: 0xff3824,
      roughness: 0.38,
      emissive: 0x700809,
    }),
    [0, 0, 0],
  );
  cell.scale.setScalar(0.105);
  cell.renderOrder = 2;
  const worldRotation = new T.Quaternion();
  return {
    overlay,
    faceCamera() {
      marker.getWorldQuaternion(worldRotation);
      halo.quaternion.copy(worldRotation).invert();
      cell.quaternion.copy(halo.quaternion);
      cell.rotateX(1.14 + 0.27 * Math.sin(time.value * 5));
      cell.rotateZ(0.24 * Math.cos(time.value * 4));
    },
    move(index, fraction) {
      time.value = index + fraction;
      if (fraction === 0) marker.position.set(...points[index].position);
      else curves[index].getPointAt(fraction, marker.position);
    },
  };
}

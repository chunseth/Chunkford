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
    for (let i = 0; i < counts.glucose; i++)
      molecule("glucose", (i - (counts.glucose - 1) / 2) * 3, 2.05, 1);
    for (let k of ["oxygen", "water", "carbon"])
      for (let i = 0; i < counts[k]; i++) {
        const n = k === "oxygen" ? 4 : 3;
        molecule(
          k,
          ((i % n) - (n - 1) / 2) * (n === 4 ? 1.65 : 2.26),
          (k === "oxygen"
            ? counts.carbon
              ? -2.9
              : 0.02
            : k === "water"
              ? -1.55
              : 3.1) -
            Math.floor(i / n) * 1.06,
          n === 4 ? 0.96 : 0.86,
        );
      }
  };
}
export function electronics(root) {
  const brass = 0xfcc56a;
  const path = [
    [-2.8, 0.87, 0],
    [-2.8, 2, 0],
    [-1.6, 2, 0],
    [-0.32, 2, 0],
    [2.8, 2, 0],
    [2.8, -2, 0],
    [-2.8, -2, 0],
    [-2.8, -0.87, 0],
  ];
  for (let i of [0, 1, 3, 4, 5, 6])
    tube(root, 0x5797af, 0.084, path.slice(i, i + 2));
  for (let p of path.slice(2, 4)) oval(root, brass, p, [0.17, 0.17, 0.17]);
  const lever = group(root, "lever", ...path[2]);
  tube(lever, brass, 0.09, [
    [0, 0, 0],
    [1.28, 0, 0],
  ]);
  function cylinder(c, r, h, y) {
    mesh(root, new T.CylinderGeometry(r, r, h, 36), c, [-2.8, y, 0]);
  }
  cylinder(0x244363, 0.45, 1.6, -0.14);
  cylinder(brass, 0.452, 0.47, 0.45);
  cylinder(0xdde6ec, 0.2, 0.2, 0.78);
  tube(root, 0xffffff, 0.034, [
    [-3, 0.45, 0.46],
    [-2.6, 0.45, 0.46],
  ]);
  tube(root, 0xffffff, 0.034, [
    [-2.8, 0.25, 0.46],
    [-2.8, 0.65, 0.46],
  ]);
  tube(root, 0xffffff, 0.034, [
    [-3, -0.61, 0.46],
    [-2.6, -0.61, 0.46],
  ]);
  const resistor = mesh(
    root,
    new T.CylinderGeometry(0.42, 0.42, 1.85, 32),
    0xe1b68a,
    [2.8, 0, 0],
  );
  for (let y of [-0.8, 0.8])
    mesh(root, new T.CylinderGeometry(0.43, 0.43, 0.12, 32), 0x73788a, [
      2.8,
      y,
      0,
    ]);
  const loop = new T.CurvePath();
  path.forEach((p, i) =>
    loop.add(new T.LineCurve3(v(p), v(path[(i + 1) % path.length]))),
  );
  const dots = Array.from({ length: 28 }, () =>
    oval(
      root,
      new T.MeshBasicMaterial({ color: 0x70ffe6 }),
      [0, 0, 0],
      [0.119, 0.119, 0.119],
    ),
  );
  return (phase, current, closed) => {
    lever.rotation.z = closed ? 0 : 0.66;
    resistor.material.emissive.setRGB(current * 0.21, current * 0.04, 0);
    dots.forEach((m, i) => {
      m.visible = current > 0;
      m.position.copy(loop.getPoint((phase + i / dots.length) % 1));
    });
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

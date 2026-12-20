import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Free-standing schematics in diagram coordinates. They never overlay the atlas.
export function diagrams(root) {
  const nodes = {};
  function part(name) {
    const node = new T.Group();
    node.name = name;
    root.add(node);
    nodes[name] = node;
    return node;
  }
  function shape(node, geometry, color, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ color, roughness: 0.59 }),
    );
    mesh.position.set(x, y, z);
    node.add(mesh);
    return mesh;
  }
  const sphere = new T.SphereGeometry(1, 32, 24);
  function oval(node, color, p, s) {
    const m = shape(node, sphere, color, ...p);
    m.scale.set(...s);
    return m;
  }
  function tube(node, color, radius, points) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    return shape(
      node,
      new T.TubeGeometry(curve, Math.max(48, points.length * 3), radius, 12),
      color,
    );
  }
  const uterus = part("Uterus"),
    ovaries = part("Ovaries"),
    tubes = part("Uterine tubes");
  const outline = [
    [0, -1.37],
    [0.18, -1.36],
    [0.24, -1.25],
    [0.24, -0.94],
    [0.27, -0.68],
    [0.5, -0.22],
    [0.69, 0.13],
    [0.77, 0.34],
    [0.76, 0.55],
    [0.64, 0.69],
    [0.45, 0.77],
    [0.22, 0.8],
    [0, 0.8],
  ];
  const wall = shape(
    uterus,
    new T.LatheGeometry(
      outline.map((p) => new T.Vector2(...p)),
      64,
    ),
    0xd16b70,
  );
  wall.scale.z = 0.68;
  for (const d of [-1, 1]) {
    oval(
      ovaries,
      0xf7ba89,
      [d * 1.65, 0.08, 0],
      [0.35, 0.21, 0.24],
    ).rotation.z = d * 0.47;
    tube(tubes, 0xce6765, 0.086, [
      [0.56 * d, 0.53, 0],
      [1.04 * d, 0.77, 0],
      [1.56 * d, 0.89, -0.08],
      [2 * d, 0.8, 0],
      [2.15 * d, 0.54, 0],
      [2.03 * d, 0.32, 0.08],
    ]);
    for (let i = 0; i < 7; i++)
      tube(tubes, 0xe68781, 0.027, [
        [2.08 * d, 0.38, 0.05],
        [d * (1.87 + i * 0.05), 0.29, 0.1],
        [d * (1.76 + i * 0.08), 0.16 + 0.12 * Math.cos(i * 0.6), 0.17],
      ]);
  }
  const top = part("Epidermis"),
    base = part("Dermis"),
    sweat = part("Sweat gland");
  shape(
    top,
    new RoundedBoxGeometry(4, 0.29, 1.8, 4, 0.065),
    0xd08a68,
    0,
    1.015,
  );
  shape(
    base,
    new RoundedBoxGeometry(4, 2.02, 1.8, 5, 0.08),
    0xd46e60,
    0,
    -0.14,
  );
  for (let i = 0; i < 15; i++) {
    oval(base, 0xe79673, [-1.84 + i * 0.263, 0.8, 0.855], [0.135, 0.17, 0.056]);
    oval(
      base,
      0xf5b95b,
      [-1.84 + i * 0.263, -1.15, 0.69],
      [0.17, 0.17 + 0.055 * Math.cos(i), 0.22],
    );
  }
  for (const d of [-1, 1]) {
    const color = d > 0 ? 0xb4273d : 0x505194;
    tube(
      base,
      color,
      0.044,
      Array.from({ length: 31 }, (_, i) => [
        -1.93 + i * 0.128,
        -0.91 + d * 0.074 + 0.04 * Math.cos(0.6 * i),
        0.94,
      ]),
    );
    for (const x of [-1.68, 0.03, 1.57])
      tube(base, color, 0.022, [
        [x + d * 0.08, -0.9, 0.94],
        [x + d * 0.14, -0.25, 0.94],
        [x + d * 0.06, 0.36, 0.94],
        [x, 0.57, 0.94],
      ]);
  }
  tube(base, 0x95433b, 0.16, [
    [0.61, -0.61, 0.87],
    [0.77, 0.06, 0.87],
    [1, 0.87, 0.86],
  ]);
  tube(base, 0x452736, 0.061, [
    [0.61, -0.57, 0.96],
    [0.83, 0.21, 0.94],
    [1.06, 1.2, 0.76],
    [1.36, 1.79, 0.68],
    [1.75, 2.04, 0.65],
  ]);
  const coil = Array.from({ length: 95 }, (_, i) => [
    -0.95 + 0.29 * Math.cos(i * 0.35),
    -0.75 + i * 0.006 + 0.09 * Math.sin(i * 0.7),
    1.08 + 0.16 * Math.sin(i * 0.35),
  ]);
  tube(sweat, 0xffc270, 0.057, [
    ...coil,
    [-0.88, 0, 1.04],
    [-0.96, 0.38, 1],
    [-0.85, 0.75, 1],
    [-0.94, 1.14, 0.87],
    [-0.94, 1.18, 0.76],
  ]);
  oval(sweat, 0x66cfff, [-0.94, 1.31, 0.76], [0.105, 0.139, 0.105]);
  return nodes;
}

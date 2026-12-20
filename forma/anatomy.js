import * as T from "three";
import archive from "./atlas.gz";
import extra from "./systems.gz";
import { diagrams } from "./diagrams.js";
import { gunzipSync } from "three/addons/libs/fflate.module.js";

// Atlas millimetres -> scene units. Origin at the chest, anterior toward +Z.
const origins = {
  Shell: [0, 0, 0],
  Heart: [0.21, 0.31, 0.23],
  Lungs: [0, 0.32, 0.07],
  Brain: [0, 3.33, -0.17],
  Kidneys: [0, -1.91, -0.1],
  Liver: [-0.11, -1.01, 0.23],
  Stomach: [0.38, -1.04, 0.37],
  Intestines: [0, -3.06, 0.04],
};
const tissues = {
  osseous: 0xeddbbb,
  skeletal: 0xb4493d,
  neural: 0xffd88c,
  gland: 0xe2a567,
  lymph: 0x993555,
  duct: 0xe7b99c,
  muscle: 0x983529,
  atria: 0x82303a,
  aorta: 0xc85543,
  pulmonary: 0x69486a,
  return: 0xb24345,
  coronary: 0xb4412f,
  cardiacVein: 0x613948,
  lung: 0xbd6966,
  airway: 0xe2b9a0,
  cortex: 0xd5a18b,
  renal: 0x963334,
  hepatic: 0x88302b,
  gastric: 0xc16856,
  bowel: 0xc5765b,
  colon: 0xae574e,
  artery: 0xc33c35,
  vein: 0x6b527e,
  esophagus: 0xbc6a61,
};

// Seamless volumetric grain sticks to the tissue as it moves. Sampling in
// object space avoids seams on the atlas, which has no UV coordinates.
export function noiseVolume() {
  const bytes = new Uint8Array(64 ** 3);
  let seed = 131;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    bytes[i] = seed >>> 24;
  }
  const t = new T.Data3DTexture(bytes, 64, 64, 64);
  t.format = T.RedFormat;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const vertexShader = `
attribute float exposure, perivascular;
varying vec3 N, P;
varying float lightAccess, contact;
uniform vec3 motion;
uniform int part;
void main(){
  vec3 p=position;
  P=p;
  vec3 n=normal;
  if(part==1 || part==2) {
    // Keep the great vessels anchored. The apex shortens and twists.
    float weight=1.-smoothstep(-.54,.33,p.y);
    float squeeze=motion.x*weight;
    float spin=squeeze*.145;
    mat2 twist=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
    p.xz=twist*p.xz*(1.-.112*squeeze);
    n.xz=twist*n.xz;
    p.y+=.079*squeeze;
    if(part==2) p*=1.-.065*motion.y;
  } else if(part==3){
    float base=1.-smoothstep(-1.5,1.2,p.y);
    p.y-=.117*motion.z*base;
    p.xz*=1.+.032*motion.z*base;
  }
  lightAccess=exposure;contact=perivascular;
  N=normalMatrix*n;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const tissueFragment = `
uniform vec3 albedo;
uniform highp sampler3D grain;
uniform float lightLevel, focused;
uniform int part;
varying vec3 N, P;
varying float lightAccess, contact;
float noiseAt(vec3 p){return texture(grain,p).r-.5;}
void main(){
  vec3 n=normalize(N), l=normalize(vec3(-.54,.74,.56));
  vec3 q=P+noiseAt(P*.065)*.033;
  float coarse=noiseAt(q*.15), grain1=noiseAt(q*.52), fine=noiseAt(P*2.56);
  float pores=noiseAt(P*6.4);
  float detail=1.-smoothstep(.002,.014,length(fwidth(P)));
  float tissue=coarse*.37+grain1*.26+fine*.105+pores*.115*detail;
  float fiber=0.;
  if(part==1 || part==2){
    vec3 f=vec3(q.x+q.y*.65,q.y-q.x*.45+coarse*.026,q.z);
    fiber=noiseAt(f*vec3(.32,4.,.58));
    tissue+=fiber*.25;
  }
  if(part==3){
    float septa=abs(grain1+.4*coarse+.1*fine);
    tissue-=.25*(1.-smoothstep(.002,.048,septa))+.09;
    tissue+=fine*.22;
  }
  vec3 tex=vec3(fine,pores,grain1);
  n=normalize(n+(tex*vec3(.117,.098,.076)+fiber*.08)*(.35+.65*detail));
  float ao=.105+.895*pow(lightAccess,1.85);
  float diffuse=dot(n,l);
  float edge=pow(1.-max(n.z,0.),3.);
  vec3 back=normalize(vec3(.8,.4,-.37));
  float spec=max(dot(n,normalize(l+vec3(0.,0.,1.))),0.);
  float glint=pow(spec,42.)*.069+pow(spec,195.)*.32;
  float soft=pow(max(dot(n,normalize(vec3(.76,.44,.46))),0.),19.);
  vec3 tint=albedo*(1.+tissue*vec3(.81,1.16,1.28));
  float adipose=smoothstep(.34,.79,contact*(1.+grain1*.72+fine*.48+pores*.19));
  tint=mix(tint, vec3(.81,.47,.20)*(.61+tissue),adipose*.62);
  ao*=1.-.56*smoothstep(.6,.96,contact);
  vec3 color=tint*(vec3(.26,.145,.15)+1.18*max(.0,diffuse*.75+.25)
    +vec3(.36,.24,.23)*max(0.,dot(n,vec3(.63,-.4,.26))));
  color+=vec3(1.,.87,.73)*glint*(.85+tissue)+vec3(.105,.13,.17)*soft;
  color+=vec3(.17,.26,.34)*pow(max(dot(back,n),0.),2.)*(.19+edge);
  color+=tint*vec3(.7,.23,.14)*edge;
  color*=ao*lightLevel*(1.+.31*focused);
  if(focused>0.) color+=vec3(.09,.42,.32)*edge*focused;
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

const contextFragment = `
varying vec3 N, P;
uniform int part;
uniform float lightLevel;
void main(){
  vec3 n=normalize(N);
  float side=1.-clamp(n.z,0.,1.);
  float light=max(dot(n,normalize(vec3(-.45,.6,.7))),0.);
  float rim=pow(side,2.2);
  vec3 color=vec3(.52,.73,.84)*(.43+.59*light);
  float alpha=.105+.074*light;
  if(part==4){
    color=mix(vec3(.32,.61,.73),vec3(.68,.91,1.),rim);
    alpha=.016+.036*light+.51*rim;
  }
  gl_FragColor=vec4(color,alpha*lightLevel);
}`;

export function anatomy(root) {
  const nodes = {};
  for (const [name, position] of Object.entries(origins)) {
    const node = new T.Group();
    node.name = name;
    node.position.set(...position);
    root.add(node);
    nodes[name] = node;
  }
  const vessels = new T.Group();
  vessels.name = "Decorative vessels";
  nodes.Shell.add(vessels);
  const grain = { value: noiseVolume() },
    motion = { value: new T.Vector3() },
    lightLevel = { value: 1 };
  function decode(data) {
    const raw = gunzipSync(data);
    const len = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len)));
    let offset = 4 + len;
    function channel(count) {
      const data = new Uint16Array(raw.buffer, raw.byteOffset + offset, count);
      offset += 2 * count;
      return data;
    }
    for (const [organ, kind, n, count] of meta) {
      if (!nodes[organ]) {
        const node = new T.Group();
        node.name = organ;
        nodes[organ] = node;
        root.add(node);
      }
      const origin = origins[organ] || [0, 0, 0];
      const hasMask = kind === "muscle" || kind === "atria";
      const proximity = hasMask
        ? raw.slice(offset, offset + n)
        : new Uint8Array(n);
      if (hasMask) offset += n + (n % 2);
      const xyz = new Float32Array(n * 3);
      for (const [dest, sign, shift] of [
        [0, 1, 0],
        [2, -1, 0],
        [1, 1, -4.2],
      ]) {
        const delta = channel(n);
        let sum = 0;
        for (let i = 0; i < n; i++) {
          sum = ((sum + delta[i]) << 16) >> 16;
          xyz[3 * i + dest] = shift + (sign * sum) / 3200 - origin[dest];
        }
      }
      const indices = channel(count);
      for (let i = 1; i < count; i++) indices[i] += indices[i - 1];
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(xyz, 3));
      geo.setIndex(new T.BufferAttribute(indices, 1));
      geo.setAttribute(
        "perivascular",
        new T.BufferAttribute(proximity, 1, true),
      );
      geo.setAttribute(
        "exposure",
        new T.BufferAttribute(raw.slice(offset, offset + n), 1, true),
      );
      offset += n + (n % 2);
      geo.computeVertexNormals();
      const transparent = kind === "skin" || kind === "bone";
      const part =
        organ === "Heart"
          ? kind === "atria"
            ? 2
            : 1
          : kind === "lung"
            ? 3
            : kind === "skin"
              ? 4
              : 0;
      const material = new T.ShaderMaterial({
        uniforms: {
          part: { value: part },
          grain,
          motion,
          lightLevel,
          focused: { value: 0 },
          albedo: { value: new T.Color(tissues[kind] ?? 0xffffff) },
        },
        vertexShader,
        fragmentShader: transparent ? contextFragment : tissueFragment,
        transparent,
        depthWrite: !transparent,
      });
      const mesh = new T.Mesh(geo, material);
      mesh.name = kind;
      mesh.renderOrder = kind === "skin" ? 2 : kind === "bone" ? 1 : 0;
      const isVessel = organ === "Shell" && ["artery", "vein"].includes(kind);
      (isVessel ? vessels : nodes[organ]).add(mesh);
    }
  }
  decode(archive);
  let loaded = false;
  function loadSystems() {
    if (loaded) return;
    loaded = true;
    decode(extra);
    Object.assign(nodes, diagrams(root));
    for (const [label, kind] of [
      ["Arteries", "artery"],
      ["Veins", "vein"],
    ]) {
      const node = new T.Group();
      node.name = label;
      root.add(node);
      nodes[label] = node;
      vessels.children
        .filter((o) => o.name === kind || (!o.name && kind === "artery"))
        .forEach((o) => {
          const copy = o.clone();
          copy.material = o.material.clone();
          copy.material.uniforms.grain = grain;
          copy.material.uniforms.lightLevel = lightLevel;
          node.add(copy);
        });
    }
  }
  // The atlas stops at two different planes in the neck. Interpolate
  // between its measured endpoints to keep the context vessels continuous.
  for (const side of [-1, 1]) {
    const path = new T.CatmullRomCurve3(
      [
        [side * (side === 1 ? 0.187 : 0.167), 1.5, side === 1 ? 0.078 : 0.113],
        [side * 0.215, 1.72, 0.092],
        [side * 0.284, 1.94, 0.048],
        [side * 0.355, 2.166, 0.055],
      ].map((p) => new T.Vector3(...p)),
    );
    const geo = new T.TubeGeometry(path, 32, 0.026, 14);
    const count = geo.attributes.position.count;
    geo.setAttribute(
      "perivascular",
      new T.BufferAttribute(new Uint8Array(count), 1, true),
    );
    geo.setAttribute(
      "exposure",
      new T.BufferAttribute(new Uint8Array(count).fill(255), 1, true),
    );
    vessels.add(new T.Mesh(geo, vessels.getObjectByName("artery").material));
  }
  return {
    vessels,
    nodes,
    loadSystems,
    focus(name, tracing, filtered) {
      lightLevel.value = tracing ? 0.48 : 1;
      for (const [key, node] of Object.entries(nodes))
        node.traverse((o) => {
          if (!o.isMesh) return;
          const focus = key === name;
          if (o.material.uniforms)
            o.material.uniforms.focused.value = focus
              ? filtered
                ? 2
                : 1
              : filtered && key !== "Shell"
                ? -1
                : 0;
          else o.material.emissive.setHex(focus ? 0x4c2115 : 0);
        });
    },
    animate(beat, breath, depth) {
      const pulse = (phase, width) =>
        Math.exp(-(((beat % 1) - phase) ** 2) / width);
      motion.value.set(
        pulse(0.37, 0.017),
        pulse(0.13, 0.003),
        (depth / 500) * (0.5 - 0.5 * Math.cos(2 * Math.PI * breath)),
      );
    },
  };
}

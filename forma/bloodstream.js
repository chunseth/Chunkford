import * as T from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { streamSpeed } from "./physics.js";
import { noiseVolume } from "./anatomy.js";

const tau = Math.PI * 2;
const radius = 4.15;
const bend = (z) => 0.014 * z * z;
const rise = (z) => 0.52 * Math.sin(z * 0.32);

// Surface of revolution with two shallow dimples, a rounded edge and no hole.
export function redCellGeometry(slices = 48, rings = 28) {
  const geo = new T.BufferGeometry(),
    pts = [],
    index = [];
  for (let j = 0; j <= rings; j++) {
    const a = (j * Math.PI) / rings,
      r = Math.sin(a),
      u = r * r;
    const height = Math.cos(a) * (0.112 + 0.93 * u - 0.54 * u * u);
    for (let i = 0; i < slices; i++) {
      const t = (tau * i) / slices;
      pts.push(r * Math.cos(t), height, r * Math.sin(t));
      const k = j * slices + i,
        l = j * slices + ((i + 1) % slices);
      if (j) index.push(k - slices, l, k, l, k - slices, l - slices);
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  for (let i = 0; i < slices; i++) {
    normals.setXYZ(i, 0, 1, 0);
    normals.setXYZ(rings * slices + i, 0, -1, 0);
  }
  return geo;
}

function lumen() {
  const geo = new T.BufferGeometry(),
    pts = [],
    faces = [],
    uv = [];
  const slices = 160,
    steps = 196;
  for (let i = 0; i <= steps; i++) {
    const z = 3 - i * 0.16;
    for (let j = 0; j <= slices; j++) {
      const a = (tau * j) / slices;
      const r =
        radius +
        0.085 * Math.cos(a * 7 + z * 0.87) +
        0.037 * Math.sin(19 * a + 0.8 * z) +
        0.045 * Math.cos(4 * z + 2 * a);
      pts.push(bend(z) + r * Math.cos(a), rise(z) + r * Math.sin(a), z);
      uv.push(j / slices, z);
      const k = i * (slices + 1) + j;
      if (i && j)
        faces.push(k - slices - 2, k - slices - 1, k, k, k - 1, k - slices - 2);
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

const vertex = `
varying vec3 N, P, world;
varying vec2 st;
uniform float clock;
uniform int species;
void main(){
  vec3 p=position;
  vec3 n=normal;
  P=p;st=uv;
  #ifdef USE_INSTANCING
    if(species==1){
      float a=clock*.91+float(gl_InstanceID)*2.39;
      float flex=.13*sin(a+2.*p.x);
      p.y+=flex*p.z;
      n.z-=flex*n.y;
      p.x*=1.+.069*cos(a);
      p.z*=1.-.053*cos(a);
    }
    p=(instanceMatrix*vec4(p,1.)).xyz;
    n=mat3(instanceMatrix)*n;
  #endif
  world=p;
  N=n;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

const fragment = `
uniform highp sampler3D grain;
uniform int species;
uniform float oxygen;
varying vec3 N, P, world;
varying vec2 st;
float tex(vec3 p){return texture(grain,p).r-.5;}
vec2 rand2(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
// Elongated, irregular endothelial tiles with soft intercellular seams.
float tile(vec2 p){
  vec2 cell=floor(p), f=fract(p);
  float a=9., b=9.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 s=vec2(float(i),float(j));
    vec2 d=s+.14+.72*rand2(vec2(mod(cell.x+s.x,44.),cell.y+s.y))-f;
    float v=dot(d,d);
    b=min(b,max(a,v));a=min(a,v);
  }
  return smoothstep(.0,.15,b-a);
}
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-world);
  vec3 k=normalize(vec3(-2.2,3.1,-3.6)-world);
  vec3 lamp=normalize(vec3(2.3,-1.4,-9.)-world);
  float dist=length(cameraPosition-world);
  float rough=tex(P*1.8), micro=tex(P*5.4);
  float fleck=tex(P*.52);
  vec3 base;
  float shine, edgeLight;
  if(species==0){
    vec2 uv=st*vec2(44.,.63)+.12*vec2(tex(P*.13),tex(P*.09));
    float seams=tile(uv);
    float fold=tex(P*vec3(.42,.42,.058));
    float bump=.25*seams+.4*fold+.23*fleck+.12*rough;
    vec3 grad=normalize(cross(dFdx(world),dFdy(world)));
    vec3 b=cross(dFdy(world),grad),c=cross(grad,dFdx(world));
    n=normalize(n-.021*(dFdx(bump)*b+dFdy(bump)*c)/max(.000001,dot(dFdx(world),b)));
    base=vec3(.28,.026,.024)*(.56+.68*bump+.32*fleck+.46*fold);
    shine=.075;edgeLight=.095;
  }else if(species==1){
    n=normalize(n+.096*vec3(rough,micro,fleck));
    float hollow=smoothstep(.0,.62,length(P.xz));
    base=mix(vec3(.38,.008,.018),vec3(.84,.026,.016),oxygen)*(.59+.41*hollow+.18*rough+.16*fleck+.15*micro);
    shine=.33; edgeLight=.86;
  }else{
    n=normalize(n+.54*vec3(rough,micro,fleck));
    base=(species==2?vec3(.86,.71,.53):vec3(.71,.34,.2))*(.75+.43*rough+.33*micro+.35*fleck);
    shine=.34;edgeLight=.29;
  }
  float fres=pow(1.-clamp(dot(v,n),0.,1.),2.7);
  float diff=max(0.,dot(n,k)*.77+.23);
  float fill=max(0.,dot(n,lamp));
  float h=max(dot(n,normalize(k+v)),0.);
  float h2=max(dot(n,normalize(lamp+v)),0.);
  float glow=exp(-.048*(dist-5.)*(dist-5.));
  vec3 col=base*(vec3(.115,.066,.084)+vec3(1.34,1.13,.96)*diff*(.35+glow)
    +vec3(1.3,.64,.45)*fill*.65);
  col+=vec3(1.,.72,.54)*shine*(.24*pow(h,13.)+pow(h,87.)+1.2*pow(h2,68.))*(.36+glow);
  col+=vec3(1.,.15,.061)*edgeLight*fres*(.28+fill+.48*diff);
  // Warm forward scatter through the plasma and a dark falloff down the vessel.
  col+=vec3(.069,.012,.004)*exp(-.45*length(world-vec3(-1.,1.,-5.)));
  float haze=1.-exp(-.0095*dist*dist);
  col=mix(col,vec3(.24,.006,.004)*(.08+.5*glow),haze);
  col*=.26+.74*smoothstep(.44,3.2,dist);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

// Lens blur uses the actual scene depth so the focus follows the 3D geometry.
const lens = `
uniform sampler2D frame, depth;
uniform vec2 pixel;
varying vec2 uv0;
void main(){
  float z=texture2D(depth,uv0).x;
  float d=4./(40.-z*39.9);
  float coc=clamp(abs(1.-5.2/d)*6.3-1.45,0.,10.5);
  vec3 col=texture2D(frame,uv0).rgb;
  if(coc>.15){
    vec2 offset=vec2(.36,0.);
    for(int i=0;i<14;i++){
      offset=mat2(-.737,.676,-.676,-.737)*offset;
      col+=texture2D(frame,uv0+offset*sqrt(float(i)+.5)*pixel*coc*.74).rgb;
    }
    col/=15.;
  }
  vec2 p=(uv0-.5)*1.45;
  // Depth discontinuities occlude some of the light next to a nearby cell.
  float occlusion=0.;
  vec2 dir=vec2(1.,0.);
  for(int j=0;j<10;j++){
    dir=mat2(-.737,.676,-.676,-.737)*dir;
    vec2 pos=uv0+dir*pixel*(3.+float(j)*2.4);
    float behind=d-4./(40.-texture2D(depth,pos).x*39.9);
    occlusion+=smoothstep(.05,.5,behind)*(1.-smoothstep(.7,2.4,behind));
  }
  col*=1.-.058*occlusion;
  col*=1.-.57*dot(p,p);
  col=col/(col+.83)*1.47;
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

export function bloodstream() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(66, 1, 0.1, 40);
  scene.background = new T.Color(0x380505);
  const grain = { value: noiseVolume() },
    clock = { value: 0 },
    oxygen = { value: 1 };
  const material = (species) =>
    new T.ShaderMaterial({
      uniforms: { species: { value: species }, grain, clock, oxygen },
      vertexShader: vertex,
      fragmentShader: fragment,
    });
  const wall = new T.Mesh(lumen(), material(0));
  wall.name = "Vessel lining";
  scene.add(wall);
  let seed = 81;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const red = redCellGeometry(),
    white = new T.IcosahedronGeometry(1, 55);
  const p = white.attributes.position;
  const noise = new ImprovedNoise();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const r =
      1 +
      0.13 * noise.noise(x * 4, y * 4, z * 4) +
      0.105 * noise.noise(x * 10, y * 10, z * 10) +
      0.058 * noise.noise(x * 23, y * 23, z * 23);
    p.setXYZ(i, x * r, y * r, z * r);
  }
  white.computeVertexNormals();
  // Small suspended glints provide depth cues, with a soft edge on each speck.
  const dust = new T.BufferGeometry();
  const cloud = new Float32Array(1800);
  for (let i = 0; i < cloud.length; i += 3) {
    const a = random() * tau,
      r = Math.sqrt(random()) * 3.8;
    cloud.set([r * Math.cos(a), r * Math.sin(a), -random() * 19], i);
  }
  dust.setAttribute("position", new T.BufferAttribute(cloud, 3));
  const glints = new T.Points(
    dust,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { clock },
      vertexShader: `uniform float clock; varying float lum;
    void main(){
      vec3 p=position;
      float r=length(p.xy)/4.15;
      p.z=1.-mod(-p.z-clock*1.61*(1.-r*r*r),19.);
      p.xy+=vec2(.014*p.z*p.z,.52*sin(p.z*.32));
      vec4 v=viewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(14./abs(v.z),1.,7.);
      lum=.16*smoothstep(0.,2.,-v.z)*(1.-smoothstep(6.,14.,-v.z));
    }`,
      fragmentShader: `varying float lum;
      void main(){gl_FragColor=vec4(1.,.6,.33,lum*(1.-smoothstep(.0,.5,length(gl_PointCoord-.5))));}`,
    }),
  );
  glints.frustumCulled = false;
  scene.add(glints);
  const cells = [];
  function population(name, geometry, type, rows) {
    const mesh = new T.InstancedMesh(geometry, material(type), rows.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    cells.push({ mesh, rows, type });
  }
  const discs = [],
    whites = [],
    fragments = [];
  // Staggered streams at three radii keep the cells separated as they pass.
  const lanes = [
    [1.06, 3, 8],
    [2.21, 6, 8],
    [3.19, 9, 8],
  ];
  for (const [r, n, count] of lanes) {
    for (let lane = 0; lane < n; lane++) {
      const angle = (lane * tau) / n + 0.44 * r,
        start = random() * 2.6;
      for (let i = 0; i < count; i++) {
        const isWhite = r === 3.19 && lane === 2 && i === 3;
        const z = (i * 24.3) / count + start;
        (isWhite ? whites : discs).push({
          r,
          angle,
          z,
          size: isWhite ? 0.79 : 0.49 + random() * 0.14,
          spin: random() * tau,
          tilt: random() * tau,
        });
      }
    }
  }
  for (let i = 0; i < 130; i++)
    fragments.push({
      r: 3.8 * Math.sqrt(random()),
      angle: random() * tau,
      z: random() * 24.3,
      size: 0.045 + random() * 0.093,
      spin: random() * tau,
      tilt: random() * tau,
    });
  population("Red blood cells", red, 1, discs);
  population("White blood cell", white, 2, whites);
  population("Platelets", new T.IcosahedronGeometry(1, 1), 3, fragments);
  const dummy = new T.Object3D();
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  });
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pixel = { value: new T.Vector2() };
  screen.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          frame: { value: target.texture },
          depth: { value: target.depthTexture },
          pixel,
        },
        vertexShader:
          "varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: lens,
      }),
    ),
  );
  let travel = 0;
  return {
    resize(w, h, ratio, zoom) {
      camera.aspect = w / h;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      const scale = Math.min(1.5, ratio, 1400 / Math.max(w, h));
      target.setSize(Math.round(w * scale), Math.round(h * scale));
      pixel.value.set(1 / target.width, 1 / target.height);
    },
    draw(renderer, dt, beat, level, rotation) {
      camera.rotation.set(rotation.x, rotation.y, 0, "YXZ");
      oxygen.value = level === "high" ? 1 : 0;
      clock.value += dt;
      const t = clock.value;
      travel +=
        dt * (1.48 + 0.84 * Math.exp(-(((beat % 1) - 0.41) ** 2) / 0.037));
      for (const { mesh, rows, type } of cells) {
        rows.forEach(({ r, angle, z, size, spin, tilt }, i) => {
          const depth =
            2 -
            ((((z - travel * streamSpeed(r / radius)) % 24.3) + 24.3) % 24.3);
          const a =
            angle +
            0.066 * Math.sin(0.36 * depth + 0.23 * t + r) +
            0.023 * Math.sin(spin + t);
          const radial = r + 0.079 * Math.sin(t * 0.57 + tilt);
          dummy.position.set(
            bend(depth) + radial * Math.cos(a),
            rise(depth) + radial * Math.sin(a),
            depth,
          );
          dummy.rotation.set(
            tilt + t * (0.28 + 0.14 * r),
            spin + 0.31 * Math.cos(t + tilt),
            a + t * 0.29,
          );
          dummy.scale.set(size, type === 3 ? size * 0.49 : size, size);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, ortho);
    },
  };
}

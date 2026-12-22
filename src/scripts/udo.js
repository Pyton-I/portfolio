// UDO: мини-помощник. Лёгкая модель (udo.glb) + пластилиновый шейдер без текстур.
// Небольшой canvas двигается по странице через CSS transform, поэтому весь экран не перерисовывается.
import { Color, LinearSRGBColorSpace, Matrix4, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const vertex = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float stretch; uniform vec2 bend; uniform mat4 rest, turn;
varying vec3 vRest, vP, vN, vView, vC;
void main() {
  vC = color.rgb; vRest = (rest * vec4(position, 1.)).xyz;
  vec3 transformed = position, objectNormal = normal;
  #include <morphnormal_vertex>
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz, n = normalize(mat3(modelMatrix) * objectNormal);
  // Растяжение с сохранением объёма: середина тоньше или толще, чем верх и низ.
  float h = clamp(p.y / .9, 0., 1.), k0 = 1. / sqrt(stretch) - 1.;
  float k = 1. + k0 * (.65 + .6 * sin(PI * h)), dk = k0 * .6 * PI * cos(PI * h) / .9;
  n = vec3(n.x / k, (n.y - dk * (p.x * n.x + p.z * n.z) / k) / stretch, n.z / k);
  p = vec3(p.x * k, p.y * stretch, p.z * k);
  // Изгиб: низ на месте, уши отстают.
  vec2 g = 2. * bend * h / .9; p.xz += bend * h * h; n.y -= dot(n.xz, g) / stretch;
  vP = p; vN = normalize(n);                       // свет закреплён за персонажем до поворота
  vec4 w = turn * vec4(p, 1.); vView = transpose(mat3(turn)) * vec3(0., 0., 1.);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragment = /* glsl */`
varying vec3 vRest, vP, vN, vView, vC;
uniform vec3 body, white, black, ambient; uniform float lumps;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
const mat3 R = mat3(.8, .48, -.36, -.6, .64, -.48, 0., .6, .8);
float clay(vec3 p) { p = R * p; p += .05 * noise(p * 5.); float a = noise(p * vec3(6., 9., 6.)); p = R * p; return a * .5 + abs(noise(p * vec3(10., 15., 10.) + 4.) - .5) * .42 + noise(R * p * 34.) * .07; }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
// Лампы из UDO.blend: положение, мощность.
vec3 L(vec3 pos, float e, vec3 n, vec3 v, float wrap, inout float sp) {
  vec3 l = pos - vP; float r2 = dot(l, l); l /= sqrt(r2); float i = e / r2 * .1013;
  sp += i * pow(max(dot(n, normalize(l + v)), 0.), 22.) * max(dot(n, l), 0.);
  return vec3(i) * max((dot(n, l) + wrap) / (1. + wrap), 0.);
}
void main() {
  vec3 n = normalize(vN), v = normalize(vView);
  float e = .012, c = clay(vRest);
  vec3 gr = vec3(clay(vRest + vec3(e,0,0)), clay(vRest + vec3(0,e,0)), clay(vRest + vec3(0,0,e))) - c;
  gr /= e; gr -= n * dot(gr, n); n = normalize(n - gr * lumps * (1. - max(vC.g, .7 * vC.b)));   // на белках вмятин нет, иначе тень рвётся
  float sp = 0., ao = vC.r, w = .9 * vC.g;                       // w: мягкий край тени на белках
  vec3 light = L(vec3(-1.56, 1.54, 2.6), 50., n, v, .3 + w, sp) + L(vec3(2.8, .58, 1.1), 20., n, v, .35 + w, sp)
    + L(vec3(1.07, 2.13, -.34), 80., n, v, .02 + w, sp) + L(vec3(0., 4.94, 0.), 100., n, v, .05 + w, sp) + L(vec3(-.26, .35, .8), 1., n, v, 0., sp);
  vec3 alb = mix(mix(body, white, vC.g), black, vC.b);
  // Полутень уходит в насыщенный оранжевый: свет рассеивается внутри пластилина.
  float skin = (1. - vC.g) * (1. - vC.b); vec3 occ = mix(vec3(ao), pow(vec3(ao), vec3(.9, 1.15, 1.5)), skin);
  light = light / (1. + .4 * light) * mix(1.38, 1.06, vC.g);              // мягкая засветка вместо пересвета
  float shade = 1. - smoothstep(.45, 1.05, light.r);         // тень теплеет, а не сереет
  vec3 col = alb * (light * occ + ambient * ao);
  col *= mix(vec3(1.), vec3(1.1, .86, .4), shade * skin);
  col += (vec3(.5, .45, .3) * sp * .4 + skin * vec3(.08, .2, .26) * smoothstep(.9, 1.65, light.r)) * ao * (1. - .8 * vC.b);
  col *= mix(1., smoothstep(.02, .42, ao), skin);           // внутри рта темно
  float over = max(max(col.r, col.g), col.b); if (over > 1.) col = mix(col / over, vec3(1.), min((over - 1.) * .1, .3));
  float f = pow(1. - max(dot(n, v), 0.), 2.2) * (1. - .75 * smoothstep(.35, .95, n.y)); col *= mix(vec3(1.), vec3(.62, .36, .05), f * skin); col *= 1. - .3 * f * vC.g;
  gl_FragColor = vec4(srgb(clamp(col, 0., 1.)), 1.);
}`;

const EYES = ['Smile', 'Scare', 'Serious', 'Angry', 'Stars'], MOUTH = ['Smile', 'Scare', 'Serious', 'Angry'];
/** настроение: [глаза, рот] */
export const MOODS = { calm: ['', 'Smile'], happy: ['Smile', 'Smile'], scared: ['Scare', 'Scare'], serious: ['Serious', 'Serious'], angry: ['Angry', 'Angry'], wow: ['Stars', 'Scare'], neutral: ['', ''] };
const spring = (k, d, x = 0) => ({ x, v: 0, to: x, step(dt) { this.v += ((this.to - this.x) * k - this.v * d) * dt; this.x += this.v * dt; return this.x; } });
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Udo {
  /** size: высота персонажа в px; canvas вокруг него больше, чтобы хватило на растяжение */
  static async create({ src, size = 130, parent = document.body, still = false }) {
    const u = new Udo(); Object.assign(u, { size, still, box: size * 2.2, px: 0, py: 0, jumping: null });
    const r = u.renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: still });
    r.outputColorSpace = LinearSRGBColorSpace; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(u.box, u.box);
    u.canvas = r.domElement; Object.assign(u.canvas.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none', willChange: 'transform' }); u.canvas.setAttribute('aria-hidden', 'true');
    const span = 2.2 * .93; u.camera = new OrthographicCamera(-span / 2, span / 2, span * .86, -span * .14, -5, 5);
    const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(src);
    g.scene.updateMatrixWorld(true); u.bones = {};
    g.scene.traverse((o) => { if (o.isBone) { u.bones[o.name] = o; } if (o.isSkinnedMesh) u.mesh = o; });
    u.mesh.frustumCulled = false; u.dict = u.mesh.morphTargetDictionary;
    u.uniforms = { stretch: { value: 1 }, bend: { value: new Vector2() }, rest: { value: u.mesh.matrixWorld.clone() }, turn: { value: new Matrix4() }, lumps: { value: .021 },
      body: { value: new Color(.88, .57, .07) }, white: { value: new Color(.908, .908, .908) }, black: { value: new Color(.004, .004, .004) }, ambient: { value: new Vector3(.17, .165, .16) } };
    u.mesh.material = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: u.uniforms, vertexColors: true });
    u.shadow = new Mesh(new PlaneGeometry(1.25, .13), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: .5 } },
      vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 p; uniform float a; void main(){ float d = 1. - smoothstep(0., 1., length(p)); gl_FragColor = vec4(vec3(.12, .06, .03) , d * d * a); }' }));
    u.shadow.position.set(0, .005, -2); u.scene = new Scene().add(g.scene, u.shadow);
    u.s = { stretch: spring(260, 11, 1), bx: spring(150, 8), gx: spring(120, 16), gy: spring(120, 16), yaw: spring(70, 13), lid: spring(500, 38) };
    u.w = {}; u.mood('calm'); u.nextBlink = 2; u.t = 0; parent.append(u.canvas); u.pose(1); u.render(); return u;
  }
  resize(size) { this.size = size; this.box = size * 2.2; this.renderer.setSize(this.box, this.box); this.move(); }
  mood(name, ms = 0) { this.now = name; clearTimeout(this.mt); if (ms) this.mt = setTimeout(() => this.mood('calm'), ms); }
  /** поставить ногами в точку (px относительно родителя) */
  place(x, y) { this.px = x; this.py = y; this.jumping = null; this.move(); }
  /** посмотреть в точку (те же координаты) */
  look(x, y) { const e = this.py - this.size * .4; this.s.gx.to = clamp((x - this.px) / 320, -1, 1); this.s.gy.to = clamp((e - y) / 260, -1, 1); this.s.yaw.to = clamp((x - this.px) / 700, -1, 1) * .45; }
  /** прыгнуть в точку; onLand вызывается при касании */
  jump(x, y, onLand) {
    this.want = { x, y, onLand }; if (this.jumping) return;
    this.start();
  }
  start() {
    const { x, y, onLand } = this.want; this.want = null; const dx = x - this.px, dy = y - this.py, dist = Math.hypot(dx, dy);
    this.jumping = { t: 0, x0: this.px, y0: this.py, x, y, dx, h: Math.max(50, dist * .22) + Math.max(0, -dy) * .25, air: clamp(.34 + dist / 1900, .36, .75), onLand };
    this.s.stretch.to = .66;
  }
  move() { this.canvas.style.transform = `translate3d(${this.px - this.box / 2}px,${this.py - this.box * .86}px,0)`; }
  update(dt) {
    dt = Math.min(dt, .05); this.t += dt; const s = this.s, j = this.jumping, crouch = .13; let lift = 0;
    if (j) {
      j.t += dt; const p = clamp((j.t - crouch) / j.air, 0, 1);
      if (j.t >= crouch) {
        const vy = (1 - 2 * p); s.stretch.to = 1 + .38 * Math.abs(vy) * (p < .5 ? 1 : .8); lift = 4 * p * (1 - p); s.bx.to = -clamp(j.dx / 900, -1, 1) * .3 * (1 - p * .5);
        this.px = j.x0 + (j.x - j.x0) * p; this.py = j.y0 + (j.y - j.y0) * p - j.h * lift; s.yaw.to = clamp(j.dx / 300, -1, 1) * .5; this.move();
      }
      if (p >= 1) { this.jumping = null; s.stretch.to = 1; s.stretch.x = 1.1; s.stretch.v = -9; s.bx.to = 0; s.bx.v += clamp(j.dx / 400, -1, 1) * 1.6; if (!this.want) j.onLand?.(); if (this.want) this.start(); }
    }
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blinkT = .13; this.nextBlink = 2 + Math.random() * 3.5; }
    this.blinkT = Math.max(0, (this.blinkT || 0) - dt); s.lid.to = this.sleep ? 1 : this.blinkT > 0 ? 1.05 : 0;
    for (let i = 0; i < 4; i++) for (const k in s) s[k].step(dt / 4);
    this.lift = lift; this.pose(1 - Math.exp(-dt * 16)); this.render();
  }
  pose(k) {
    const s = this.s, u = this.uniforms, [eye, mouth] = MOODS[this.now], inf = this.mesh.morphTargetInfluences;
    for (const [pre, list, on] of [['eyes', EYES, eye], ['mouth', MOUTH, mouth]]) for (const n of list) { const i = this.dict[pre + n]; const to = n === on ? 1 : 0; inf[i] += (to - inf[i]) * k; }
    inf[this.dict.eyesSerious] = Math.max(inf[this.dict.eyesSerious], clamp(s.lid.x, 0, 1)); // веко закрывает глаз целиком
    const open = 1 - clamp(s.lid.x, 0, 1), gx = s.gx.x * open, gy = s.gy.x * open, breath = Math.sin(this.t * 2.3) * .012, b = this.bones;
    u.stretch.value = clamp(s.stretch.x + (this.jumping ? 0 : breath), .5, 1.8); u.bend.value.set(s.bx.x, 0);
    u.turn.value.makeRotationY(s.yaw.x);
    const rot = (n, x, y, z) => { if (b[n]) b[n].rotation.set(x, y, z); };
    rot('pupilL', -gy * .2, gx * .2, 0); rot('pupilR', -gy * .2, gx * .2, 0);
    const lid = s.lid.x * LID; rot('lidL', lid, 0, 0); rot('lidR', lid, 0, 0);
    const wob = s.bx.v * .05; rot('earL', 0, 0, -s.bx.x * .5 + wob + Math.sin(this.t * 1.7) * .02); rot('earR', 0, 0, -s.bx.x * .5 + wob - Math.sin(this.t * 1.7 + .6) * .02);
    const run = this.jumping ? this.lift || 0 : 0; rot('legL', run * .5, 0, run * .12); rot('legR', -run * .4, 0, -run * .12);
    this.shadow.material.uniforms.a.value = .6 * (1 - Math.min(1, (this.lift || 0) * 2.2)); this.shadow.scale.x = 1 / Math.sqrt(u.stretch.value);
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
const LID = 2.55;

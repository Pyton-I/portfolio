// 3D-блок с шейдером «Cel Shade 3 Tones (Soft)». Теней нет, вместо них запечён Ambient Occlusion.
// Лампы поворачиваются за камерой только по кругу (ось Z в Blender), приближение и наклон на них не влияют.
// Параметры материалов и лампы лежат в extras файла .glb. Кадр рисуется, только пока блок виден.
import {
  AnimationMixer, LinearSRGBColorSpace, Mesh, NoColorSpace, PerspectiveCamera, Scene, ShaderMaterial, Timer, Vector3, WebGLRenderer,
  type Material, type MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// x, y - половины сторон прямоугольной лампы; без них лампа считается точкой, а последняя из четырёх - прожектором
type Light = { p: number[]; d: number[]; c: number[]; spot?: number[]; x?: number[]; y?: number[] };
const v3 = (a: number[] = [0, 0, 0]) => new Vector3(...(a as [number, number, number]));

const vertex = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
centroid varying vec2 vUv, vLm; varying vec3 vN, vP;
varying vec3 vC;
void main() {
  vUv = uv; vC = vec3(0.);
  #ifdef USE_UV1
  vLm = uv1;
  #endif
  #ifdef SMOKE
  vC = color.rgb;
  #endif
  #ifdef FIGURE
  vN = normalize(mat3(modelMatrix) * normal);
  #endif
  vec3 transformed = position;
  #include <morphtarget_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragment = /* glsl */`
centroid varying vec2 vUv, vLm; varying vec3 vN, vP, vC;
uniform sampler2D map, lm; uniform float rough, opacity; uniform vec3 cH, cM, cS; uniform vec4 range;
uniform vec3 lp[LAMPS], ld[LAMPS], lc[LAMPS]; uniform vec2 spot;
#ifdef AREA
uniform vec3 lx[LAMPS], ly[LAMPS], em; uniform sampler2D fixedLight; uniform float metal, f0, tile;
#endif
const float PI = 3.14159265;
vec3 srgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
#ifndef AREA
// сила лампы в точке без учёта наклона поверхности; лампа 3 - прожектор
vec3 lamp(int i, out vec3 l) {
  l = lp[i] - vP; float r2 = dot(l, l); l /= sqrt(r2);
  float cs = dot(-l, ld[i]), w = max(cs, 0.);
  if (i == 3) { float c0 = cos(spot.x * .5); w = smoothstep(0., 1., (cs - c0) / ((1. - c0) * spot.y)); }
  return lc[i] * w / r2;
}
#endif
float ggx(vec3 n, vec3 v, vec3 l) {
  vec3 h = normalize(v + l); float a = rough * rough, a2 = a * a, nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), 1e-3);
  float d = nh * nh * (a2 - 1.) + 1.;
  return a2 / (PI * d * d) * .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-5) * (.034 + .966 * pow(1. - max(dot(v, h), 0.), 5.));
}
#ifdef AREA
// GGX без Френеля; .1 учитывает размер ламп
float gloss(vec3 n, vec3 v, vec3 l) {
  vec3 h = normalize(v + l); float a = rough * rough + .1, a2 = a * a, nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), 1e-3);
  float d = nh * nh * (a2 - 1.) + 1.;
  return a2 / (PI * d * d) * .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-5);
}
// отражение прямоугольной лампы в гладкой поверхности
float mirror(int i, vec3 r) {
  float dn = dot(r, ld[i]), t = dot(lp[i] - vP, ld[i]) / dn;
  if (dn > -1e-3 || t < 0.) return 0.;
  vec3 q = vP + r * t - lp[i]; vec2 e = vec2(length(lx[i]), length(ly[i])), p = abs(vec2(dot(q, lx[i]) / e.x, dot(q, ly[i]) / e.y)), s = 1. - smoothstep(e - .04, e + .04, p);
  return s.x * s.y / (4. * e.x * e.y);
}
#endif
void main() {
#ifdef FLOOR
  gl_FragColor = texture2D(map, vUv);
#elif defined(SMOKE)
  gl_FragColor = vec4(srgb(vC), opacity);
#elif defined(MATCAP)                                         // жемчуг, стекло и блик глаза: снимки шара с этими материалами
  vec3 m = normalize((viewMatrix * vec4(normalize(vN), 0.)).xyz);
  gl_FragColor = texture2D(map, vec2((m.x * .48 + .5 + tile) / 3., .5 - m.y * .48));
#elif defined(EYE)
  gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.);
#elif defined(AREA)                                           // прямоугольные лампы и металл
  float ao = texture2D(lm, vLm).r, f = texture2D(fixedLight, vLm).r; f *= f * .6; // f - слабые лампы, закреплённые на фигуре
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP), r;
  if (!gl_FrontFacing) n = -n;
  r = reflect(-v, n);
  float L = .008, G = 0.;
  for (int i = 0; i < LAMPS; i++) {
    for (float s = -.577; s < 1.; s += 1.154) {
      vec3 l = lp[i] + ly[i] * s - vP; float r2 = dot(l, l); l /= sqrt(r2);
      float e = lc[i].r * .5 * max(dot(-l, ld[i]), 0.) * max(dot(n, l), 0.) / r2; L += e / PI;
      if (rough > .1) G += e * gloss(n, v, l);
    }
    if (rough <= .1) G += lc[i].r * mirror(i, r);
  }
  L = L * ao + f; G = G * ao + f * .7 + .008;
  float inv = clamp(1. - .5 * L, 0., 1.);
  float a = smoothstep(range.x - range.y * .5, range.x + range.y * .5 + .001, inv);
  float b = smoothstep(range.z - range.w * .5, range.z + range.w * .5 + .001, inv);
  vec3 base = mix(cH, mix(cM, cS, b), a);
  #ifdef WOOD
  vec3 bark = lin(texture2D(map, vUv).rgb); base = mix(bark, bark * base, .6);
  #endif
  vec3 F = mix(vec3(f0), base, metal); F += (1. - F) * pow(1. - max(dot(n, v), 0.), 5.) * (1. - rough);
  gl_FragColor = vec4(srgb(base * (1. - metal) * L * .96 + F * G + em), 1.);
#else
  float ao = texture2D(lm, vLm).r;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  #ifdef METAL                                               // металл: снимок шара с этим материалом, свет идёт за камерой
  vec3 c = texture2D(map, vec2(1., -1.) * (viewMatrix * vec4(n, 0.)).xy * .47 + .5).rgb;
  vec3 l; float near = lamp(0, l).r / 2.65 + lamp(3, l).r * .5;   // 2.65 - основная лампа там, где снят шар
  gl_FragColor = vec4(c * mix(.5, 1., smoothstep(.55, 1.3, near)) * mix(.55, 1., ao), 1.);
  #else
  vec3 L = vec3(.001), S = vec3(0.);
  for (int i = 0; i < LAMPS; i++) {
    vec3 l; vec3 e = lamp(i, l); e *= max(dot(n, l), 0.); L += e / PI;
    #ifndef WOOD
    S += e * ggx(n, v, l);
    #endif
  }
  L *= ao;
  float inv = clamp(1. - .5 * max(L.r, max(L.g, L.b)), 0., 1.); // маска тонов: самый яркий канал (HSV Value), как в Blender
  #ifdef WOOD
  gl_FragColor = vec4(srgb(mix(vec3(.061, .018, .012), lin(texture2D(map, vUv).rgb), 1. - smoothstep(.258, .849, inv))), 1.);
  #else
  float a = smoothstep(range.x - range.y * .5, range.x + range.y * .5 + .001, inv);
  float b = smoothstep(range.z - range.w * .5, range.z + range.w * .5 + .001, inv);
  gl_FragColor = vec4(srgb(mix(cH, mix(cM, cS, b), a) * L * .96 + S * ao), 1.);
  #endif
  #endif
#endif
}`;

async function start(box: HTMLElement) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false });
  renderer.outputColorSpace = LinearSRGBColorSpace; // шейдер сам переводит цвет в sRGB
  const canvas = renderer.domElement, scene = new Scene();
  const gltf = await new GLTFLoader().loadAsync(box.dataset.src!);
  const { lights, view } = gltf.scene.userData as { lights: Light[]; view: { position: number[]; target: number[]; fov: number } };
  const area = !!lights[0].x, spotLamp = lights.find((l) => l.spot);
  const shared = {
    spot: { value: spotLamp?.spot ?? [0, 0] }, lx: { value: lights.map((l) => v3(l.x)) }, ly: { value: lights.map((l) => v3(l.y)) },
    lp: { value: lights.map((l) => v3(l.p)) }, ld: { value: lights.map((l) => v3(l.d).normalize()) }, lc: { value: lights.map((l) => v3(l.c)) },
  };
  const made = new Map<Material, ShaderMaterial>();
  gltf.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const src = o.material as MeshStandardMaterial, e = src.userData, kind: string = e.kind;
    if (!made.has(src)) {
      for (const t of [src.map, src.aoMap, src.emissiveMap]) if (t) { t.colorSpace = NoColorSpace; t.needsUpdate = true; }
      made.set(src, new ShaderMaterial({
        vertexShader: vertex, fragmentShader: fragment, transparent: src.transparent, depthWrite: !src.transparent, side: src.side,
        defines: { [kind.toUpperCase()]: '', LAMPS: lights.length, ...(area && { AREA: '' }), ...(o.geometry.attributes.uv1 && { USE_UV1: '', FIGURE: '' }) }, vertexColors: kind === 'smoke',
        uniforms: { ...shared, map: { value: src.map }, lm: { value: src.aoMap }, rough: { value: e.rough ?? 1 }, opacity: { value: e.opacity ?? 1 }, cH: { value: v3(e.h) }, cM: { value: v3(e.m) }, cS: { value: v3(e.s) }, range: { value: e.range ?? [0, 0, 0, 0] },
          fixedLight: { value: src.emissiveMap }, metal: { value: e.metal ?? 0 }, f0: { value: e.f0 ?? .034 }, em: { value: v3(e.em) }, tile: { value: e.tile ?? 0 } },
      }));
    }
    o.material = made.get(src)!;
  });
  scene.add(gltf.scene);

  const camera = new PerspectiveCamera(view.fov, 1, .1, 30), controls = new OrbitControls(camera, canvas);
  camera.position.copy(v3(view.position)); controls.target.copy(v3(view.target));
  Object.assign(controls, { enablePan: false, enableDamping: true, enableZoom: false, minDistance: 1.2, maxDistance: 5, maxPolarAngle: Math.PI * .52 });
  canvas.style.touchAction = 'pan-y'; // вертикальный свайп листает страницу
  // колесо приближает только после нажатия на модель, иначе оно листает страницу
  canvas.addEventListener('pointerdown', () => { controls.enableZoom = true; box.classList.add('used'); });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !e.buttons) controls.enableZoom = false; });

  const up = new Vector3(0, 1, 0), pivot = v3(view.target), home = lights.map((l) => [v3(l.p).sub(pivot), v3(l.d).normalize(), v3(l.x), v3(l.y)]);
  const angle = () => Math.atan2(camera.position.x - pivot.x, camera.position.z - pivot.z), start0 = angle();
  const turnLights = () => {
    const a = angle() - start0;
    home.forEach(([p, d, x, y], i) => { shared.lp.value[i].copy(p).applyAxisAngle(up, a).add(pivot); shared.ld.value[i].copy(d).applyAxisAngle(up, a); shared.lx.value[i].copy(x).applyAxisAngle(up, a); shared.ly.value[i].copy(y).applyAxisAngle(up, a); });
  };

  const mixer = new AnimationMixer(gltf.scene), timer = new Timer();
  const moving = gltf.animations.length > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  gltf.animations.forEach((a) => mixer.clipAction(a).play());
  const draw = () => { controls.update(); turnLights(); timer.update(); if (moving) mixer.update(Math.min(timer.getDelta(), .1)); renderer.render(scene, camera); };
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
  }).observe(box);
  new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? draw : null)).observe(box);
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', box.dataset.alt!);
  box.append(canvas); draw(); box.classList.add('ready');
}

// модель грузится, когда блок подходит к экрану; без WebGL остаётся картинка
const near = new IntersectionObserver((list) => list.forEach((e) => {
  if (!e.isIntersecting) return;
  near.unobserve(e.target);
  start(e.target as HTMLElement).catch((err) => console.error('3D:', err));
}), { rootMargin: '400px' });
document.querySelectorAll('.cel').forEach((b) => near.observe(b));

// Render 3D sylwetki w czasie rzeczywistym (three.js). Ładowany leniwie przez <msj-avatar>.
// Obrót wynika z zegara (performance.now), nie z numeru klatki — dlatego jest płynny przy 60/90/120/144 Hz.
// Modele: client/public/avatars/3d/*.bin (generuje tools/avatar-generator/export-meshes.js).
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, MeshBasicMaterial,
  HemisphereLight, DirectionalLight, Group, PlaneGeometry, CanvasTexture, PMREMGenerator, NeutralToneMapping, Color,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const MODEL_VERSION = 11;               // zmień przy ponownym eksporcie siatek (omija cache service workera)
const HEIGHT_M = 1.78;                 // wysokość modelu w scenie
const FOV = 17;
const HAIR_COLOR = { male: '#33221a', female: '#5c3519' };
const TURN_SECONDS = 12;
const MORPH_MS = 650;

// Strefy ubrania liczone na poziomie piksela (te same reguły co w generatorze: wysokość względem wzrostu, szerokość w dm).
const lin = (hex) => new Color(hex);                                 // Color(hex) → przestrzeń liniowa (three zarządza kolorami)
function clothingMaterial(female) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0, envMapIntensity: 0.85 });
  const uniforms = {
    uH: { value: 17.5 }, uFemale: { value: female ? 1 : 0 },
    uShorts: { value: lin('#212431') }, uTop: { value: lin('#7C5CFF') }, uShoe: { value: lin('#EEF0F6') }, uSole: { value: lin('#2A2D36') },
  };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aArm;\nvarying vec3 vObj;\nvarying float vArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vArm = aArm;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying float vArm;\nuniform float uH; uniform float uFemale;\nuniform vec3 uShorts; uniform vec3 uTop; uniform vec3 uShoe; uniform vec3 uSole;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float cloth = 0.0;
      {
        float f = vObj.y;
        float ax = abs(vObj.x) * uH;
        float body = 1.0 - smoothstep(0.3, 0.7, vArm);
        float waist = mix(0.575, 0.545, uFemale);
        float hem = mix(0.36, 0.405, uFemale);
        float w = 0.0035;
        float shorts = smoothstep(hem - w, hem + w, f) * (1.0 - smoothstep(waist - w, waist + w, f)) * body;
        // Top sportowy: dekolt łukiem (opada w środku, rośnie ku ramiączkom), otwory na ramiona od f=0.70.
        float neck = mix(0.742, 0.842, smoothstep(0.62, 1.0, ax));
        float armhole = mix(1.95, 1.47, smoothstep(0.69, 0.72, f));
        float top = uFemale * body * smoothstep(0.645 - w, 0.645 + w, f) * (1.0 - smoothstep(neck - w, neck + w, f)) * (1.0 - smoothstep(armhole - 0.06, armhole + 0.06, ax));
        top *= 1.0 - smoothstep(0.86, 0.9, ax) * (1.0 - smoothstep(0.845, 0.875, f)) * 0.0;
        float shoe = 1.0 - smoothstep(0.036 - 0.003, 0.036 + 0.003, f);
        float sole = 1.0 - smoothstep(0.0085 - 0.002, 0.0085 + 0.002, f);
        diffuseColor.rgb = mix(diffuseColor.rgb, uShorts, shorts);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTop, clamp(top, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, uShoe, shoe);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSole, sole);
        cloth = clamp(shorts + top + shoe, 0.0, 1.0);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = mix(roughnessFactor, 0.88, cloth);');
  };
  m.customProgramCacheKey = () => (female ? 'avatar-f' : 'avatar-m');
  return m;
}

const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

let supportedCache = null;
export function webglSupported() {
  if (supportedCache === null) {
    try { const c = document.createElement('canvas'); supportedCache = Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { supportedCache = false; }
  }
  return supportedCache;
}

// ---------- modele ----------
const variants = new Map();
/** Wczytuje i dekoduje wariant: { pos, col (linear), arm, idx, hairPos, hairIdx, H }. */
export function loadVariant(sex, type) {
  const key = `${sex}-${type}`;
  if (!variants.has(key)) {
    variants.set(key, fetch(`/avatars/3d/${key}.bin?v=${MODEL_VERSION}`).then(async (res) => {
      if (!res.ok) throw new Error(`Model ${key}: HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      const h = new Uint32Array(buf, 0, 6);
      if (h[0] !== 0x33445641) throw new Error('Zły format modelu');
      const [, nV, nI, nHV, nHI] = h;
      const H = new Float32Array(buf, 20, 1)[0];
      const pad4 = (n) => (4 - (n % 4)) % 4;
      let o = 24;
      const pos = new Float32Array(buf, o, nV * 3); o += nV * 12;
      const col8 = new Uint8Array(buf, o, nV * 3); o += nV * 3 + pad4(nV * 3);
      const arm8 = new Uint8Array(buf, o, nV); o += nV + pad4(nV);
      const idx = new Uint16Array(buf, o, nI); o += nI * 2 + pad4(nI * 2);
      const hairPos = new Float32Array(buf, o, nHV * 3); o += nHV * 12;
      const hairIdx = new Uint16Array(buf, o, nHI);
      const lut = Float32Array.from({ length: 256 }, (_, i) => srgbToLinear(i / 255));
      const col = new Float32Array(nV * 3);
      for (let i = 0; i < col.length; i++) col[i] = lut[col8[i]];
      return { pos, col, arm: Float32Array.from(arm8), idx, hairPos, hairIdx, H };
    }).catch((e) => { variants.delete(key); throw e; }));
  }
  return variants.get(key);
}

function hairGeometry(v) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(v.hairPos, 3));
  g.setIndex(new BufferAttribute(v.hairIdx, 1));
  g.computeVertexNormals();
  return g;
}

// ---------- scena ----------
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Scena z jedną postacią. `canvas` — własny element albo null (wtedy tworzymy ukryty, do zrzutów miniatur). */
function createStage(canvas) {
  const renderer = new WebGLRenderer({ canvas: canvas || document.createElement('canvas'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  scene.add(new HemisphereLight(0xffffff, 0x8a93ad, 0.45));
  const key = new DirectionalLight(0xfff1e3, 2.3); key.position.set(-1.1, 1.8, 2.4); scene.add(key);
  const fill = new DirectionalLight(0xcfe0ff, 0.7); fill.position.set(2.0, 0.6, 1.2); scene.add(fill);
  const rim = new DirectionalLight(0xb9a6ff, 2.1); rim.position.set(1.4, 1.2, -2.4); scene.add(rim);
  const rim2 = new DirectionalLight(0xffffff, 1.0); rim2.position.set(-1.6, 0.9, -1.8); scene.add(rim2);

  const camera = new PerspectiveCamera(FOV, 0.5, 0.1, 50);
  const dist = (HEIGHT_M * 0.5 * 1.07) / Math.tan((FOV * Math.PI) / 360);
  camera.position.set(0, HEIGHT_M * 0.5 + 0.06, dist);
  camera.lookAt(0, HEIGHT_M * 0.5, 0);

  const shadow = new Mesh(new PlaneGeometry(0.95, 0.95), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;
  scene.add(shadow);

  const turntable = new Group();
  turntable.scale.setScalar(HEIGHT_M);
  scene.add(turntable);
  const skinMat = { male: clothingMaterial(false), female: clothingMaterial(true) };
  const hairMat = new MeshStandardMaterial({ color: new Color(HAIR_COLOR.male), roughness: 0.72, metalness: 0 });
  const body = new Mesh(new BufferGeometry(), skinMat.male);
  const hair = new Mesh(new BufferGeometry(), hairMat);
  body.frustumCulled = hair.frustumCulled = false;
  turntable.add(body, hair);

  let current = null; // { sex, type, v }
  const setSize = (w, h, dpr) => { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };

  function bodyGeometry(v, pos) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(v.col, 3));
    g.setAttribute('aArm', new BufferAttribute(Float32Array.from(v.arm), 1));
    g.setIndex(new BufferAttribute(v.idx, 1));
    g.computeVertexNormals();
    return g;
  }

  /** Ustawia wariant natychmiast. */
  function setVariant(sex, type, v) {
    body.geometry.dispose(); hair.geometry.dispose();
    body.geometry = bodyGeometry(v, Float32Array.from(v.pos));
    hair.geometry = hairGeometry(v);
    hairMat.color.set(HAIR_COLOR[sex]);
    body.material = skinMat[sex];
    body.material.userData.uniforms.uH.value = v.H;
    current = { sex, type, v };
    morph = null;
  }

  // Płynne przejście między budowami (ta sama topologia: interpolujemy pozycje i kolory).
  let morph = null;
  function morphTo(sex, type, v) {
    if (!current || current.sex !== sex) return setVariant(sex, type, v);
    morph = { from: Float32Array.from(body.geometry.getAttribute('position').array), fromCol: Float32Array.from(body.geometry.getAttribute('color').array), fromArm: Float32Array.from(body.geometry.getAttribute('aArm').array), to: v, start: performance.now(), swappedHair: false, sex, type };
  }
  function stepMorph(now) {
    if (!morph) return false;
    const t = Math.min(1, (now - morph.start) / MORPH_MS);
    const e = t * t * (3 - 2 * t);
    const pos = body.geometry.getAttribute('position');
    const col = body.geometry.getAttribute('color');
    const arm = body.geometry.getAttribute('aArm');
    for (let i = 0; i < arm.array.length; i++) arm.array[i] = morph.fromArm[i] + (morph.to.arm[i] - morph.fromArm[i]) * e;
    arm.needsUpdate = true;
    body.material.userData.uniforms.uH.value += (morph.to.H - body.material.userData.uniforms.uH.value) * 0.2;
    for (let i = 0; i < pos.array.length; i++) {
      pos.array[i] = morph.from[i] + (morph.to.pos[i] - morph.from[i]) * e;
      col.array[i] = morph.fromCol[i] + (morph.to.col[i] - morph.fromCol[i]) * e;
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    body.geometry.computeVertexNormals();
    if (t >= 0.5 && !morph.swappedHair) { hair.geometry.dispose(); hair.geometry = hairGeometry(morph.to); morph.swappedHair = true; }
    if (t >= 1) { current = { sex: morph.sex, type: morph.type, v: morph.to }; morph = null; return false; }
    return true;
  }

  function dispose() {
    body.geometry.dispose(); hair.geometry.dispose(); skinMat.male.dispose(); skinMat.female.dispose(); hairMat.dispose(); shadow.material.map.dispose(); shadow.material.dispose(); shadow.geometry.dispose();
    envTex.dispose(); renderer.dispose(); renderer.forceContextLoss?.();
  }

  return {
    renderer, setSize, setVariant, morphTo, stepMorph, dispose,
    render(yaw) { turntable.rotation.y = yaw; renderer.render(scene, camera); },
    get current() { return current; },
    get morphing() { return Boolean(morph); },
  };
}

// ---------- postać obracająca się (hero) ----------
/** Montuje obracającą się sylwetkę w elemencie `host` (rozmiar CSS w×2w). Zwraca uchwyt do sterowania. */
export function mountHero(host, { width, sex, type, still = false, startYaw = 0, onReady }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'avatar-canvas';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';
  host.append(canvas);
  const stage = createStage(canvas);
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2.5);
  stage.setSize(width, width * 2, dpr());

  let yaw = startYaw;
  let vel = (Math.PI * 2) / TURN_SECONDS;   // rad/s — aktualna prędkość kątowa (wygładzana)
  const cruise = still ? 0 : (Math.PI * 2) / TURN_SECONDS;
  let drag = null;
  let last = 0;
  let raf = 0;
  let active = true;
  let dead = false;
  let lastPaintAt = 0;
  const stats = { frames: 0, maxDt: 0 };
  canvas.__avatarStats = stats;

  const frame = (now) => {
    raf = 0;
    if (dead || !active) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (dt > 0) { stats.frames += 1; stats.maxDt = Math.max(stats.maxDt, dt); }
    if (!drag) {
      vel += (cruise - vel) * (1 - Math.exp(-dt / 0.7));   // po puszczeniu: płynny powrót do obrotu
      yaw += vel * dt;
    }
    stage.stepMorph(now);
    stage.render(yaw);
    lastPaintAt = now;
    if (active) raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && active && !dead && stage.current) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  // przeciąganie: kąt = ruch palca/myszy; po puszczeniu zostaje bezwładność
  const PX_PER_RAD = 120;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, yaw, t: performance.now(), lastX: e.clientX, lastT: performance.now() };
    canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    yaw = drag.yaw + (e.clientX - drag.x) / PX_PER_RAD;
    const dt = Math.max(1, now - drag.lastT) / 1000;
    const inst = (e.clientX - drag.lastX) / PX_PER_RAD / dt;
    vel = vel * 0.6 + inst * 0.4;
    drag.lastX = e.clientX; drag.lastT = now;
    if (!raf) { stage.render(yaw); }
  });
  const up = () => { if (!drag) return; drag = null; canvas.style.cursor = 'grab'; vel = Math.max(-9, Math.min(9, vel)); start(); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  let wanted = `${sex}-${type}`;
  const setVariant = async (s, t) => {
    const key = `${s}-${t}`;
    wanted = key;
    const v = await loadVariant(s, t);
    if (dead || wanted !== key) return;
    if (stage.current) stage.morphTo(s, t, v); else stage.setVariant(s, t, v);
    start();
    if (!stage.morphing && !raf) stage.render(yaw);
  };

  const ready = loadVariant(sex, type).then((v) => {
    if (dead) return;
    stage.setVariant(sex, type, v);
    stage.render(yaw);
    start();
    onReady?.();
  });

  return {
    ready,
    setVariant,
    setActive(on) { active = on; if (on) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    setSize(w) { stage.setSize(w, w * 2, dpr()); if (!raf) stage.render(yaw); },
    get yaw() { return yaw; },
    get stats() { return { ...stats, lastPaintAt }; },
    destroy() { dead = true; cancelAnimationFrame(raf); raf = 0; canvas.remove(); stage.dispose(); },
  };
}

// ---------- miniatury (bez osobnego kontekstu WebGL na każdą) ----------
let thumbStage = null;
let thumbChain = Promise.resolve();
const thumbCache = new Map();
/** Zwraca data-URL PNG ze statyczną sylwetką. Wszystkie miniatury współdzielą jeden renderer, wykonywane po kolei. */
export function renderThumb(sex, type, { width = 56, yawDeg = 20 } = {}) {
  const key = `${sex}-${type}-${width}-${yawDeg}-${Math.round(window.devicePixelRatio || 1)}`;
  if (!thumbCache.has(key)) {
    const job = thumbChain.then(async () => {
      const v = await loadVariant(sex, type);
      thumbStage ||= createStage(null);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      thumbStage.setSize(width, width * 2, dpr);
      thumbStage.setVariant(sex, type, v);
      thumbStage.render((yawDeg * Math.PI) / 180);
      return thumbStage.renderer.domElement.toDataURL('image/png');
    });
    thumbChain = job.catch(() => {});                       // błąd jednej miniatury nie zatrzymuje kolejki
    thumbCache.set(key, job.catch((e) => { thumbCache.delete(key); throw e; }));
  }
  return thumbCache.get(key);
}

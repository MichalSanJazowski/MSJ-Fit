// Render 3D sylwetki w czasie rzeczywistym (three.js). Ładowany leniwie przez <msj-avatar>.
// Obrót wynika z zegara (performance.now), nie z numeru klatki — dlatego jest płynny przy 60/90/120/144 Hz.
// Modele: client/public/avatars/3d/{male,female}-{slim,athletic,heavy}.glb — teksturowane postacie (Meshy) zoptymalizowane
// przez tools/avatar-generator/optimize-glb.js (siatka ~200 tys. trójkątów, tekstury WebP, kompresja meshopt).
// Budowa „zwykła” nie ma własnego modelu: to model szczupły poszerzony o AVERAGE_WIDTH.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferAttribute, Mesh, MeshBasicMaterial, HemisphereLight, DirectionalLight, Group, PlaneGeometry,
  CanvasTexture, PMREMGenerator, NeutralToneMapping,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const MODEL_VERSION = 16;              // zmień przy ponownym eksporcie modeli (omija cache service workera)
const HEIGHT_M = 1.78;                 // wysokość modelu w scenie
const FOV = 17;
const TURN_SECONDS = 12;
const MORPH_MS = 450;
const AVERAGE_WIDTH = 1.07;            // „zwykła” = model szczupły, szerzej w osiach x/z

let supportedCache = null;
export function webglSupported() {
  if (supportedCache === null) {
    try { const c = document.createElement('canvas'); supportedCache = Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { supportedCache = false; }
  }
  return supportedCache;
}

// ---------- modele ----------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Pamięć GPU: jeden model to ~25 MB tekstur, więc w cache trzymamy tylko ostatnie MAX_CACHED (hero), a miniatury ładują
// modele „na chwilę” i zwalniają je zaraz po wyrenderowaniu.
const MAX_CACHED = 2;
const files = new Map();      // klucz pliku → Promise<{ geometry, material }> (kolejność = ostatnie użycie)

const disposeEntry = (p) => p.then(({ geometry, material }) => {
  geometry.dispose();
  for (const v of Object.values(material)) if (v?.isTexture) v.dispose();
  material.dispose();
}, () => {});

async function parseFile(key) {
  const res = await fetch(`/avatars/3d/${key}.glb?v=${MODEL_VERSION}`);
  if (!res.ok) throw new Error(`Model ${key}: HTTP ${res.status}`);
  const gltf = await loader.parseAsync(await res.arrayBuffer(), '');
  let mesh = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error(`Model ${key}: brak siatki`);
  const { material, geometry } = mesh;
  // Siatka jest skwantyzowana (int16): skala i przesunięcie siedzą w węźle sceny — wypiekamy je w geometrii (float).
  gltf.scene.updateMatrixWorld(true);
  const p = geometry.getAttribute('position');
  const f = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { f[i * 3] = p.getX(i); f[i * 3 + 1] = p.getY(i); f[i * 3 + 2] = p.getZ(i); }
  geometry.setAttribute('position', new BufferAttribute(f, 3));
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (material[k]) material[k].anisotropy = 8;
  material.envMapIntensity = 0.9;        // połysk skóry z oryginalnej mapy chropowatości (bez sztucznego ograniczania)
  return { geometry, material };
}

const loadFile = (key) => {
  if (files.has(key)) { const p = files.get(key); files.delete(key); files.set(key, p); return p; }   // odśwież kolejność
  const p = parseFile(key).catch((e) => { files.delete(key); throw e; });
  files.set(key, p);
  while (files.size > MAX_CACHED) {
    const [k, old] = files.entries().next().value;
    files.delete(k);
    disposeEntry(old);
  }
  return p;
};

/**
 * Wczytuje wariant: { key, geometry, material, sx, release } (sx — mnożnik szerokości względem modelu bazowego).
 * `transient` (miniatury): nie zapełnia cache — po użyciu wywołaj release(), co zwolni pamięć GPU.
 */
export function loadVariant(sex, type, { transient = false } = {}) {
  const base = type === 'average' ? 'slim' : type;
  const key = `${sex}-${base}`;
  const extra = { key: `${sex}-${type}`, sx: type === 'average' ? AVERAGE_WIDTH : 1 };
  if (!transient || files.has(key)) return loadFile(key).then((f) => ({ ...f, ...extra, release() {} }));
  return parseFile(key).then((f) => ({ ...f, ...extra, release() { disposeEntry(Promise.resolve(f)); } }));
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
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  scene.add(new HemisphereLight(0xffffff, 0x8a93ad, 0.55));
  const key = new DirectionalLight(0xfff1e3, 1.5); key.position.set(-1.1, 1.8, 2.4); scene.add(key);
  const fill = new DirectionalLight(0xcfe0ff, 0.5); fill.position.set(2.0, 0.6, 1.2); scene.add(fill);
  const rim = new DirectionalLight(0xb9a6ff, 1.2); rim.position.set(1.4, 1.2, -2.4); scene.add(rim);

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
  const body = new Mesh();
  body.frustumCulled = false;
  turntable.add(body);

  let current = null; // { sex, type, v }
  let pop = null;     // krótka animacja szerokości po zmianie budowy
  const setSize = (w, h, dpr) => { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };

  /** Ustawia wariant natychmiast. */
  function setVariant(sex, type, v) {
    body.geometry = v.geometry;
    body.material = v.material;
    body.scale.set(v.sx, 1, v.sx);
    shadow.scale.setScalar(0.8 + v.sx * 0.25);
    current = { sex, type, v };
    pop = null;
  }

  // Zmiana budowy: nowy model od razu, ale jego szerokość „dochodzi” z poprzedniej (bez skoku).
  function morphTo(sex, type, v) {
    const from = body.scale.x;
    setVariant(sex, type, v);
    pop = { from, to: v.sx, start: performance.now() };
    body.scale.set(from, 1, from);
  }
  function stepMorph(now) {
    if (!pop) return false;
    const t = Math.min(1, (now - pop.start) / MORPH_MS);
    const e = 1 - (1 - t) ** 3;
    const w = pop.from + (pop.to - pop.from) * e;
    body.scale.set(w, 1, w);
    if (t >= 1) { pop = null; return false; }
    return true;
  }

  function dispose() {
    // geometria i materiały modeli są wspólne (cache) — nie zwalniamy ich tutaj
    shadow.material.map.dispose(); shadow.material.dispose(); shadow.geometry.dispose();
    envTex.dispose(); renderer.dispose(); renderer.forceContextLoss?.();
  }

  return {
    renderer, setSize, setVariant, morphTo, stepMorph, dispose,
    render(yaw) { turntable.rotation.y = yaw; renderer.render(scene, camera); },
    get current() { return current; },
    get morphing() { return Boolean(pop); },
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
      const v = await loadVariant(sex, type, { transient: true });
      thumbStage ||= createStage(null);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      thumbStage.setSize(width, width * 2, dpr);
      thumbStage.setVariant(sex, type, v);
      thumbStage.render((yawDeg * Math.PI) / 180);
      const url = thumbStage.renderer.domElement.toDataURL('image/png');
      v.release();
      return url;
    });
    thumbChain = job.catch(() => {});                       // błąd jednej miniatury nie zatrzymuje kolejki
    thumbCache.set(key, job.catch((e) => { thumbCache.delete(key); throw e; }));
  }
  return thumbCache.get(key);
}

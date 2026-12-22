// Math Town: game bootstrap, loop, HUD, minimap and station triggers.
import * as THREE from 'three';
import { DOCKS } from './world.js';
import { Wake, BOATS } from './boat.js';
import { buildWorld, WATER_TIME, WATER_DETAIL, onSand, sandY, buildPickups, STATIONS, ROAD_HALF, WORLD_HALF, heightAt, RIVER, BRIDGE, isRoad, SNOW_LEVEL, surfaceLift, terrainY, snowMaterial } from './world.js';
import { GX, GZ, GRID_WEST, HROADS, HROAD_HALF, BULB_R, CAMPUS, SOUTH, CITY, SROADS } from './terrain.js';
import { Car } from './car.js';
import { buildHouse, buildParkedCars, stallSpots } from './house.js';
import { CARS, PAYOUT, REPAIR, LOANER, ARMOR_DAMAGE } from './data.js';
import { Traffic } from './traffic.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EngineSound } from './audio.js';
const engineSound = new EngineSound();
import { RAMPS, GX as GXL, PIER, ISLES, onIsle } from './terrain.js';
import { STUNTS } from './data.js';
import { DayNight, TIMES, TIME_LABEL } from './daynight.js';
import { Race } from './race.js';
import { Fireworks } from './fireworks.js';
import { SkyLife } from './skylife.js';
import { CarWash } from './carwash.js';
import { Stunts } from './stunts.js';
import { Snow } from './holiday.js';
import { Animals } from './animals.js';
import { NearGrass } from './neargrass.js';
import { Fishing, FISH_SPOTS } from './fishing.js';
import { QuickFix, QUICK_FIX, quickFixCost } from './quickfix.js';
import { Finds, FINDS, FIND_REWARD, FIND_BONUS } from './finds.js';
import { loadCarModels, loadHouseModels, loadSchoolModel, loadPlants, CREDITS, modelPending, ensureCarModel } from './models.js';
import { openSpellingSchool, loadSpellingWords } from './spelling.js';
import { loadFacadeKit } from './buildings.js';
import { loadStreetProps } from './streetprops.js';
import { Tracks } from './tracks.js';
import { Mood } from './mood.js';
import { store, getFamilyCode, setFamilyCode, newSave, createFamilyCode, checkParentPassword } from './save.js';
import * as UI from './ui.js';
import { MoonMission } from './moon.js';
import { DirtPark } from './dirtpark.js';
import { MPARK, inMpark } from './terrain.js';
import { TRACK, MP_START, trackPoint, trackAt, MP_FEATURES } from './mpark.js';
import { Yen } from './yen.js';
import { BirdBam } from './birdbam.js';
import { prizeQuiz } from './prizequiz.js';
import { trackActivity } from './activity.js';
import { MOON } from './terrain.js';
import { EQ_LEVELS, levelLabel } from './math/generator.js';

const $ = (s) => document.querySelector(s);
const broken = {}; // parts of the game that hit an error (see safe() below)
export const VERSION = 'Dec 16 · build 158'; // shown in the menu so you can tell which version loaded

// ---------- Renderer & scene ----------
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe3ff');
scene.fog = new THREE.Fog('#d9e6ef', 220, 950); // clear tropical air: only a light haze far off
// Sky dome: deep blue overhead fading to a pale horizon, plus a sun
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#5a9be0') }, bottom: { value: new THREE.Color('#e2ecf2') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = normalize(vP).y; gl_FragColor = vec4(mix(bottom, top, pow(max(h,0.0), 0.6)), 1.0); }',
  }));
  scene.add(sky);
  const sunDisk = new THREE.Mesh(new THREE.SphereGeometry(28, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false }));
  sunDisk.position.set(500, 600, 380); scene.add(sunDisk);
  window.__skyDome = [sky, sunDisk];
}
// Real sky: a Poly Haven HDRI (360° photo) as the background, the lighting and the reflections.
const sunDir = new THREE.Vector3(70, 75, 45).normalize();
let skyPhotoLoaded = false, worldReady = false;
new RGBELoader().load('textures/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr', (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.75;
  scene.background = hdr;
  scene.backgroundIntensity = 0.9;
  for (const m of window.__skyDome) m.visible = false;
  skyPhotoLoaded = true; // the photo has real clouds, so the cartoon clouds get hidden once the town exists
  if (worldReady) hideCartoonClouds();
  // find the sun: the brightest spot in the upper half of the photo
  const { data, width, height } = hdr.image;
  const half = data instanceof Uint16Array;
  const val = (i) => (half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i]);
  let best = 0, bx = 0, by = 0;
  for (let y = 0; y < height / 2; y += 2) for (let x = 0; x < width; x += 2) {
    const i = (y * width + x) * 4; const l = val(i) + val(i + 1) + val(i + 2);
    if (l > best) { best = l; bx = x; by = y; }
  }
  const el = (0.5 - by / height) * Math.PI, az = (bx / width) * Math.PI * 2 - Math.PI;
  // three.js equirect: u = atan(dir.z, dir.x) / 2π + 0.5
  sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  if (sunDir.y < 0.35) { sunDir.y = 0.35; sunDir.normalize(); } // keep shadows short enough to read
  // haze color from the horizon
  scene.fog.color.setRGB(0.74, 0.84, 0.93);
  if (window.__onSky) setTimeout(window.__onSky, 0);
}, undefined, () => {});
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 1400);

{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
}
const hemi = new THREE.HemisphereLight('#cfe4ff', '#5d6b45', 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffdcae', 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 260 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.035; // no stripy 'shadow acne' on slopes and roofs
scene.add(sun, sun.target);
const mood = new Mood({ scene, renderer, sun, hemi, sunDir }); // golden hour in the pine forest

// ---------- Graphics quality: Low / Medium / High ----------
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let quality = localStorage.getItem('mathtown.quality') || (isTouch ? 'low' : 'medium'); // tablets start on Low: Medium can run them out of graphics memory
let composer = null;
let resScale = 1; // dynamic resolution (see adaptResolution)
const QUALITY = {
  low:    { ratio: 1, shadows: false, ao: false, bloom: false, trees: 70, detail: 70, shadowMap: 1024, grass: 0 },
  medium: { ratio: 1.5, shadows: true, ao: false, bloom: true, trees: 120, detail: 110, shadowMap: 2048, grass: 28 },
  high:   { ratio: 2, shadows: true, ao: true, bloom: true, trees: 170, detail: 160, shadowMap: 4096, grass: 36 },
};
// Finishing touch on Medium and High: a little more colour and contrast, and a soft darkening at the edges
// of the screen that draws the eye to the car. One cheap full-screen pass.
const GRADE = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: 1.06 }, contrast: { value: 1.05 }, vignette: { value: 0.22 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float saturation, contrast, vignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - vignette * smoothstep(0.38, 0.85, d);
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
};
function applyQuality() {
  const Q = QUALITY[quality];
  WATER_DETAIL.value = quality === 'low' ? 0 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.ratio) * resScale);
  if (typeof sun !== 'undefined') {
    sun.castShadow = Q.shadows;
    if (sun.shadow.mapSize.x !== Q.shadowMap) { sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  if (typeof world !== 'undefined' && world) { world.foliage.nearDist = Q.trees; world.foliage.dirty = true; if (world.updateDowntown.dt) world.updateDowntown.dt.range = Q.detail; world.updateDowntown.parked.range = Math.max(80, Q.detail); world.updateDowntown.street.range = Math.max(55, Q.detail * 0.7); }
  composer = null;
  if (Q.ao || Q.bloom) {
    const w = window.innerWidth, h = window.innerHeight;
    // Draw into a 4x multisampled target: without it, the effects chain switches off the edge smoothing
    // and every edge looks jagged.
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.HalfFloatType });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    if (Q.ao) {
      const ao = new GTAOPass(scene, camera, w, h); ao.blendIntensity = 0.85;
      // The shading pass draws every mesh as solid, so see-through leaf cards came out as grey rectangles of
      // shading around palm fronds and trees. Leave cut-out (alpha-tested) meshes out of it.
      const hideCutouts = ao.overrideVisibility.bind(ao);
      ao.overrideVisibility = () => { hideCutouts(); scene.traverse((o) => { if (o.visible && ((o.isSprite) || (o.isMesh && o.material && !Array.isArray(o.material) && (o.material.alphaTest > 0 || /^impostor:/.test(o.name))))) o.visible = false; }); }; // (glow sprites too: they'd shade the ground as dark squares)
      composer.addPass(ao);
    }
    if (Q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.45, 0.92));
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GRADE)); // a gentle colour grade and vignette, last of all
  }
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// If the browser drops the 3D picture (this happens on tablets when graphics memory runs low), the game
// would keep running underneath a frozen screen. Instead: save, switch to Low graphics, and reload.
let contextLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); contextLost = true;
  console.error('[MathTown] the 3D picture was lost (graphics memory); reloading on Low graphics');
  localStorage.setItem('mathtown.quality', 'low');
  const card = document.createElement('div'); card.className = 'start-card';
  card.innerHTML = '<h1>Math <span>Town</span></h1><p class="tag">Oops, the picture got stuck. Fixing it…</p>';
  const st = $('#start'); st.innerHTML = ''; st.appendChild(card); st.classList.add('open');
  Promise.resolve(window.__mtSaveNow && window.__mtSaveNow()).catch(() => {}).finally(() => setTimeout(() => location.reload(), 600));
});

$('#start').innerHTML = '<div class="start-card"><h1>Math <span>Town</span></h1><p class="tag">Building the town…</p></div>';
$('#start').classList.add('open');
await Promise.all([loadCarModels(), loadHouseModels(), loadSchoolModel('models/buildings/school.glb', 100, 1.8), loadFacadeKit(), loadStreetProps()]);
loadSpellingWords(); // fetch this week's words in the background
const world = buildWorld(scene, renderer);
const race = new Race(scene);
const fireworks = new Fireworks(scene);
const skyLife = new SkyLife(scene);
const tracks = new Tracks(scene, (x, z) => SNOW_LEVEL.value < 0.5 && onSand(x, z), sandY);
// snow tracks: grey-blue ruts pressed into settled snow anywhere off the roads
const snowTracks = new Tracks(scene, (x, z) => SNOW_LEVEL.value > 0.5 && x < MOON.x0 && !isRoad(x, z) && terrainY(x, z) > RIVER.water + 0.1, (x, z) => heightAt(x, z) + surfaceLift(x, z), { color: '#46566f', opacity: 0.85, width: 0.6, name: 'snowTracks' });
const carWash = new CarWash(scene, world.colliders);
const quickFix = safe('build quick fix', () => new QuickFix(scene, world.colliders)) || { update() { return null; }, celebrate() {} };
const stunts = new Stunts(scene, world.colliders);
const snow = new Snow(scene);
const finds = new Finds(scene, world.colliders, world.smalls);
// extras: if one of these ever fails to build, the game still starts without it
const nearGrass = safe('build close-up grass', () => new NearGrass(scene, world.grassSpots || [], { isRoad: (x, z) => isRoad(x, z) || (x > MPARK.fx0 && !!trackAt(x, z)) })) || { update() {} };
const animals = safe('build animals', () => new Animals(scene)) || { update() {} };
const fishing = safe('build fishing', () => new Fishing(scene)) || { update() {} };
let nearFish = null;
const wake = new Wake(scene);
let nearDock = null;
let weather = localStorage.getItem('mathtown.weather') || 'sunny';
snow.on = weather === 'snow';
if (snow.on) SNOW_LEVEL.value = 1; // it already snowed while you were away
window.__mtSnow = { snow, level: SNOW_LEVEL, get tracks() { return snowTracks; } }; // for tests
const celebrate = () => { for (let k = 0; k < 3; k++) setTimeout(() => fireworks.burst(car.x + (Math.random() - 0.5) * 16, (car.y || 0) + 14 + Math.random() * 6, car.z + (Math.random() - 0.5) * 16, 80, 10), k * 350); };
const dayNight = new DayNight({ scene, renderer, sun, hemi, sunDir, mood, knock: world.knock });
dayNight.water = world.water;
let timeOfDay = localStorage.getItem('mathtown.time') || 'day';
{ const applyTime = () => { mood.captureDay(); dayNight.set(timeOfDay); }; if (skyPhotoLoaded) applyTime(); else window.__onSky = applyTime; } // once the day sky photo has loaded
world.geysers.onBurst = () => { sfx('splash'); UI.toast('💦 Whoosh! You popped a fire hydrant!'); };
loadPlants(scene, world.plantSpots); // loads in the background
const traffic = new Traffic(scene);
applyQuality();
// Sharper textures on roads, grass and walls seen at a low angle: use the best filtering the graphics card has.
safe('texture filtering', () => {
  const maxA = renderer.capabilities.getMaxAnisotropy(), seen = new Set();
  scene.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
      const t = m[k]; if (!t || !t.isTexture || seen.has(t)) continue;
      seen.add(t); if (t.anisotropy < maxA) { t.anisotropy = maxA; const im = t.image; if (im && (im.width || im.data) && im.complete !== false) t.needsUpdate = true; } // (still-loading textures pick it up when they arrive)
    }
  });
});
function hideCartoonClouds() { for (const c of world.clouds) c.visible = false; }
worldReady = true;
if (skyPhotoLoaded) hideCartoonClouds();
const baseColliders = world.colliders;
const pickups = buildPickups(scene, 30);
const car = new Car(scene);
let colliders = baseColliders.slice();
const home = STATIONS.find((s) => s.id === 'home');

// ---------- Game state ----------
const game = {
  family: null, profile: null, save: null, playing: false,
  addCoins(n, silent) {
    this.save.coins += n;
    if (n > 0) this.save.totalEarned = (this.save.totalEarned || 0) + n;
    hudCoins(n, silent); updateHud();
    this.persist();
  },
  spend(n) { this.save.coins -= n; updateHud(); this.persist(); },
  persist: debounce(() => doSave(), 1500),
  inShop(k) { const c = this.save.cars[k]; return !!(c && c.repairUntil && c.repairUntil > Date.now()); },
  refreshCar(keepPos) {
    const k = this.save.activeCar; const c = this.save.cars[k];
    const pos = { x: car.x, z: car.z, h: car.heading };
    this.loaner = this.inShop(k);
    if (this.loaner) { car.setModel('compact', LOANER.paint, {}, { builtin: true }); car.damage = 0; }
    else { car.setModel(k, c.paint, c); car.damage = c.damage || 0; }
    if (keepPos) car.place(pos.x, pos.z, pos.h);
    updateHud();
    // a big model downloads the first time it's needed; swap it in when it arrives
    if (!this.loaner && modelPending(k)) ensureCarModel(k).then((ok) => { if (ok && this.save.activeCar === k && !this.loaner) this.refreshCar(true); });
  },
  refreshHouse() {
    rebuildHome(); updateHud();
    const waits = Object.keys(this.save.cars || {}).filter((k) => modelPending(k)).map((k) => ensureCarModel(k));
    if (waits.length) Promise.all(waits).then((r) => { if (r.some(Boolean)) { rebuildHome(); } });
  },
  switchCar(k) {
    if (this.inShop(k) || k === this.save.activeCar) return;
    this.save.activeCar = k; this.refreshCar(true); this.refreshHouse(); this.persist();
    UI.toast(`🚗 Now driving the ${CARS[k].name}`);
  },
  sfx(name) { sfx(name); },
  isMuted() { return muted; },
  setMuted(m) { toggleMute(!!m); },
};

function debounce(fn, ms) { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; }
let saving = false;
async function doSave() {
  if (!game.profile || !game.save || saving || game.stale) return;
  saving = true;
  game.profile.data = game.save;
  const where = await store.save(game.family, game.profile);
  saving = false;
  if (where === 'stale') { staleCopy(); return; }
  const s = $('#saveState');
  if (s) { s.textContent = where === 'cloud' ? '☁️ Saved' : '💾 Saved here'; s.classList.add('flash'); setTimeout(() => s.classList.remove('flash'), 800); }
}
// This tab's copy is older than the cloud's (the game was played somewhere else since this tab loaded).
// Stop saving from this tab and reload, so the newer save is never overwritten.
let staleShown = false;
function staleCopy() {
  if (staleShown) return; staleShown = true;
  game.stale = true;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(10,20,40,.85);color:#fff;font:600 22px system-ui;text-align:center;padding:24px';
  d.innerHTML = '<div>☁️ This game was played on another computer or tab.<br>Loading the newest save…</div>';
  document.body.appendChild(d);
  setTimeout(() => location.reload(), 2500);
}
window.__mtSaveNow = () => doSave();
window.addEventListener('beforeunload', () => { if (game.profile && !game.stale) { game.profile.data = game.save; store.save(game.family, game.profile); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) doSave(); });

// ---------- Home: house + parked cars ----------
let houseGroup = null, parkedGroup = null;
function rebuildHome() {
  const save = game.save; if (!save) return;
  if (houseGroup) scene.remove(houseGroup);
  if (parkedGroup) scene.remove(parkedGroup);
  const [cx, cz] = home.block;
  const h = buildHouse(save.house.tier, save.house.color, save.house.addons);
  const homeY = heightAt(cx, cz);
  h.group.position.set(cx, homeY, cz - 8);
  houseGroup = h.group; scene.add(houseGroup);
  homeDoor = h.door ? { door: h.door, x: cx + h.doorAt.x, z: cz - 8 + h.doorAt.z, open: 0 } : null;
  const stalls = UI.stallCount(save);
  parkedGroup = buildParkedCars(save, cx, cz, stalls, !!h.mansion);
  parkedGroup.position.y = homeY;
  scene.add(parkedGroup);
  colliders = baseColliders.slice();
  for (const b of h.boxes) if (b.w > 0) colliders.push({ minX: cx + b.x - b.w / 2, maxX: cx + b.x + b.w / 2, minZ: cz - 8 + b.z - b.d / 2, maxZ: cz - 8 + b.z + b.d / 2 });
  const others = Object.keys(save.cars).filter((k) => k !== save.activeCar).length;
  stallSpots(cx, cz, stalls, !!h.mansion).slice(0, others).forEach((s) => colliders.push({ minX: s.x - 1.3, maxX: s.x + 1.3, minZ: s.z - 2.6, maxZ: s.z + 2.6 }));
}
let homeDoor = null;
function updateHomeDoor(dt) {
  const fl = houseGroup && houseGroup.userData.flames;
  if (fl) { const t = performance.now() / 1000; fl.children.forEach((f, i) => { if (f.geometry.type === 'ConeGeometry') { f.scale.set(1 + 0.12 * Math.sin(t * 13 + i), 1 + 0.25 * Math.sin(t * 9 + i * 2), 1 + 0.12 * Math.cos(t * 11 + i)); } }); }
  if (!homeDoor) return;
  const near = Math.hypot(car.x - homeDoor.x, car.z - homeDoor.z) < 16;
  homeDoor.open += ((near ? 1 : 0) - homeDoor.open) * Math.min(1, dt * 2.5);
  homeDoor.door.rotation.x = homeDoor.open * 1.45; // tilts up and in
}

// ---------- Input ----------
const keys = {};
const input = { up: false, down: false, left: false, right: false, brake: false, boost: false };
let camMode = 0;
const moon = safe('build moon mission', () => new MoonMission({ scene, game, car, sun, hemi, dayNight, colliders: world.colliders, sfx, getTime: () => timeOfDay, renderer, camera }));
const mars = safe('build mars mission', () => new MoonMission({ scene, game, car, sun, hemi, dayNight, colliders: world.colliders, sfx, getTime: () => timeOfDay, renderer, camera, kind: 'mars' }));
const dirtPark = safe('build monster truck park', () => new DirtPark({ scene, game, car, colliders: world.colliders, sfx, smalls: world.smalls }));
const inSpace = () => !!((moon && moon.inSpace) || (mars && mars.inSpace));
colliders = baseColliders.slice(); // (now with the launch pad and the Moon's edges)
window.__mtMoon = moon; window.__mtMars = mars; // for tests
const yen = safe('build yen', () => new Yen(scene, game, heightAt));
const birdBam = safe('build bird bam', () => new BirdBam(scene, game, world.colliders, world.smalls));
window.__mtBirdBam = birdBam; window.__mtYen = yen; window.__mtPark = dirtPark; // for tests
window.addEventListener('keydown', (e) => {
  if (UI.modalOpen()) {
    if (e.key === 'Escape') UI.closeModal();
    return;
  }
  if (!game.playing) return;
  if (!muted) engineSound.start();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); enterStation(); }
  if (e.code === 'KeyJ' && !e.repeat) { const j = car.jump(); if (j) { sfx(j === 'flip' ? 'buy' : 'hop'); if (j !== 'flip') award('hop'); } }
  if (e.code === 'KeyB' && !e.repeat) honk();
  if (e.code === 'KeyR' && !e.repeat) race.key();
  if (e.code === 'KeyC') camMode = (camMode + 1) % 2;
  if (e.code === 'KeyM') toggleMute();
  if (e.key === 'Escape') openMenu();
  if (e.code === 'KeyH') UI.openHelp();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
// Touch controls: shown on tablets and phones; each button holds down a key
if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
  document.body.classList.add('touch');
  for (const b of document.querySelectorAll('#touch [data-k]')) {
    const k = b.dataset.k;
    const down = (e) => { e.preventDefault(); if (!game.playing || UI.modalOpen()) return; b.classList.add('on'); keys[k] = true; if (!muted) engineSound.start(); if (k === 'KeyJ') { const j = car.jump(); if (j) { sfx(j === 'flip' ? 'buy' : 'hop'); if (j !== 'flip') award('hop'); } } };
    const up = (e) => { e.preventDefault(); b.classList.remove('on'); keys[k] = false; };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
}
// Never leave a button "held down" by mistake (that made the car drive itself): when the tab is hidden,
// the window loses focus, or the last finger leaves the screen, let go of everything.
function releaseAll() { for (const k in keys) keys[k] = false; for (const b of document.querySelectorAll('#touch .on')) b.classList.remove('on'); }
window.addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
for (const ev of ['touchend', 'touchcancel']) document.addEventListener(ev, (e) => { if (!e.touches || e.touches.length === 0) releaseAll(); }, { passive: true });
function readInput() {
  const m = UI.modalOpen() || !game.playing;
  input.up = !m && (keys.KeyW || keys.ArrowUp);
  input.down = !m && (keys.KeyS || keys.ArrowDown);
  input.left = !m && (keys.KeyA || keys.ArrowLeft);
  input.right = !m && (keys.KeyD || keys.ArrowRight);
  input.brake = !m && keys.Space;
  input.boost = !m && (keys.ShiftLeft || keys.ShiftRight);
}

// ---------- Sound (tiny synth, no files) ----------
let audio = null, muted = localStorage.getItem('mathtown.muted') === '1';
function award(id) {
  const st = STUNTS.find((x) => x.id === id); if (!st || !game.save) return;
  game.save.stunts = game.save.stunts || {};
  if (game.save.stunts[id]) return;
  game.save.stunts[id] = Date.now();
  game.addCoins(st.reward); sfx('win'); celebrate();
  const done = Object.keys(game.save.stunts).length;
  const at = Math.max(performance.now() + 1200, award.next || 0); award.next = at + 2200; // one at a time
  setTimeout(() => UI.toast(`🏆 Stunt challenge: ${st.icon} ${st.name}! +${st.reward} coins (${done}/${STUNTS.length})`), at - performance.now());
  game.persist();
}
function honk() {
  if (muted || !window.AudioContext) return;
  const ac = honk.ac || (honk.ac = new AudioContext()), t = ac.currentTime, g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.setValueAtTime(0.18, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); g.connect(ac.destination);
  for (const f of [349, 440]) { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.46); }
}
function sfx(name) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (name === 'splash') return splash();
    const notes = { coin: [988, 1319], win: [523, 659, 784], lose: [330, 262], buy: [659, 784, 988, 1319], crash: [110, 80], land: [150, 95], hop: [330, 520] }[name] || [440];
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = name === 'lose' ? 'triangle' : name === 'crash' || name === 'land' ? 'sawtooth' : 'square';
      o.frequency.value = f;
      const t = audio.currentTime + i * 0.08;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.16);
    });
  } catch (e) { /* audio not available */ }
}

// A whoosh of water: filtered noise that fades out.
function splash() {
  const len = 1.6, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = audio.createBufferSource(); src.buffer = buf;
  const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7;
  const g = audio.createGain(); const t = audio.currentTime;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(audio.destination); src.start(t);
}

function toggleMute(force) {
  muted = force !== undefined ? force : !muted;
  localStorage.setItem('mathtown.muted', muted ? '1' : '0');
  engineSound.setMuted(muted);
  if (!muted) engineSound.start();
  $('#muteBtn').textContent = muted ? '🔇' : '🔊';
  UI.toast(muted ? '🔇 Sound off' : '🔊 Sound on');
}
$('#muteBtn').textContent = muted ? '🔇' : '🔊';
$('#muteBtn').addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
engineSound.muted = muted;

// ---------- HUD ----------
function hudCoins(delta, silent) {
  const el = $('#hudCoins'); if (!el) return;
  el.innerHTML = `<span class="coin-ico">●</span>${game.save.coins.toLocaleString()}`;
  if (delta > 0 && !silent) {
    const pop = document.createElement('div'); pop.className = 'coin-pop'; pop.textContent = `+${delta}`;
    $('#hud').appendChild(pop); setTimeout(() => pop.remove(), 1100);
  }
}
function updateHud() {
  if (!game.save) return;
  const s = game.save;
  $('#hudName').innerHTML = `<span class="av">${game.profile.avatar}</span>${escapeHtml(game.profile.name)}`;
  hudCoins(0, true);
  $('#hudLevel').innerHTML = `${levelLabel(s.math)} · 🔥 ${s.math.streak}`;
  const ac = s.cars[s.activeCar];
  if (game.loaner) {
    const left = Math.max(0, Math.ceil((ac.repairUntil - Date.now()) / 1000));
    $('#hudCar').textContent = `${LOANER.name} · ${CARS[s.activeCar].name} ready in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  } else $('#hudCar').textContent = CARS[s.activeCar].name;
  $('#nitroWrap').style.display = !game.loaner && (ac.nitro || 0) > 0 ? '' : 'none';
  const cond = game.loaner ? 100 : Math.round(100 - (ac.damage || 0));
  $('#condBar').style.width = cond + '%';
  $('#condBar').style.background = cond > 60 ? '#22c55e' : cond > 25 ? '#f59e0b' : '#ef4444';
  $('#condTxt').textContent = cond <= 0 ? 'BROKEN DOWN' : `Condition ${cond}%`;
}
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Minimap ----------
const mm = $('#minimap'); const mctx = mm.getContext('2d');
const MM = 180;
const mapView = (x0, x1, z0, z1) => ({ s: MM / Math.max(x1 - x0, z1 - z0), xc: (x0 + x1) / 2, zc: (z0 + z1) / 2 });
const VIEW_TOWN = mapView(-255, 400, -391, 275), VIEW_SEA = mapView(-260, 700, -455, 380), VIEW_PARK = mapView(255, 663, -411, -61); // the sea view shows the islands too; the park gets its own map of the circuit
let MV = VIEW_TOWN, MS = MV.s;
const toMM = (x, z) => [MM / 2 - (x - MV.xc) * MV.s, MM / 2 - (z - MV.zc) * MV.s]; // flipped so "forward" matches the chase view from home
// The roads never change, so draw them once.
const mmBase = document.createElement('canvas'); mmBase.width = mmBase.height = MM;
const mmSea = document.createElement('canvas'); mmSea.width = mmSea.height = MM;
const mmPark = document.createElement('canvas'); mmPark.width = mmPark.height = MM;
for (const [cv, view] of [[mmBase, VIEW_TOWN], [mmSea, VIEW_SEA], [mmPark, VIEW_PARK]]) {
  MV = view; MS = view.s;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(61,159,214,0.95)'; c.fillRect(0, 0, MM, MM); // the sea
  { const [a, b] = toMM(212, 212), [d, e] = toMM(-212 / 0.7, -212 - SOUTH.ext); c.fillStyle = 'rgba(230,206,150,0.97)'; c.fillRect(a, b, d - a, e - b); } // beach
  { const [a, b] = toMM(180, 180 + 200), [d, e] = toMM(-180 / 0.7, -180 - SOUTH.ext); c.fillStyle = 'rgba(124,195,106,0.97)'; c.fillRect(a, b, d - a, e - b); } // land
  { const [a, b] = toMM(PIER.x1, PIER.z + PIER.half), [d, e] = toMM(PIER.x0, PIER.z - PIER.half); c.fillStyle = '#8d6e4f'; c.fillRect(a, b, d - a, e - b);
    const p = PIER.plat, [f, g] = toMM(p.x1, p.z1), [h, k] = toMM(p.x0, p.z0); c.fillRect(f, g, h - f, k - g); }
  c.font = '12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  { const [x, y] = toMM(275, 152); c.fillText('🎡', x, y); }
  { const [x, y] = toMM(204, -379); c.fillText('🗼', x, y); }
  { const [x, y] = toMM(168, 60); c.fillText('🧽', x, y); }
  { const [x, y] = toMM(142, -369); c.fillText('🎢', x, y); }
  const [wx] = toMM(GRID_WEST - 10, 0);
  c.fillStyle = 'rgba(96,160,84,0.95)'; c.fillRect(wx, 0, MM - wx, MM); // the Heights are shaded darker
  { const [fx0, fz0] = toMM(215, 186); const [fx1] = toMM(-110, 186); c.fillStyle = 'rgba(46,94,52,0.95)'; c.fillRect(fx0, 0, fx1 - fx0, fz0); } // pine forest
  c.fillStyle = '#3d9fd6';
  { const [rx0, rz] = toMM(RIVER.west, RIVER.z); c.fillRect(0, rz - RIVER.bank * MS * 0.6, rx0, RIVER.bank * 1.2 * MS); }
  c.fillStyle = '#4a4f57';
  const span = WORLD_HALF + ROAD_HALF;
  for (const l of GX) { const [ax] = toMM(l, 0); c.fillRect(ax - ROAD_HALF * MS, toMM(0, span)[1], ROAD_HALF * 2 * MS, span * 2 * MS); }
  for (const l of GZ) { const [x0, az] = toMM(span, l); const [x1] = toMM(GRID_WEST, l); c.fillRect(x0, az - ROAD_HALF * MS, x1 - x0, ROAD_HALF * 2 * MS); }
  { // the school campus covers the roads that used to cross it
    const [ax, az] = toMM(CAMPUS.x0 + ROAD_HALF, CAMPUS.z0 + ROAD_HALF), [bx, bz] = toMM(CAMPUS.x1 - ROAD_HALF, CAMPUS.z1 - ROAD_HALF);
    c.fillStyle = '#7fbf6a'; c.fillRect(Math.min(ax, bx), Math.min(az, bz), Math.abs(bx - ax), Math.abs(bz - az)); c.fillStyle = '#4a4f57';
  }
  { // South City and its streets
    for (const r of SROADS) { const H = r.half || ROAD_HALF, [ax, az] = r.axis === 'z' ? toMM(r.at - H, r.a) : toMM(r.a, r.at - H), [bx, bz] = r.axis === 'z' ? toMM(r.at + H, r.b) : toMM(r.b, r.at + H); c.fillRect(Math.min(ax, bx), Math.min(az, bz), Math.abs(bx - ax), Math.abs(bz - az)); }
    const [ax, az] = toMM(CITY.x0, CITY.z0), [bx, bz] = toMM(CITY.x1, CITY.z1);
    c.fillStyle = '#6b6f78'; c.fillRect(Math.min(ax, bx), Math.min(az, bz), Math.abs(bx - ax), Math.abs(bz - az)); c.fillStyle = '#4a4f57';
    const [tx, ty] = toMM((CITY.x0 + CITY.x1) / 2, (CITY.z0 + CITY.z1) / 2); c.fillText('🏙️', tx, ty);
  }
  c.strokeStyle = '#4a4f57'; c.lineWidth = HROAD_HALF * 2 * MS; c.lineJoin = c.lineCap = 'round';
  for (const r of HROADS) {
    c.beginPath(); r.samples.forEach((p, i) => { const [x, y] = toMM(p.x, p.z); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    if (r.closed) c.closePath(); c.stroke();
    if (r.bulb) { const e = r.samples[r.samples.length - 1]; const [x, y] = toMM(e.x, e.z); c.beginPath(); c.arc(x, y, BULB_R * MS, 0, 7); c.fillStyle = '#4a4f57'; c.fill(); }
  }
  // jump ramps: orange arrows pointing the way you jump
  for (const r of RAMPS) {
    const [x, y] = toMM(r.x0 + r.s * r.L * 0.5, r.z0 + r.c * r.L * 0.5), k = r.mega ? 7 : 4.5;
    const [ax, ay] = toMM(r.x0 + r.s * r.L, r.z0 + r.c * r.L), ang = Math.atan2(ay - y, ax - x);
    c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = r.mega ? '#e53935' : '#ff9800'; c.strokeStyle = '#1d1d1d'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(k, 0); c.lineTo(-k * 0.8, k * 0.75); c.lineTo(-k * 0.8, -k * 0.75); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  // the islands and the boat docks
  for (const I of ISLES) {
    const [x, y] = toMM(I.x, I.z);
    c.fillStyle = 'rgba(230,206,150,0.97)'; c.beginPath(); c.arc(x, y, I.r * MS, 0, 7); c.fill();
    c.fillStyle = 'rgba(124,195,106,0.97)'; c.beginPath(); c.arc(x, y, (I.r - 14) * MS, 0, 7); c.fill();
  }
  { // the Monster Truck Park: its land, the causeway and the dirt circuit
    const R = MPARK.road, box = (x0, x1, z0, z1, col) => { const [a, b] = toMM(x1, z1), [d, e] = toMM(x0, z0); c.fillStyle = col; c.fillRect(a, b, d - a, e - b); };
    for (const r of MPARK.rects) box(r.x0 - 16, r.x1 + 16, r.z0 - 16, r.z1 + 16, 'rgb(230,206,150)');
    for (const r of MPARK.rects) box(r.x0 - 5, r.x1 + 5, r.z0 - 5, r.z1 + 5, 'rgb(124,195,106)');
    box(R.x0, R.x1, R.z - R.half, R.z + R.half, '#4a4f57');
    c.strokeStyle = '#a0703f'; c.lineWidth = Math.max(3, MPARK.W * 2 * MS); c.beginPath();
    TRACK.pts.forEach((p, i) => { if (i % 4) return; const [x, y] = toMM(p.x, p.z); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.stroke();
    if (view === VIEW_PARK) {
      for (const f of MP_FEATURES) if (f.kind === 'kick' || f.kind === 'table') { const p = trackPoint(f.s0 + f.L), [x, y] = toMM(p.x, p.z); c.fillStyle = '#ff9800'; c.beginPath(); c.arc(x, y, f.size === 'big' ? 3.4 : 2, 0, 7); c.fill(); }
      const p = trackPoint(MP_START), [x, y] = toMM(p.x, p.z); c.font = '13px system-ui'; c.fillText('🏁', x, y);
    } else { const [tx, ty] = toMM(350, -150); c.font = '13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🛻', tx, ty); }
  }
  c.font = '11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const d of DOCKS) { const [x, y] = toMM(d.land.x, d.land.z); c.fillText('⛵', x, y); }
  for (const [px, pz] of [[-60, -250], [585, 322]]) { const [x, y] = toMM(px, pz); c.fillText('🚀', x, y); } // Moon and Mars rockets
}
MV = VIEW_TOWN; MS = MV.s;
function drawMinimap() {
  mm.style.visibility = car.x > MOON.x0 ? 'hidden' : '';
  if (car.x > MOON.x0) return;
  const sea = car.boat || !!onIsle(car.x, car.z), inPark = !car.boat && inMpark(car.x, car.z, 4);
  MV = inPark ? VIEW_PARK : sea ? VIEW_SEA : VIEW_TOWN; MS = MV.s;
  mctx.clearRect(0, 0, MM, MM);
  mctx.drawImage(inPark ? mmPark : sea ? mmSea : mmBase, 0, 0);
  mctx.fillStyle = '#ffd23f';
  { const ng = race.nextGate(); const [gx, gy] = toMM(ng.x, ng.z); mctx.save(); mctx.fillStyle = race.state === 'racing' ? '#ffeb3b' : '#ffffff'; mctx.strokeStyle = '#111'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(gx, gy, race.state === 'racing' ? 6 : 4.5, 0, 7); mctx.fill(); mctx.stroke(); mctx.fillStyle = '#111'; mctx.font = 'bold 8px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('🏁', gx, gy - 9); mctx.restore(); }
  for (const p of pickups) if (p.mesh.visible && p.yAbs === undefined) { const [x, y] = toMM(p.x, p.z); mctx.fillRect(x - 1, y - 1, 2, 2); }
  mctx.font = '13px system-ui';
  mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  for (const s of STATIONS) {
    const [x, y] = toMM(s.pad.x, s.block[1]);
    mctx.fillStyle = s.type === 'garage' && !(game.save && game.save.garages.includes(s.id)) ? '#9e9e9e' : s.color; mctx.beginPath(); mctx.arc(x, y, 8, 0, Math.PI * 2); mctx.fill();
    mctx.fillText(s.icon, x, y + 1);
  }
  for (const q of QUICK_FIX) { const [x, y] = toMM(q.x, q.z); mctx.fillStyle = '#d32f2f'; mctx.beginPath(); mctx.arc(x, y, 6, 0, Math.PI * 2); mctx.fill(); mctx.fillText('🔧', x, y + 1); }
  for (const f of FISH_SPOTS) { const [x, y] = toMM(f.x, f.z); mctx.fillStyle = f.color; mctx.beginPath(); mctx.arc(x, y, 7, 0, Math.PI * 2); mctx.fill(); mctx.fillText('🎣', x, y + 1); }
  const [cx, cy] = toMM(car.x, car.z);
  mctx.save(); mctx.translate(cx, cy); mctx.rotate(-car.heading);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 6); mctx.lineTo(0, 3); mctx.lineTo(-5, 6); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
}

// ---------- Stations ----------
let nearStation = null;
$('#prompt').addEventListener('click', () => enterStation());
function useDock() {
  const d = nearDock; if (!d) return false;
  if (car.boat) { // drive off onto the island
    car.boat = false; car.boatV = 0; car.place(d.land.x, d.land.z, d.land.h);
    sfx('splash'); UI.toast(`🏝️ Welcome to ${d.name}!`);
  } else {
    car.place(d.water.x, d.water.z, d.water.h); car.boat = true; car.boatV = 0; car.vx = car.vz = 0;
    car.boatKind = (game.save.boats && game.save.boats.use) || 'ferry';
    sfx('buy'); UI.toast(car.boatKind === 'ferry' ? '⛵ All aboard! W to go, A/D to steer. Find another dock (blue ring) and press E to drive off.'
      : `🚤 You hopped into your ${BOATS[car.boatKind].name}! W to go, A/D to steer. Press E at any dock (blue ring) to get back in your car.`);
    award('sailor');
  }
  return true;
}
function enterStation() {
  if (UI.modalOpen()) return;
  if (moon && moon.useKey()) return;
  if (mars && mars.useKey()) return;
  if (dirtPark && dirtPark.useKey()) return;
  if (useDock()) return;
  if (nearFish) { if (race.state === 'racing') race.stop(); car.vx = car.vz = 0; UI.openFishing(game, nearFish); return; }
  if (!nearStation) return;
  if (nearStation.isle) award('islander');
  if (race.state === 'racing') race.stop(); // going into a building ends the race
  car.vx = car.vz = 0;
  const st = nearStation;
  if (st.type === 'math') UI.openMathStation(game, st);
  else if (st.type === 'dealer') UI.openDealer(game);
  else if (st.type === 'home') UI.openHome(game);
  else if (st.type === 'garage') UI.openGarage(game, st);
  else if (st.type === 'spell') openSpellingSchool(game, st);
}

function openMenu() {
  const card = UI.openModal(`
    <div class="ms-head" style="--sc:#37474f"><div><span class="ms-icon">⏸</span> <b>Paused</b></div><div class="ms-meta" id="saveState">${store.online ? '☁️ Cloud save on' : '💾 Saving on this computer'}</div></div>
    <div class="menu">
      <button class="btn big" data-m="resume">Keep driving</button>
      <button class="btn ghost" data-m="help">How to play</button>
      <button class="btn ghost" data-m="quality">🖥️ Graphics: ${quality[0].toUpperCase() + quality.slice(1)} (click to change)</button>
      <button class="btn ghost" data-m="time">Time of day: ${TIME_LABEL[timeOfDay]} (click to change)</button>
      <button class="btn ghost" data-m="refuel">🚀 Parents: refuel the rockets now</button>
      <button class="btn ghost" data-m="grade">🎓 Math level: ${game.save.math.grade === 1 ? '1st grade' : '3rd grade'} (click to change)</button>
      <button class="btn ghost" data-m="weather">Weather: ${weather === 'snow' ? '❄️ Snow' : '☀️ Clear'} (click to change)</button>
      <button class="btn ghost" data-m="mute">${muted ? '🔊 Turn sound on' : '🔇 Mute all sound'}</button>
      <button class="btn ghost" data-m="stunts">🏆 Challenges: stunts ${Object.keys(game.save.stunts || {}).length}/${STUNTS.length} · golden π ${Object.keys(game.save.finds || {}).length}/${FINDS.length}</button>
      <button class="btn ghost" data-m="stats">Grown-up stats</button>
      <button class="btn ghost" data-m="home">Drive me home</button>
      <button class="btn ghost" data-m="tow">🛻 Call a tow truck to the repair shop (${REPAIR.tow} coins)</button>
      ${CREDITS.length ? '<button class="btn ghost" data-m="credits">Car model credits</button>' : ''}
      <button class="btn ghost" data-m="switch">Switch player</button>
      <p class="note" style="text-align:center;margin:4px 0 0">Version: ${VERSION}</p>
    </div>`);
  card.querySelectorAll('[data-m]').forEach((b) => b.onclick = async () => {
    const m = b.dataset.m;
    if (m === 'resume') UI.closeModal();
    if (m === 'help') UI.openHelp();
    if (m === 'mute') { toggleMute(); UI.closeModal(); }
    if (m === 'quality') {
      quality = quality === 'low' ? 'medium' : quality === 'medium' ? 'high' : 'low';
      localStorage.setItem('mathtown.quality', quality); applyQuality();
      b.textContent = `🖥️ Graphics: ${quality[0].toUpperCase() + quality.slice(1)} (click to change)`;
      UI.toast(quality === 'high' ? '🖥️ High: best look, needs a strong computer' : quality === 'low' ? '🖥️ Low: fastest' : '🖥️ Medium: balanced');
    }
    if (m === 'stats') UI.openStats(game);
    if (m === 'grade') {
      const M = game.save.math; M.grade = M.grade === 1 ? 3 : 1; if (M.grade === 1 && !M.g1Level) M.g1Level = 1;
      game.persist(); updateHud();
      b.textContent = `🎓 Math level: ${M.grade === 1 ? '1st grade' : '3rd grade'} (click to change)`;
      UI.toast(M.grade === 1 ? '🎓 1st grade math: counting, adding, taking away and more!' : '🎓 3rd grade math: equations, multiplication, fractions and more!');
    }
    if (m === 'weather') {
      weather = weather === 'snow' ? 'sunny' : 'snow'; localStorage.setItem('mathtown.weather', weather); snow.on = weather === 'snow';
      b.textContent = `Weather: ${weather === 'snow' ? '❄️ Snow' : '☀️ Clear'} (click to change)`;
    }
    if (m === 'time') {
      timeOfDay = TIMES[(TIMES.indexOf(timeOfDay) + 1) % TIMES.length];
      localStorage.setItem('mathtown.time', timeOfDay); dayNight.set(timeOfDay);
      b.textContent = `Time of day: ${TIME_LABEL[timeOfDay]} (click to change)`;
    }
    if (m === 'stunts') {
      const got = game.save.stunts || {};
      UI.openModal(`<div class="ms-head" style="--sc:#ff9800"><div><span class="ms-icon">🏆</span> <b>Stunt challenges</b></div><div class="ms-meta">${Object.keys(got).length} of ${STUNTS.length} done</div></div>
        <div class="stunts">${STUNTS.map((x) => `<div class="stunt ${got[x.id] ? 'done' : ''}"><span class="si">${got[x.id] ? '✅' : x.icon}</span><div><b>${x.name}</b><br><small>${x.desc}</small></div><span class="sr">+${x.reward} 🪙</span></div>`).join('')}</div>
        <div class="ms-head" style="--sc:#ffb300;margin-top:10px"><div><span class="ms-icon">🥧</span> <b>Golden π hunt</b></div><div class="ms-meta">${Object.keys(game.save.finds || {}).length} of ${FINDS.length} found</div></div>
        <p class="note">${FINDS.length} golden π symbols are hidden around town and the islands. Look for their light beams! Each one is worth ${FIND_REWARD} coins, and finding all of them pays ${FIND_BONUS} more.</p>
        <div class="stunts">${FINDS.map((f) => `<div class="stunt ${(game.save.finds || {})[f.id] ? 'done' : ''}"><span class="si">${(game.save.finds || {})[f.id] ? '✅' : '❓'}</span><div><small>${(game.save.finds || {})[f.id] ? f.hint : 'Hint: ' + f.hint}</small></div></div>`).join('')}</div>
        <p class="note" style="text-align:center">Jump with <kbd>J</kbd>. Ramps are the orange arrows on the map.</p>`);
    }
    if (m === 'refuel') { // parents only: skips the rocket's refuel wait (the database checks the password)
      const pw = prompt('Parent password:'); if (!pw) return;
      if (!(await checkParentPassword(pw))) { UI.toast('🔒 That password is not right.'); return; }
      for (const k of ['moon', 'mars']) { game.save[k] = game.save[k] || { readyAt: 0, trips: 0, best: 0, scrubs: 0 }; game.save[k].readyAt = 0; }
      game.persist();
      UI.closeModal(); UI.toast('🚀 The Moon and Mars rockets are refueled and ready to launch!', 'gold');
      return;
    }
    if (m === 'home') { UI.closeModal(); if (race.state === 'racing') race.stop(); car.place(home.pad.x, home.pad.z, 0); } // facing the street
    if (m === 'tow') {
      if (game.save.coins < REPAIR.tow) { UI.toast('Not enough coins for a tow. Earn some at a math station!'); return; }
      game.spend(REPAIR.tow); UI.closeModal();
      const d = STATIONS.find((x) => x.id === 'dealer'); car.place(d.pad.x, d.pad.z, Math.PI);
      UI.toast('🛻 Towed to the Car Dealership. Press E and open the Repair Shop.');
    }
    if (m === 'credits') UI.openCredits(CREDITS);
    if (m === 'switch') { UI.closeModal(); await doSave(); game.playing = false; game.profile = null; boot(); }
  });
}

// ---------- Damage, smoke and repairs ----------
let lastCrashToast = 0, lastRepairCheck = 0;
function onCrash(hit) {
  const c = game.save.cars[game.save.activeCar];
  hit *= ARMOR_DAMAGE[Math.min(ARMOR_DAMAGE.length - 1, c.armor || 0)]; // armor upgrade soaks up part of the crash
  const before = c.damage || 0;
  c.damage = Math.min(100, before + hit);
  car.damage = c.damage;
  sfx('crash');
  const now = performance.now();
  if (c.damage >= 100 && before < 100) {
    UI.toast('💥 Your car broke down! Limp to the 🚗 Dealership repair shop, or call a tow from the Menu.', 'bad');
  } else if (hit > 2 && now - lastCrashToast > 2500) {
    lastCrashToast = now;
    UI.toast(`💥 Crash! Condition ${Math.round(100 - c.damage)}%`);
  }
  updateHud(); game.persist();
}
function checkRepairs() {
  const now = Date.now();
  for (const [k, c] of Object.entries(game.save.cars)) {
    if (c.repairUntil && c.repairUntil <= now) {
      c.repairUntil = null; c.damage = 0;
      UI.toast(`🔧 Your ${CARS[k].name} is fixed and good as new!`, 'gold');
      if (k === game.save.activeCar) game.refreshCar(true);
      game.persist();
    }
  }
  if (game.loaner) updateHud();
}
const smokeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const smoke = Array.from({ length: 28 }, () => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, color: '#888888' }));
  sp.visible = false; scene.add(sp); return { sp, life: 0 };
});
let smokeAcc = 0;
function updateSmoke(dt, now) {
  const dmg = car.damage || 0;
  smokeAcc += dt;
  if (dmg > 35 && smokeAcc > (dmg >= 100 ? 0.05 : 0.14)) {
    smokeAcc = 0;
    const p = smoke.find((q) => q.life <= 0);
    if (p) {
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      p.life = 1.6; p.sp.visible = true;
      p.sp.position.set(car.x + fx * 1.6 + (Math.random() - 0.5) * 0.6, (car.key === 'monster' ? 3.2 : 1.4), car.z + fz * 1.6);
      p.sp.material.color.set(dmg > 75 ? '#333333' : '#9a9a9a');
      p.sp.scale.setScalar(1);
    }
  }
  for (const p of smoke) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.sp.position.y += dt * 2.2;
    p.sp.scale.setScalar(1 + (1.6 - p.life) * 2);
    p.sp.material.opacity = Math.max(0, p.life / 1.6) * 0.8;
    if (p.life <= 0) p.sp.visible = false;
  }
}

// ---------- Camera ----------
const camPos = new THREE.Vector3(0, 20, -30);
const camLook = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0), shadowFwd = new THREE.Vector3(), shadowRight = new THREE.Vector3(), shadowUp = new THREE.Vector3(), shadowP = new THREE.Vector3();
let blobShadow = null;
{
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  blobShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  blobShadow.renderOrder = 1; scene.add(blobShadow);
}
function updateCamera(dt, snap) {
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const big = car.key === 'monster' ? 1.35 : 1;
  const dist = (camMode === 0 ? 13 : 26) * big, height = (camMode === 0 ? 6 : 24) * big;
  const speedPull = Math.min(5, car.speed * 0.12);
  const cy = car.y || 0;
  const target = new THREE.Vector3(car.x - fx * (dist + speedPull), height + cy, car.z - fz * (dist + speedPull));
  const k = snap ? 1 : 1 - Math.exp(-dt * 5);
  camPos.lerp(target, k);
  camera.position.copy(camPos);
  camLook.set(car.x + fx * 6, 1.5 * big + cy, car.z + fz * 6);
  camera.lookAt(camLook);
  // The shadow area follows the car. Moving it in whole shadow-pixel steps stops shadow edges
  // from shimmering and crawling while you drive.
  const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  shadowFwd.copy(sunDir).negate(); shadowRight.crossVectors(WORLD_UP, shadowFwd).normalize(); shadowUp.crossVectors(shadowFwd, shadowRight);
  shadowP.set(car.x, 0, car.z);
  const a = shadowP.dot(shadowRight), bU = shadowP.dot(shadowUp);
  shadowP.addScaledVector(shadowRight, Math.round(a / texel) * texel - a).addScaledVector(shadowUp, Math.round(bU / texel) * texel - bU);
  sun.position.set(shadowP.x + sunDir.x * 120, shadowP.y + sunDir.y * 120, shadowP.z + sunDir.z * 120);
  sun.target.position.copy(shadowP);
  // on Low (no real shadows) a soft dark patch under the car keeps it from looking like it floats
  if (blobShadow) {
    blobShadow.visible = !QUALITY[quality].shadows && !car.boat && !car.strapped;
    if (blobShadow.visible) { const f = car.footprint ? car.footprint() : { hw: 1, hl: 2.3 }; blobShadow.scale.set(f.hw * 2.6, 1, f.hl * 2.4); blobShadow.position.set(car.x, heightAt(car.x, car.z) + 0.06, car.z); blobShadow.rotation.y = car.heading; }
  }
}

// ---------- Stuck? ----------
// Holding the gas (or reverse) for 3 seconds without really moving means the car is wedged somewhere.
// Pop it back to the last spot it was driving freely, or onto the nearest road.
const stuck = { t: 0, x: 0, z: 0, trail: [], trailT: 0 };
function checkStuck(dt) {
  if (car.boat || car.scripted || car.air || UI.modalOpen()) { stuck.t = 0; return; }
  // remember where the car was driving freely over the last few seconds
  stuck.trailT += dt;
  if (stuck.trailT > 0.5) {
    stuck.trailT = 0;
    const last = stuck.trail[stuck.trail.length - 1];
    if (!last || Math.hypot(car.x - last.x, car.z - last.z) > 3) { stuck.trail.push({ x: car.x, z: car.z, h: car.heading }); if (stuck.trail.length > 12) stuck.trail.shift(); }
  }
  if (!(input.up || input.down)) { stuck.t = 0; stuck.x = car.x; stuck.z = car.z; return; }
  if (Math.hypot(car.x - stuck.x, car.z - stuck.z) > 2.5) { stuck.t = 0; stuck.x = car.x; stuck.z = car.z; return; }
  stuck.t += dt;
  if (stuck.t < 3) return;
  stuck.t = 0;
  const back = stuck.trail.length > 2 ? stuck.trail[stuck.trail.length - 3] : null;
  if (back && Math.hypot(back.x - car.x, back.z - car.z) > 4) car.place(back.x, back.z, back.h);
  else if (car.x > MOON.x0) car.place(MOON.x + 50, MOON.z + 126, 0); // stuck on the Moon: back to the lander
  else car.place(home.pad.x, home.pad.z, 0);
  stuck.trail.length = 0; stuck.x = car.x; stuck.z = car.z;
  UI.toast('🚗 Looks like you were stuck, so we moved you back a bit!');
}

// ---------- Main loop ----------
// One broken part (a coin, the race, the car wash…) must never stop the screen from drawing.
// Each part runs on its own; if it throws, we note it once and carry on with the rest of the frame.
function safe(name, fn) {
  try { return fn(); }
  catch (e) {
    broken[name] = (broken[name] || 0) + 1;
    if (broken[name] === 1) console.error(`[MathTown] ${name} failed:`, e);
    return undefined;
  }
}
window.__mtBroken = broken; // so a grown-up can check the console: __mtBroken
let last = performance.now(), playAcc = 0;
// Dynamic resolution: on a slow computer (or a huge window) draw fewer pixels to keep it smooth.
let fpsAcc = 0, fpsN = 0;
function adaptResolution(rawDt) {
  fpsAcc += rawDt; fpsN++;
  if (fpsAcc < 2) return;
  const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
  let next = resScale;
  if (fps < 28 && resScale > 0.55) next = Math.max(0.55, resScale - 0.12);
  else if (fps > 50 && resScale < 1) next = Math.min(1, resScale + 0.08);
  if (next !== resScale) { resScale = next; renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[quality].ratio) * resScale); resize(); }
  autoQuality(fps);
}
// Still slow after shrinking the picture? Step the graphics down (High → Medium → Low) so the car answers
// the keys right away. It only ever steps down by itself; the Menu can turn it back up.
let slowWindows = 0;
const noAuto = new URLSearchParams(location.search).has('noauto'); // (for testing: keep the chosen graphics level)
function autoQuality(fps) {
  if (noAuto) return;
  slowWindows = fps < 24 ? slowWindows + 1 : 0;
  if (slowWindows < 2) return;
  slowWindows = 0;
  if (quality !== 'low') {
    quality = quality === 'high' ? 'medium' : 'low';
    localStorage.setItem('mathtown.quality', quality); applyQuality();
    UI.toast(`⚙️ Switched to ${quality === 'low' ? 'Low' : 'Medium'} graphics so driving is smoother (you can change it in the Menu)`);
  } else if (world && world.foliage.nearDist > 45) { // already Low: draw fewer detailed trees and buildings far away
    world.foliage.nearDist = Math.max(45, world.foliage.nearDist - 12); world.foliage.dirty = true;
    if (world.updateDowntown.dt) world.updateDowntown.dt.range = Math.max(45, world.updateDowntown.dt.range - 12);
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.1, rawDt); last = now; // up to 0.1 s per frame so a slow computer doesn't play in slow motion
  if (game.playing && rawDt < 0.5) adaptResolution(rawDt);
  if (game.playing && game.save) {
    safe('activity', () => trackActivity(game.save, rawDt, now));
    readInput();
    safe('traffic', () => traffic.update(dt, car));
    const sev = safe('stunts', () => stunts.update(dt, now / 1000, car));
    if (sev) safe('stunt events', () => {
      if (sev.type === 'boost') { sfx('hop'); UI.toast('⚡ BOOST!'); car.boostFlame = 2; car.padBoost = 2; }
      if (sev.type === 'tooSlow') UI.toast('🎢 Too slow for the loop! Back up and hit the blue boost pad first.');
      if (sev.type === 'loopStart') sfx('buy');
      if (sev.type === 'loopDone') { sfx('win'); award('loop'); const pay = game.save.loopPaidAt && now - game.save.loopPaidAt < 120000 ? 0 : 5; if (pay) { game.save.loopPaidAt = now; game.addCoins(pay); } UI.toast(`🎢 LOOP-THE-LOOP!${pay ? ' +5 coins' : ''}`); celebrate(); }
    });
    // Physics in small steps (at most 1/30 s each): a slow frame still moves the car the right distance
    // and collisions stay solid.
    let hit = 0;
    safe('car', () => {
      const steps = Math.max(1, Math.ceil(dt / 0.034));
      for (let i = 0; i < steps; i++) { const r = car.update(dt / steps, input, colliders, world.smalls, now, traffic.cars); hit = Math.max(hit, r.hit || 0); }
      if (!Number.isFinite(car.x) || !Number.isFinite(car.z) || !Number.isFinite(car.heading)) { // never leave the car lost at NaN
        const p = car.lastLand && Number.isFinite(car.lastLand.x) ? car.lastLand : { x: home.pad.x, z: home.pad.z, h: 0 };
        car.air = false; car.vy = 0; car.place(p.x, p.z, Number.isFinite(p.h) ? p.h : 0);
      }
    });
    if (hit > 0.5 && !game.loaner) safe('crash', () => onCrash(hit));
    if (car.edgeSplash) { car.edgeSplash = false; sfx('splash'); } // bumped the water's edge: splash, no damage
    safe('stuck', () => checkStuck(dt));
    // came down in the river? splash, and back to the ramp
    safe('river', () => { const overshot = car.inSea && car.launchRamp && !car.launchRamp.river; if (!car.boat && car.x < MOON.x0 && (car.inSea || (!car.air && Math.abs(car.z - RIVER.z) < RIVER.bank - 2.5 && car.x > RIVER.west && !GXL.some((l) => Math.abs(car.x - l) < BRIDGE.half + 0.5)))) {
      let best = null, bd = 1e9; for (const r of RAMPS) if (r.river) { const d = Math.hypot(car.x - r.x0, car.z - r.z0); if (d < bd) { bd = d; best = r; } }
      if (best && (bd < 90 || !car.lastLand)) car.place(best.x0 - best.s * 10, best.z0 - best.c * 10, best.a);
      else if (car.lastLand) car.place(car.lastLand.x, car.lastLand.z, car.lastLand.h + Math.PI);
      car.landed = null;
      sfx('splash'); UI.toast(overshot ? '💦 Whoa, you flew right off the island into the sea! Try that jump a little slower.' : '💦 SPLASH! Not quite far enough. Go faster and try again!');
    } });
    if (car.landed) safe('landing', () => { // a jump just ended
      const { t, spin, flip, ramp } = car.landed; car.landed = null;
      if (ramp && ramp.mega) award('mega');
      if (ramp && ramp.river && Math.sign(car.z - RIVER.z) === Math.sign(ramp.c) && Math.abs(car.z - RIVER.z) > RIVER.bank - 3) award('river');
      sfx('land');
      const turns = Math.floor(Math.abs(spin) / (Math.PI * 2) + 0.15); // a 360 counts if you get most of the way round
      let bonus = t > 1.2 ? Math.floor(t) : 0;
      if (turns > 0) bonus += turns * 3;
      let trick = turns > 1 ? `${turns * 360}° SPIN! ` : turns ? '360 SPIN! ' : '';
      if (flip === 'done') { bonus += 5; trick = 'FRONT FLIP! ' + trick; }
      if (flip === 'wobble') trick = 'Wobbly landing… ' + trick;
      if (t >= 1.5) award('bigair');
      if (t >= 3) award('sky');
      if (turns > 0) award('spin');
      if (flip === 'done') award('flip');
      if (flip === 'done' && turns > 0) award('combo');
      if (bonus > 0 && !game.loaner) { game.addCoins(bonus); sfx('coin'); }
      if (trick || t > 0.7) UI.toast(`${flip === 'done' ? '🤸' : turns ? '🌀' : t > 1.3 ? '🚀' : '🛫'} ${trick}${t > 1.3 ? 'HUGE air' : t > 0.7 ? 'Big air' : 'Nice'}! ${t.toFixed(1)} s${bonus ? ` · +${bonus} coins` : ''}`);
    });
    safe('smoke', () => updateSmoke(dt, now));
    safe('door', () => updateHomeDoor(dt));
    safe('engine sound', () => engineSound.update(car.forwardSpeed / car.tune.maxSpeed, input.up, car.tune, !UI.modalOpen()));
    if (now - lastRepairCheck > 1000) { lastRepairCheck = now; safe('repairs', checkRepairs); }
    // fallen trees pop back up
    safe('knocked props', () => { for (const s of world.smalls) if (s.down && s.down < now) { s.down = 0; if (s.restore) s.restore(); else { s.obj.rotation.z = 0; s.obj.position.y = s.baseY !== undefined ? s.baseY : s.rock ? 0.5 : 0; } } });
    // pickups
    safe('coins', () => { for (const p of pickups) {
      if (!p.mesh.visible) {
        if (now > p.respawnAt) { const [x, z] = p.spot(); p.x = x; p.z = z; p.mesh.position.set(x, p.yAbs ?? 1.4 + heightAt(x, z), z); p.mesh.visible = true; }
        continue;
      }
      const far = Math.abs(car.x - p.x) + Math.abs(car.z - p.z) > 170; // skip drawing far-away coins
      for (const ch of p.mesh.children) ch.visible = !far;
      if (far) continue;
      p.spin.rotation.y += dt * 3;
      const py = p.yAbs ?? 1.4 + heightAt(p.x, p.z);
      p.mesh.position.y = py + Math.sin(now / 300 + p.x) * 0.25;
      if (Math.hypot(car.x - p.x, car.z - p.z) < car.tune.radius + 1.2 && Math.abs(car.y + 0.9 - py) < 1.9) {
        p.mesh.visible = false; p.respawnAt = now + (p.yAbs !== undefined ? 120000 : 60000); // sky coins take 2 minutes to come back, so math stays the best way to earn
        game.save.stats.pickups++;
        if (p.yAbs !== undefined) { game.save.stats.skyCoins = (game.save.stats.skyCoins || 0) + 1; if (game.save.stats.skyCoins >= 20) award('catcher'); }
        game.addCoins(PAYOUT.pickup); sfx('coin');
      }
    } });
    // stations
    safe('stations', () => {
    nearStation = null;
    for (const s of STATIONS) {
      const d = Math.hypot(car.x - s.pad.x, car.z - s.pad.z);
      if (d < s.pad.r) nearStation = s;
      if (s.portal) s.portal.userData.update(now, d < s.pad.r, dt);
    }
    // fishing spots
    nearFish = null;
    for (const f of FISH_SPOTS) {
      const d = Math.hypot(car.x - f.x, car.z - f.z);
      if (d < f.r && !car.boat) nearFish = f;
      if (f.portal) f.portal.userData.update(now, d < f.r, dt);
    }
    fishing.update(now);
    // boat docks: on land (to board) or in the water by the jetty (to drive off)
    nearDock = null;
    for (const d of DOCKS) {
      const p = car.boat ? d.water : d.land, dd = Math.hypot(car.x - p.x, car.z - p.z);
      if (dd < (car.boat ? 12 : 5)) nearDock = d;
      if (d.portal) d.portal.userData.update(now, !car.boat && dd < 5, dt);
    }
    safe('wake', () => { wake.update(dt, car); });
    const prompt = $('#prompt');
    const moonPrompt = (moon && moon.promptHTML()) || (mars && mars.promptHTML()) || (dirtPark && dirtPark.promptHTML());
    if (moonPrompt && !UI.modalOpen()) { prompt.innerHTML = moonPrompt; prompt.classList.add('show'); }
    else if (nearDock && !UI.modalOpen()) {
      prompt.innerHTML = car.boat ? `⛵ <b>${nearDock.name} dock</b>: press <kbd>E</kbd> to ${car.boatKind && car.boatKind !== 'ferry' ? 'get back in your car' : 'drive off the boat'}` : (game.save.boats && game.save.boats.use && game.save.boats.use !== 'ferry' ? `${BOATS[game.save.boats.use].icon} <b>Boat dock</b>: press <kbd>E</kbd> to take your ${BOATS[game.save.boats.use].name}` : `⛵ <b>Boat dock</b>: press <kbd>E</kbd> to drive onto the boat`);
      prompt.classList.add('show');
    } else if (nearFish && !UI.modalOpen()) {
      prompt.innerHTML = `🎣 <b>${nearFish.name}</b>: press <kbd>E</kbd> or tap here to go fishing`;
      prompt.classList.add('show');
    } else if (nearStation && !UI.modalOpen()) {
      prompt.innerHTML = `${nearStation.icon} <b>${nearStation.name}</b>${nearStation.payMult ? ' (pays double!)' : ''}: press <kbd>E</kbd> or tap here to go in`;
      prompt.classList.add('show');
    } else prompt.classList.remove('show');
    });
    // speed + nitro
    safe('speedometer', () => {
      $('#speed').textContent = Math.round(Math.abs(car.forwardSpeed) * 3.6 * 0.62); // mph-ish
      $('#nitroBar').style.width = `${Math.round(car.nitroFuel * 100)}%`;
    });
    playAcc += dt;
    if (playAcc > 10) { game.save.stats.playSeconds += Math.round(playAcc); playAcc = 0; }
    safe('clouds', () => { for (const c of world.clouds) { c.position.x += dt * 2; if (c.position.x > 380) c.position.x = -380; } });
    safe('signals', () => { world.signals.set(now / 1000); });
    safe('grass', () => { world.grassTime.value = now / 1000; });
    safe('close-up grass', () => nearGrass.update(dt, camera.position.x * 0.4 + car.x * 0.6, camera.position.z * 0.4 + car.z * 0.6, QUALITY[quality].grass > 0, QUALITY[quality].grass));
    safe('trees', () => world.foliage.update(dt, camera, now));
    safe('downtown', () => world.updateDowntown(camera, now / 1000));
    safe('hydrants', () => world.geysers.update(dt));
    safe('treasure', () => world.fun(dt, now, car, (take) => prizeQuiz(game, car, { icon: '🏴‍☠️', title: 'You found a treasure chest!', button: '🔑 Unlock it!', onWin: () => { take(); game.addCoins(25); sfx('buy'); UI.toast('🏴‍☠️ You found buried treasure! +25 coins. Another chest will wash up somewhere on the beach…'); award('treasure'); game.persist(); } })));
    if (!inSpace()) safe('mood', () => mood.update(dt, car.x, car.z));
    if (!inSpace()) safe('day/night', () => dayNight.update(dt, car));
    safe('moon', () => moon && moon.update(dt, now));
    safe('mars', () => mars && mars.update(dt, now));
    safe('monster truck park', () => dirtPark && dirtPark.update(dt));
    safe('yen', () => yen && yen.update(dt, car, now));
    safe('bird bam', () => birdBam && !inSpace() && birdBam.update(car, now));
    safe('fireworks', () => fireworks.update(dt, timeOfDay === 'night', { x: 272, y: 2, z: 150 }));
    safe('sky life', () => skyLife.update(dt, now / 1000));
    safe('animals', () => animals.update(dt, now / 1000, car, (a) => UI.toast(a)));
    safe('pi hunt', () => {
      game.save.finds = game.save.finds || {};
      if (finds.owner !== game.save) { finds.owner = game.save; finds.sync(game.save.finds); }
      const got = finds.update(dt, now / 1000, car, game.save.finds);
      if (got) {
        const n = Object.keys(game.save.finds).length, all = n >= FINDS.length;
        game.addCoins(FIND_REWARD + (all ? FIND_BONUS : 0)); sfx('win'); celebrate(); game.persist();
        UI.toast(all ? `🥧 You found ALL ${FINDS.length} golden π! +${FIND_REWARD + FIND_BONUS} coins! You're a math explorer!` : `🥧 Golden π found! ${n} of ${FINDS.length} · +${FIND_REWARD} coins`);
      }
    });
    safe('tracks', () => tracks.update(car));
    const offWorld = inSpace() || car.x > MOON.x0 || camera.position.x > MOON.x0; // the Moon and Mars never get snow
    safe('snow', () => snow.update(dt, { x: camera.position.x, z: camera.position.z, groundY: heightAt(camera.position.x, camera.position.z), space: offWorld }));
    safe('snow cover', () => { // settles over about a minute, melts in about half a minute
      const target = (weather === 'snow' || snow.wantSnow) && !offWorld ? 1 : 0; // (not snow.on: the AO pass hides the flakes for a moment each frame)
      SNOW_LEVEL.value = offWorld ? 0 : target > SNOW_LEVEL.value ? Math.min(1, SNOW_LEVEL.value + dt / 50) : Math.max(0, SNOW_LEVEL.value - dt / 25);
      car.snow = SNOW_LEVEL.value;
      if (SNOW_LEVEL.value < 0.3 && snowTracks.mesh.count) { snowTracks.mesh.count = 0; snowTracks.i = 0; }
      snowTracks.update(car);
      if (SNOW_LEVEL.value > 0 && (snowTracks.scanT = (snowTracks.scanT || 0) - dt) <= 0) { // snow on roofs, sidewalks, trees… (new things get it as they load)
        snowTracks.scanT = 3;
        if (car.mesh) car.mesh.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!m.userData.snowy) m.userData.noSnow = true; });
        scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.material) for (const m of [].concat(o.material)) snowMaterial(m); });
      }
    });
    safe('quick fix', () => {
      const spot = quickFix.update(dt, car);
      if (!spot || game.loaner) return;
      const k = game.save.activeCar, c = game.save.cars[k], dmg = c.damage || 0;
      if (dmg < 1) { UI.toast('🔧 Quick Fix: your car is already in great shape!'); return; }
      const cost = quickFixCost(k, dmg);
      if (game.save.coins < cost) { UI.toast(`🔧 Quick Fix costs ${cost} coins for this much damage. Earn more at a math station, or use the cheaper 🚗 Repair shop.`, 'bad'); return; }
      game.spend(cost); c.damage = 0; car.damage = 0; c.repairUntil = null;
      quickFix.celebrate(spot, car); sfx('buy'); updateHud(); game.persist();
      UI.toast(`🔧✨ Quick Fix! Your ${CARS[k].name} is good as new (−${cost} coins)`, 'gold');
    });
    safe('car wash', () => { const w = carWash.update(dt, now / 1000, car); if (w) { sfx('splash'); if (w.pay) { game.addCoins(5); sfx('coin'); } UI.toast(w.pay ? '🧽✨ Sparkly clean! +5 coins (come back in a few minutes for more)' : '🧽✨ Sparkly clean!'); } });
    safe('race', () => {
      game.save.race = game.save.race || {};
      const ev = race.update(dt, now, car, game.save.race.best);
      if (ev) {
        if (ev.type === 'start') { sfx('buy'); UI.toast('🏁 Race on! Drive through all 8 checkpoints (follow the yellow arrows on the map) and back to the finish. Changed your mind? Tap ✖ Quit race.'); }
        if (ev.type === 'quit') UI.toast('🏁 Race stopped. Drive back through START any time to race again.');
        if (ev.type === 'checkpoint') sfx('coin');
        if (ev.type === 'timeout') UI.toast('⏱️ Race timed out. Drive through START to try again!');
        if (ev.type === 'finish') {
          const r = game.save.race, first = !r.finishes, record = !r.best || ev.time < r.best;
          r.finishes = (r.finishes || 0) + 1;
          let pay = first ? 30 : 5;
          if (record && !first) pay += 15;
          if (record) r.best = Math.round(ev.time * 10) / 10;
          game.addCoins(pay); sfx('win'); game.persist(); celebrate();
          UI.toast(`🏁 Finished in ${race.fmt(ev.time)}!${record ? ' 🏆 NEW BEST TIME!' : ` Best: ${race.fmt(r.best)}`} +${pay} coins`);
        }
      }
    });
    safe('knockables', () => world.knock.update(dt));
    safe('water', () => { WATER_TIME.value = now / 1000; const m = world.water.material; m.map.offset.x += dt * 0.02; if (m.normalMap) { m.normalMap.offset.x += dt * 0.011; m.normalMap.offset.y += dt * 0.007; } });
    safe('river boats', () => world.boats.forEach((b, i) => { b.position.y = RIVER.water + Math.sin(now / 700 + i) * 0.12; b.rotation.z = Math.sin(now / 900 + i) * 0.05; }));
    safe('beacons', () => { for (const b of world.beacons) b.label.position.y = (b.baseY ?? 18) + Math.sin(now / 600) * 0.4; });
    safe('camera', () => { if (game.freezeCam) { const f = game.freezeCam; if (f.lx !== undefined) { camera.position.set(f.x, f.h, f.z); camera.lookAt(f.lx, f.ly, f.lz); } else { camera.position.set(f.x + f.h * 0.5, f.h * 0.6, f.z + f.h); camera.lookAt(f.x, 2, f.z); } }
    else updateCamera(dt, false); });
    safe('minimap', drawMinimap);
  } else {
    safe('engine sound', () => engineSound.update(0, false, {}, false));
    safe('trees', () => world.foliage.update(dt, camera, now));
    safe('downtown', () => world.updateDowntown(camera, now / 1000));
    safe('hydrants', () => world.geysers.update(dt));
    if (!inSpace()) safe('mood', () => mood.update(dt, car.x, car.z));
    safe('knockables', () => world.knock.update(dt));
    // idle orbit behind the start screen
    const t = now / 9000;
    camera.position.set(Math.sin(t) * 120, 60, Math.cos(t) * 120);
    camera.lookAt(0, 0, 0);
  }
  if (contextLost) return;
  try { if (composer) composer.render(dt); else renderer.render(scene, camera); }
  catch (e) { // the fancy effects failed: fall back to plain drawing
    if (composer) { console.error('[MathTown] effects failed, turning them off:', e); composer = null; }
    else safe('draw', () => renderer.render(scene, camera));
  }
}
requestAnimationFrame(frame);

// ---------- Boot: family code → profiles → play ----------
async function startPlaying(profileRow) {
  $('#start').innerHTML = `<div class="start-card"><h1>Math <span>Town</span></h1><p class="tag">Loading ${escapeHtml(profileRow.name)}…</p></div>`;
  const loaded = await store.load(game.family, profileRow.id);
  game.profile = loaded || { id: profileRow.id, name: profileRow.name, avatar: profileRow.avatar, color: profileRow.color, data: newSave() };
  game.save = game.profile.data || newSave();
  $('#start').classList.remove('open');
  $('#hud').classList.add('on');
  checkRepairsQuiet();
  game.refreshCar();
  rebuildHome();
  car.place(home.pad.x, home.pad.z, 0); // start facing the street, not the house
  updateCamera(0, true);
  updateHud();
  game.playing = true;
  if (!game.save.stats.questions) setTimeout(() => UI.openHelp(), 400);
  UI.toast(`Welcome, ${escapeHtml(game.profile.name)}! Drive to the 🏦 Math Bank to earn coins.`);
}

function checkRepairsQuiet() {
  for (const c of Object.values(game.save.cars)) if (c.repairUntil && c.repairUntil <= Date.now()) { c.repairUntil = null; c.damage = 0; }
}

async function showProfiles() {
  let list;
  try { list = await store.listProfiles(game.family); }
  catch (e) { setFamilyCode(null); game.family = null; return UI.showFamilyGate(tryCode, goOffline, 'That family code did not work. Check it and try again, or make a new one.', makeFamily); }
  UI.showProfilePicker(list, {
    online: store.online,
    onPick: startPlaying,
    onCreate: async (name, avatar, color, grade = 3) => {
      const id = await store.createProfile(game.family, name, avatar, color);
      const fresh = { id, name, avatar, color, data: newSave() };
      fresh.data.math.grade = grade; if (grade === 1) fresh.data.math.g1Level = 1;
      game.profile = fresh;
      await store.save(game.family, fresh);
      await startPlaying({ id, name, avatar, color });
    },
    onChangeFamily: () => { setFamilyCode(null); game.family = null; UI.showFamilyGate(tryCode, goOffline, null, makeFamily); },
  });
}
async function tryCode(code) {
  if (!code) return;
  game.family = code; setFamilyCode(code);
  store.online = true;
  await showProfiles();
}
async function makeFamily() {
  const code = await createFamilyCode();
  game.family = code; setFamilyCode(code); store.online = true;
  UI.showNewFamily(code, () => { history.replaceState(null, '', location.pathname); showProfiles(); });
}
function goOffline() { game.family = 'OFFLINE'; store.online = false; setFamilyCode('OFFLINE'); showProfiles(); }

function boot() {
  $('#hud').classList.remove('on');
  game.family = getFamilyCode();
  if (game.family === 'OFFLINE') { store.online = false; showProfiles(); }
  else if (game.family) { store.online = true; showProfiles(); }
  else UI.showFamilyGate(tryCode, goOffline, null, makeFamily);
}
boot();

// Test hooks for local automated checks only.
if (['127.0.0.1', 'localhost'].includes(location.hostname) || new URLSearchParams(location.search).has('dev')) {
  window.__test = {
    world: () => world,
    goto(id) { const s = STATIONS.find((x) => x.id === id); car.place(s.pad.x, s.pad.z, 0); },
    save: () => game.save,
    problem: () => game.currentProblem,
    tune: () => car.tune,
    crash: (v) => onCrash(v),
    carObj: () => car,
    finds: () => finds.items.map((f) => ({ id: f.id, x: +f.x.toFixed(1), z: +f.z.toFixed(1) })),
    heavy: () => { const out = []; scene.traverse((o) => { if (o.isMesh && o.geometry) { const g = o.geometry; const tri = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); out.push([o.name || o.parent?.name || o.type, Math.round(tri)]); } }); return out.sort((a, b) => b[1] - a[1]).slice(0, 12); },
    quality: (q) => { quality = q; applyQuality(); },
    time: (m) => { timeOfDay = m; dayNight.set(m); },
    res: () => resScale,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries }),
    fps: () => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }),
    view(x, z, h, lx, ly, lz) { game.freezeCam = { x, z, h, lx, ly, lz }; },
    unview() { game.freezeCam = null; },
    refresh(carToo) { if (carToo) game.refreshCar(true); game.refreshHouse(); },
    car: () => ({ x: car.x, z: car.z, speed: car.speed }),
    answer(wrong) {
      const p = game.currentProblem; const box = document.querySelector('#ms');
      if (p.answerType === 'choice') { const c = wrong ? p.choices.find((x) => x !== p.answer) : p.answer; box.querySelector(`.choice[data-v="${c}"]`).click(); return; }
      if (p.answerType === 'remainder') { box.querySelector('#ansQ').value = p.answer.q + (wrong ? 1 : 0); box.querySelector('#ansR').value = p.answer.r; }
      else box.querySelector('#ans').value = p.answerType === 'money' ? (p.answer / 100).toFixed(2) : p.answer + (wrong ? 1 : 0);
      box.querySelector('#submit').click();
    },
  };
}

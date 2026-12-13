// weapons.js — wave-mode arsenal: stats, attack profiles and procedural models.
// The shield stays in the left hand for every weapon; the right-hand weapon
// changes reach / speed / arc / damage. Each weapon also has its own trail
// colour and hit feel.
import * as THREE from 'three';
import { buildSword } from './rig.js';

const STEEL = () => new THREE.MeshStandardMaterial({ color: 0xb8c0cc, metalness: 0.92, roughness: 0.3 });
const DARK_STEEL = () => new THREE.MeshStandardMaterial({ color: 0x5e6672, metalness: 0.9, roughness: 0.44 });
const GOLD = () => new THREE.MeshStandardMaterial({ color: 0x9a742f, metalness: 0.88, roughness: 0.38 });
const WOOD = () => new THREE.MeshStandardMaterial({ color: 0x3a2416, metalness: 0.08, roughness: 0.86 });
const GRIP = () => new THREE.MeshStandardMaterial({ color: 0x241709, metalness: 0.1, roughness: 0.9 });
const EMBER = (c = 0xff7a2a) => new THREE.MeshStandardMaterial({
  color: 0x201008, emissive: c, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.5,
});

// ---------------------------------------------------------------------------
// Weapon definitions
// profiles: 4-hit combo. `clip` is the animation, `dur` the gameplay timing
// (clip speed is scaled automatically), `reach` in metres, `arc` half-angle rad.
// ---------------------------------------------------------------------------
export const WEAPONS = {
  sword: {
    id: 'sword', name: 'شمشیر و سپر', short: 'شمشیر', icon: '⚔️', unlockWave: 0,
    desc: 'متعادل و مطمئن — یار قدیمی سرباز',
    color: 0x9fd4ff, trail: 0x9fd4ff, spark: 0xffc060, pitch: 1.0,
    bars: { damage: 3, speed: 3, reach: 3 },
    tipY: 1.12, midY: 0.6,
    profiles: [
      { clip: 'attack1', dur: 0.80, strikeStart: 0.28, strikeEnd: 0.44, dmg: 20, reach: 2.4, arc: 1.05, lunge: 2.8, chainFrom: 0.44, chainTo: 0.66, trailStart: 0.26, trailEnd: 0.46, kind: 'sword' },
      { clip: 'attack2', dur: 0.80, strikeStart: 0.24, strikeEnd: 0.40, dmg: 22, reach: 2.4, arc: 1.15, lunge: 2.8, chainFrom: 0.40, chainTo: 0.62, trailStart: 0.22, trailEnd: 0.42, kind: 'sword' },
      { clip: 'attack3', dur: 0.72, strikeStart: 0.30, strikeEnd: 0.42, dmg: 16, reach: 2.0, arc: 1.2, lunge: 3.6, chainFrom: 0.42, chainTo: 0.60, trailStart: 999, trailEnd: 999, kind: 'bash' },
      { clip: 'attack4', dur: 0.98, strikeStart: 0.36, strikeEnd: 0.52, dmg: 36, reach: 2.6, arc: 0.95, lunge: 3.4, chainFrom: 0.52, chainTo: 0.74, trailStart: 0.34, trailEnd: 0.54, kind: 'sword' },
    ],
  },

  spear: {
    id: 'spear', name: 'نیزهٔ بلند', short: 'نیزه', icon: '🗡️', unlockWave: 2,
    desc: 'برد بلند و ضربه‌های سریع — از فاصله بزن',
    color: 0x8ff0d0, trail: 0x8ff0d0, spark: 0x9affd8, pitch: 1.35,
    bars: { damage: 2, speed: 4, reach: 5 },
    tipY: 2.02, midY: 1.25,
    profiles: [
      { clip: 'thrust', dur: 0.68, strikeStart: 0.26, strikeEnd: 0.38, dmg: 16, reach: 3.25, arc: 0.62, lunge: 3.8, chainFrom: 0.38, chainTo: 0.58, trailStart: 0.24, trailEnd: 0.40, kind: 'sword' },
      { clip: 'thrust', dur: 0.62, strikeStart: 0.22, strikeEnd: 0.34, dmg: 18, reach: 3.3, arc: 0.58, lunge: 4.2, chainFrom: 0.34, chainTo: 0.54, trailStart: 0.20, trailEnd: 0.36, kind: 'sword' },
      { clip: 'attack3', dur: 0.72, strikeStart: 0.30, strikeEnd: 0.42, dmg: 15, reach: 2.0, arc: 1.2, lunge: 3.6, chainFrom: 0.42, chainTo: 0.60, trailStart: 999, trailEnd: 999, kind: 'bash' },
      { clip: 'attack2', dur: 0.88, strikeStart: 0.26, strikeEnd: 0.42, dmg: 30, reach: 3.1, arc: 1.25, lunge: 2.6, chainFrom: 0.44, chainTo: 0.70, trailStart: 0.24, trailEnd: 0.46, kind: 'sword' },
    ],
  },

  axe: {
    id: 'axe', name: 'تبر جنگی', short: 'تبر', icon: '🪓', unlockWave: 4,
    desc: 'کند و کوبنده — هر ضربه یک زلزله',
    color: 0xffb060, trail: 0xffa050, spark: 0xffb060, pitch: 0.72,
    bars: { damage: 5, speed: 2, reach: 3 },
    tipY: 1.02, midY: 0.85,
    profiles: [
      { clip: 'attack1', dur: 0.96, strikeStart: 0.34, strikeEnd: 0.50, dmg: 34, reach: 2.45, arc: 1.28, lunge: 2.4, chainFrom: 0.50, chainTo: 0.72, trailStart: 0.30, trailEnd: 0.52, kind: 'sword' },
      { clip: 'attack2', dur: 0.90, strikeStart: 0.32, strikeEnd: 0.46, dmg: 36, reach: 2.5, arc: 1.32, lunge: 2.4, chainFrom: 0.46, chainTo: 0.70, trailStart: 0.28, trailEnd: 0.48, kind: 'sword' },
      { clip: 'attack3', dur: 0.72, strikeStart: 0.30, strikeEnd: 0.42, dmg: 18, reach: 2.0, arc: 1.2, lunge: 3.6, chainFrom: 0.42, chainTo: 0.60, trailStart: 999, trailEnd: 999, kind: 'bash' },
      { clip: 'cleave', dur: 1.12, strikeStart: 0.46, strikeEnd: 0.62, dmg: 58, reach: 2.85, arc: 1.22, lunge: 3.0, chainFrom: 0.62, chainTo: 0.86, trailStart: 0.42, trailEnd: 0.64, kind: 'heavy' },
    ],
  },

  mace: {
    id: 'mace', name: 'گرز فولادی', short: 'گرز', icon: '🔨', unlockWave: 7,
    desc: 'سنگین‌ترین سلاح — ضربهٔ نهایی موج می‌فرستد',
    color: 0xd6a2ff, trail: 0xc890ff, spark: 0xe0b0ff, pitch: 0.62,
    bars: { damage: 5, speed: 1, reach: 3 },
    tipY: 1.05, midY: 0.85,
    profiles: [
      { clip: 'cleave', dur: 1.02, strikeStart: 0.44, strikeEnd: 0.58, dmg: 42, reach: 2.6, arc: 1.18, lunge: 2.6, chainFrom: 0.58, chainTo: 0.82, trailStart: 0.40, trailEnd: 0.60, kind: 'heavy' },
      { clip: 'attack1', dur: 0.92, strikeStart: 0.32, strikeEnd: 0.48, dmg: 38, reach: 2.55, arc: 1.3, lunge: 2.4, chainFrom: 0.48, chainTo: 0.70, trailStart: 0.28, trailEnd: 0.50, kind: 'sword' },
      { clip: 'attack3', dur: 0.72, strikeStart: 0.30, strikeEnd: 0.42, dmg: 20, reach: 2.0, arc: 1.2, lunge: 3.6, chainFrom: 0.42, chainTo: 0.60, trailStart: 999, trailEnd: 999, kind: 'bash' },
      { clip: 'attack4', dur: 1.04, strikeStart: 0.38, strikeEnd: 0.54, dmg: 60, reach: 2.7, arc: 1.05, lunge: 3.2, chainFrom: 0.54, chainTo: 0.78, trailStart: 0.36, trailEnd: 0.56, kind: 'heavy' },
    ],
  },
};

export const WEAPON_ORDER = ['sword', 'spear', 'axe', 'mace'];

export function getWeapon(id) {
  return WEAPONS[id] || WEAPONS.sword;
}

// ---------------------------------------------------------------------------
// Procedural models (grip at origin, blade/head toward +Y)
// ---------------------------------------------------------------------------
function buildSpear() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.9, 8), WOOD());
  shaft.position.y = 0.82;
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.24, 8), GRIP());
  wrap.position.y = 0.05;
  const collarMat = GOLD();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.07, 8), collarMat);
  collar.position.y = 1.77;
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.34, 4), STEEL());
  blade.rotation.y = Math.PI / 4;
  blade.position.y = 1.97;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.3, 0.05), DARK_STEEL());
  ridge.position.y = 1.95;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 6, 1, true), EMBER(0xb02818));
  tassel.position.y = 1.66;
  tassel.rotation.x = Math.PI;
  const butt = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), GOLD());
  butt.position.y = -0.16;
  butt.rotation.x = Math.PI;
  g.add(shaft, wrap, collar, blade, ridge, tassel, butt);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildAxe() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.08, 8), WOOD());
  shaft.position.y = 0.42;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.3, 8), GRIP());
  grip.position.y = -0.06;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.09, 8), GOLD());
  collar.position.y = 0.9;

  const headMat = DARK_STEEL();
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.075), headMat);
  head.position.set(0.01, 0.93, 0);
  // crescent edge: a shallow cylinder wedge reads as a forged blade
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 14, 1, false, -0.85, 1.7), STEEL());
  edge.rotation.x = Math.PI / 2;
  edge.rotation.z = Math.PI / 2;
  edge.position.set(0.18, 0.93, 0);
  edge.scale.set(1, 1, 0.62);
  const back = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), headMat);
  back.rotation.z = Math.PI / 2;
  back.position.set(-0.24, 0.93, 0);
  const rune = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 16), EMBER(0xff7020));
  rune.position.set(0.03, 0.93, 0.045);
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), GOLD());
  butt.position.y = -0.18;

  g.add(shaft, grip, collar, head, edge, back, rune, butt);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildMace() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 1.02, 8), DARK_STEEL());
  shaft.position.y = 0.38;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.3, 8), GRIP());
  grip.position.y = -0.08;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 8), GOLD());
  collar.position.y = 0.86;

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), DARK_STEEL());
  ball.position.y = 1.0;
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), EMBER(0xc060ff));
  glow.position.y = 1.0;
  const spikes = [];
  const spikeGeo = new THREE.ConeGeometry(0.055, 0.2, 6);
  const spikeMat = STEEL();
  const dirs = [
    [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7],
    [0.7, -0.5, 0], [-0.7, -0.5, 0], [0, -0.5, 0.7], [0, -0.5, -0.7],
  ];
  for (const d of dirs) {
    const v = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    const spike = new THREE.Mesh(spikeGeo, spikeMat);
    spike.position.copy(v).multiplyScalar(0.19).add(new THREE.Vector3(0, 1.0, 0));
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    spikes.push(spike);
  }
  const ringMat = GOLD();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 18), ringMat);
  ring.position.y = 0.86;
  ring.rotation.x = Math.PI / 2;
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), ringMat);
  butt.position.y = -0.2;

  g.add(shaft, grip, collar, ball, glow, ring, butt, ...spikes);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

const BUILDERS = {
  sword: buildSword,
  spear: buildSpear,
  axe: buildAxe,
  mace: buildMace,
};

const ATTACH = {
  sword: { pos: [0.02, -0.04, 0.055], rot: [0.55, 0, -0.15] },
  spear: { pos: [0.02, -0.1, 0.02], rot: [0.5, 0, -0.06] },
  axe: { pos: [0.03, -0.02, 0.06], rot: [0.62, 0, -0.1] },
  mace: { pos: [0.02, -0.03, 0.055], rot: [0.56, 0, -0.12] },
};

export function buildWeaponModel(id) {
  return (BUILDERS[id] || buildSword)();
}

export function attachWeaponModel(rig, model, id) {
  const a = ATTACH[id] || ATTACH.sword;
  model.position.set(a.pos[0], a.pos[1], a.pos[2]);
  model.rotation.set(a.rot[0], a.rot[1], a.rot[2]);
  rig.bones.get('handR').add(model);
  return model;
}

export function weaponTipWorld(model, def, out = new THREE.Vector3()) {
  out.set(0, def?.tipY ?? 1.12, 0);
  return model.localToWorld(out);
}

export function weaponMidWorld(model, def, out = new THREE.Vector3()) {
  out.set(0, def?.midY ?? 0.6, 0);
  return model.localToWorld(out);
}

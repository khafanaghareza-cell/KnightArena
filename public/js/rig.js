// rig.js — loads the static knight GLB and gives it a virtual skeleton + skin weights,
// so procedural animation (idle / run / attacks) can bend arms & legs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODEL_URL = '/models/knight.glb';

// Height of the raw mesh is ~1.9 units (Y -0.95..0.95). We shift it so feet rest at y=0.
export const MODEL_FOOT_OFFSET = 0.951;
export const MODEL_HEIGHT = 1.901;

// Which way the authored mesh faces (visual check may flip this).
export const MODEL_FACES = 1; // +1 => authored mesh looks toward +Z (verified visually)

// ---------------------------------------------------------------------------
// Virtual skeleton definition (all in mesh-local space AFTER foot offset)
// name: [x, y, z] joint position; parent: bone name
// ---------------------------------------------------------------------------
export const BONE_DEFS = [
  { name: 'hips',      pos: [0, 0.98, 0],        parent: null },
  { name: 'spine',     pos: [0, 1.16, 0],        parent: 'hips' },
  { name: 'chest',     pos: [0, 1.36, 0],        parent: 'spine' },
  { name: 'neck',      pos: [0, 1.585, 0],       parent: 'chest' },
  { name: 'head',      pos: [0, 1.695, 0],       parent: 'neck' },

  { name: 'upperArmL', pos: [-0.36, 1.46, 0],  parent: 'chest' },
  { name: 'forearmL',  pos: [-0.458, 1.25, 0], parent: 'upperArmL' },
  { name: 'handL',     pos: [-0.707, 1.01, 0], parent: 'forearmL' },

  { name: 'upperArmR', pos: [0.36, 1.46, 0],   parent: 'chest' },
  { name: 'forearmR',  pos: [0.458, 1.25, 0],  parent: 'upperArmR' },
  { name: 'handR',     pos: [0.707, 1.01, 0],  parent: 'forearmR' },

  { name: 'thighL',    pos: [-0.12, 0.98, 0],    parent: 'hips' },
  { name: 'shinL',     pos: [-0.12, 0.52, 0],    parent: 'thighL' },
  { name: 'footL',     pos: [-0.12, 0.10, 0],    parent: 'shinL' },

  { name: 'thighR',    pos: [0.12, 0.98, 0],     parent: 'hips' },
  { name: 'shinR',     pos: [0.12, 0.52, 0],     parent: 'thighR' },
  { name: 'footR',     pos: [0.12, 0.10, 0],     parent: 'shinR' },
];

// Skin segments: [bone, from, to, sigma, gateYmin, gateYmax, gateXsign]
// gateXsign: -1 => only x<0 side, +1 => only x>0 side, 0 => both
const SEGS = [
  { bone: 'hips',      a: [0, 1.00, 0],        b: [0, 1.14, 0],        sigma: 0.24 },
  { bone: 'spine',     a: [0, 1.14, 0],        b: [0, 1.34, 0],        sigma: 0.22 },
  { bone: 'chest',     a: [0, 1.34, 0],        b: [0, 1.52, 0],        sigma: 0.22 },
  { bone: 'neck',      a: [0, 1.52, 0],        b: [0, 1.60, 0],        sigma: 0.13, gateYmin: 1.44 },
  { bone: 'head',      a: [0, 1.60, 0],        b: [0, 1.86, 0],        sigma: 0.20, gateYmin: 1.52 },
  { bone: 'upperArmL', a: [-0.36, 1.47, 0],  b: [-0.45, 1.28, 0],  sigma: 0.13, xsign: -1, gateYmin: 1.15 },
  { bone: 'forearmL',  a: [-0.45, 1.28, 0],  b: [-0.68, 1.04, 0],  sigma: 0.12, xsign: -1, gateYmin: 1.15 },
  { bone: 'handL',     a: [-0.68, 1.04, 0],  b: [-0.76, 0.97, 0],  sigma: 0.12, xsign: -1, gateYmin: 1.15 },
  { bone: 'upperArmR', a: [0.36, 1.47, 0],   b: [0.45, 1.28, 0],   sigma: 0.13, xsign: 1,  gateYmin: 1.15 },
  { bone: 'forearmR',  a: [0.45, 1.28, 0],   b: [0.68, 1.04, 0],   sigma: 0.12, xsign: 1,  gateYmin: 1.15 },
  { bone: 'handR',     a: [0.68, 1.04, 0],   b: [0.76, 0.97, 0],   sigma: 0.12, xsign: 1,  gateYmin: 1.15 },
  { bone: 'thighL',    a: [-0.12, 0.96, 0],    b: [-0.12, 0.52, 0],    sigma: 0.15 },
  { bone: 'shinL',     a: [-0.12, 0.52, 0],    b: [-0.12, 0.10, 0],    sigma: 0.13 },
  { bone: 'footL',     a: [-0.12, 0.10, 0],    b: [-0.12, 0.05, 0.17], sigma: 0.12 },
  { bone: 'thighR',    a: [0.12, 0.96, 0],     b: [0.12, 0.52, 0],     sigma: 0.15 },
  { bone: 'shinR',     a: [0.12, 0.52, 0],     b: [0.12, 0.10, 0],     sigma: 0.13 },
  { bone: 'footR',     a: [0.12, 0.10, 0],     b: [0.12, 0.05, 0.17],  sigma: 0.12 },
];

const BONE_INDEX = new Map(SEGS.map((s, i) => [s.bone, i]));

function distPointSeg(px, py, pz, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
  const ab2 = abx * abx + aby * aby + abz * abz;
  let t = (apx * abx + apy * aby + apz * abz) / ab2;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function loadKnightGLB(onProgress) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(MODEL_URL, (gltf) => resolve(gltf), (ev) => {
      if (onProgress && ev.total) onProgress(ev.loaded / ev.total);
    }, reject);
  });
}

/**
 * Bake skinIndex/skinWeight attributes into the geometry ONCE (shared by all fighters).
 * Returns { geo, baseMaterial }.
 */
let _prepared = null;
export function prepareKnightGeometry(gltf) {
  if (_prepared) return _prepared;
  let srcMesh = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !srcMesh) srcMesh = o; });
  if (!srcMesh) throw new Error('no mesh found in GLB');

  const geo = srcMesh.geometry.clone();
  geo.translate(0, MODEL_FOOT_OFFSET, 0);

  // NOTE: the authored mesh is an A-pose (arms hanging ~40° outward). The
  // virtual rig uses the SAME A-pose as its bind pose: BONE_DEFS arm chain and
  // SEGS are placed along the measured hanging arms, so skin weights bind
  // tightly and REST_POSE is ~identity for the arms. Clips animate from there:
  //   upperArm.rx− = swing forward, upperArm.rz± = raise sideways/up,
  //   forearm.rx− = elbow bend (human forward bend), ry = twist.

  const pos = geo.attributes.position;
  const nVerts = pos.count;
  const skinIndices = new Uint16Array(nVerts * 4);
  const skinWeights = new Float32Array(nVerts * 4);

  const scores = new Float32Array(SEGS.length);
  for (let v = 0; v < nVerts; v++) {
    const px = pos.getX(v), py = pos.getY(v), pz = pos.getZ(v);
    let best = 0;
    for (let s = 0; s < SEGS.length; s++) {
      const seg = SEGS[s];
      let w = 0;
      if (seg.gateYmin !== undefined && py < seg.gateYmin) { scores[s] = 0; continue; }
      if (seg.xsign !== undefined && Math.sign(px) !== seg.xsign && px !== 0) { scores[s] = 0; continue; }
      const d = distPointSeg(px, py, pz, seg.a, seg.b);
      w = Math.exp(-(d * d) / (2 * seg.sigma * seg.sigma));
      scores[s] = w;
      if (w > best) best = w;
    }
    // take top-4 influences
    const idx = [];
    for (let s = 0; s < SEGS.length; s++) if (scores[s] > 1e-6) idx.push(s);
    idx.sort((a, b) => scores[b] - scores[a]);
    let sum = 0;
    const pick = idx.slice(0, 4);
    for (const s of pick) sum += scores[s];
    if (sum <= 0) { pick.length = 1; pick[0] = BONE_INDEX.get('spine'); sum = 1; scores[pick[0]] = 1; }
    for (let k = 0; k < 4; k++) {
      const o = v * 4 + k;
      if (k < pick.length) {
        skinIndices[o] = pick[k];
        skinWeights[o] = scores[pick[k]] / sum;
      } else {
        skinIndices[o] = 0;
        skinWeights[o] = 0;
      }
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  geo.computeBoundingBox();
  _prepared = { geo, baseMaterial: srcMesh.material };
  return _prepared;
}

/**
 * Create a SkinnedMesh driven by a fresh virtual bone hierarchy.
 * Bones are children of the mesh node (bind-safe with three.js attached mode).
 * Callers may place any static transforms on the mesh node, and dynamic
 * transforms on its ANCESTORS only (verified against r169 shader math).
 */
export function createKnightBody(prepared, material) {
  const { geo } = prepared;

  // Build bone hierarchy (positions are RELATIVE to the parent bone!)
  const bones = [];
  const byName = new Map();
  const defByName = new Map(BONE_DEFS.map((d) => [d.name, d]));
  for (const def of BONE_DEFS) {
    const bone = new THREE.Bone();
    bone.name = def.name;
    const parentPos = def.parent ? defByName.get(def.parent).pos : [0, 0, 0];
    bone.position.set(
      def.pos[0] - parentPos[0],
      def.pos[1] - parentPos[1],
      def.pos[2] - parentPos[2]
    );
    byName.set(def.name, bone);
    bones.push(bone);
    if (def.parent) byName.get(def.parent).add(bone);
  }
  const rootBone = byName.get('hips');

  const skinned = new THREE.SkinnedMesh(geo, material || prepared.baseMaterial);
  skinned.castShadow = true;
  skinned.receiveShadow = false;
  skinned.frustumCulled = false;
  skinned.add(rootBone);
  skinned.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(bones));
  skinned.name = 'knight';

  return {
    mesh: skinned,
    bones: byName,
    boneList: bones,
  };
}

// ---------------------------------------------------------------------------
// Pose / animation system
// Pose = { bone: [rxDeg, ryDeg, rxDeg...] , hipsY?: offset, hipsX?: , hipsFwd?: }
// Clip  = { loop, frames: [{ t, pose, ease? }] }
// ease = easing curve used to blend INTO that keyframe (game-anim: slow-in/slow-out,
// explosive strikes ease in, recoveries overshoot with outBack).
// ---------------------------------------------------------------------------
const DEG = Math.PI / 180;
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export const EASE = {
  lin: (u) => u,
  inQ: (u) => u * u,
  outQ: (u) => 1 - (1 - u) * (1 - u),
  inC: (u) => u * u * u,
  outC: (u) => 1 - Math.pow(1 - u, 3),
  inOut: (u) => -(Math.cos(Math.PI * u) - 1) / 2,
  // overshoot ~10% past the target then settle (weight / follow-through)
  outBack: (u) => { const c = 1.35; const x = u - 1; return 1 + (c + 1) * x * x * x + c * x * x; },
};

export function samplePose(clip, time, out) {
  const frames = clip.frames;
  let t = time;
  if (clip.loop) {
    const dur = frames[frames.length - 1].t;
    t = dur > 0 ? time % dur : 0;
  }
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1].t <= t) i++;
  const f0 = frames[i];
  const f1 = frames[Math.min(i + 1, frames.length - 1)];
  const span = f1.t - f0.t;
  let u = span > 0 ? (t - f0.t) / span : 0;
  u = u < 0 ? 0 : (u > 1 ? 1 : u);
  const ef = EASE[f1.ease] || EASE.inOut;
  const e = ef(u);

  for (const bone in f0.pose) {
    const a = f0.pose[bone];
    const b = (f1.pose && f1.pose[bone]) || a;
    let r = out[bone] || (out[bone] = [0, 0, 0]);
    r[0] = a[0] + (b[0] - a[0]) * e;
    r[1] = a[1] + (b[1] - a[1]) * e;
    r[2] = a[2] + (b[2] - a[2]) * e;
  }
  const hy0 = f0.hipsY || 0, hy1 = (f1 && f1.hipsY) || 0;
  out.hipsY = hy0 + (hy1 - hy0) * e;
  const hx0 = f0.hipsX || 0, hx1 = (f1 && f1.hipsX) || 0;
  out.hipsX = hx0 + (hx1 - hx0) * e;
  const hf0 = f0.hipsFwd || 0, hf1 = (f1 && f1.hipsFwd) || 0;
  out.hipsFwd = hf0 + (hf1 - hf0) * e;
  return out;
}

export const REST_POSE = {}; // computed in makeKnightRig, arms lowered to a natural stance

export function computeRestPose() {
  // The bind pose IS the sculpted A-pose (arms hanging) — arms ~identity with
  // a faint natural bend. Legs/feet get tiny stabilization deltas.
  REST_POSE['upperArmL'] = [0, 0, 0];
  REST_POSE['forearmL'] = [0, 0, 0];
  REST_POSE['handL'] = [0, 0, 0];
  REST_POSE['upperArmR'] = [0, 0, 0];
  REST_POSE['forearmR'] = [0, 0, 0];
  REST_POSE['handR'] = [0, 0, 0];
  REST_POSE['thighL'] = [0, 0, 0];
  REST_POSE['thighR'] = [0, 0, 0];
  REST_POSE['shinL'] = [0, 0, 0];
  REST_POSE['shinR'] = [0, 0, 0];
  REST_POSE['footL'] = [0, 0, 0];
  REST_POSE['footR'] = [0, 0, 0];
  REST_POSE['spine'] = [0, 0, 0];
  REST_POSE['chest'] = [0, 0, 0];
  REST_POSE['neck'] = [0, 0, 0];
  REST_POSE['head'] = [0, 0, 0];
  REST_POSE['hips'] = [0, 0, 0];
  return REST_POSE;
}

/** Rotate axes: because arms were authored in T-pose, "up/down" swings map to Z rotations,
 *  and forward/back swings map to X rotations once lowered. Helpers keep clips readable. */
export function makeKnightRig(skinned) {
  computeRestPose();
  const bones = skinned.bones;
  const anim = {
    clip: null,
    time: 0,
    fade: 14,
    finished: false,
    speed: 1,
    onFinished: null,
    adjustments: {}, // extra per-frame additive rotations (deg) merged on top
  };

  const tmpPose = {};

  function setClip(clip, { fade = 14, speed = 1, restart = true, onFinished = null } = {}) {
    if (anim.clip !== clip || restart) {
      anim.clip = clip;
      if (restart) anim.time = 0;
      anim.finished = false;
      anim.onFinished = onFinished;
    }
    anim.fade = fade;
    anim.speed = speed;
  }

  function update(dt) {
    if (!anim.clip) return;
    // safety: a poisoned (NaN/Infinity) clock would freeze every bone in bind
    // pose (the "permanent T-pose" bug) — recover instantly instead.
    if (!isFinite(anim.time)) anim.time = 0;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    anim.time += dt * (isFinite(anim.speed) && anim.speed > 0 ? anim.speed : 1);
    const frames = anim.clip.frames;
    const dur = frames[frames.length - 1].t;
    if (!anim.clip.loop && anim.time >= dur) {
      anim.time = dur;
      anim.finished = true;
      if (anim.onFinished) { const cb = anim.onFinished; anim.onFinished = null; cb(); }
    }
    for (const k in tmpPose) delete tmpPose[k];
    samplePose(anim.clip, anim.time, tmpPose);

    let kBlend = 1 - Math.exp(-anim.fade * dt);
    if (!isFinite(kBlend) || kBlend <= 0) kBlend = 0.5;
    const poseOvr = window.__poseOverride || null; // dev-only pose forcing hook
    for (const name in REST_POSE) {
      const bone = bones.get(name);
      if (!bone) continue;
      const p = tmpPose[name];
      const rest = REST_POSE[name];
      const adj = anim.adjustments[name];
      const ovr = poseOvr ? poseOvr[name] : null;
      const src = ovr || (p ? p : rest);
      const rx = src[0] + (adj ? adj[0] : 0) + (p && ovr ? 0 : 0);
      const ry = src[1] + (adj ? adj[1] : 0);
      const rz = src[2] + (adj ? adj[2] : 0);
      _e.set(rx * DEG, ry * DEG, rz * DEG, 'XYZ');
      _q.setFromEuler(_e);
      bone.quaternion.slerp(_q, kBlend);
    }
    // hips offset
    const hips = bones.get('hips');
    const bobY = (tmpPose.hipsY || 0);
    const swayX = (tmpPose.hipsX || 0);
    const fwd = (tmpPose.hipsFwd || 0);
    const base = BONE_DEFS[0].pos;
    hips.position.x = base[0] + swayX + (anim.adjustments.hipsX || 0);
    hips.position.y = base[1] + bobY + (anim.adjustments.hipsY || 0);
    hips.position.z = base[2] + fwd + (anim.adjustments.hipsZ || 0);
    anim.adjustments = {};
  }

  return { anim, setClip, update };
}

// ---------------------------------------------------------------------------
// Procedural sword (dark-steel longsword)
// ---------------------------------------------------------------------------
export function buildSword() {
  const g = new THREE.Group();

  const steel = new THREE.MeshStandardMaterial({ color: 0xb4bcc8, metalness: 0.92, roughness: 0.32 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x6d7480, metalness: 0.9, roughness: 0.42 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0x8a6a2f, metalness: 0.85, roughness: 0.42 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x2b1c10, metalness: 0.1, roughness: 0.85 });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x20304a, emissive: 0x4a7ac0, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.5,
  });

  // blade (points along +Y of the sword group by default)
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.92, 0.016), steel);
  blade.position.y = 0.58;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 4), steel);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 1.12;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.02), steelDark);
  fuller.position.y = 0.58;
  const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.5, 0.005), runeMat);
  runeStrip.position.set(0, 0.62, 0.012);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.05), guardMat);
  guard.position.y = 0.10;
  const guardTip1 = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), guardMat);
  guardTip1.position.set(0.12, 0.10, 0);
  const guardTip2 = guardTip1.clone();
  guardTip2.position.x = -0.12;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.17, 8), gripMat);
  grip.position.y = 0.0;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), guardMat);
  pommel.position.y = -0.10;

  g.add(blade, tip, fuller, runeStrip, guard, guardTip1, guardTip2, grip, pommel);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });

  // Orientation: grip at origin, blade up (+Y). Attach so it sits in the hand.
  return g;
}

// ---------------------------------------------------------------------------
// Procedural round shield (left hand)
// ---------------------------------------------------------------------------
let _shieldMats = null;
export function buildShield() {
  if (!_shieldMats) {
    _shieldMats = {
      wood: new THREE.MeshStandardMaterial({ color: 0x4a3320, metalness: 0.14, roughness: 0.8 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x2e1e0e, metalness: 0.1, roughness: 0.88 }),
      rim: new THREE.MeshStandardMaterial({ color: 0x828894, metalness: 0.86, roughness: 0.4 }),
      boss: new THREE.MeshStandardMaterial({ color: 0x9aa2b0, metalness: 0.92, roughness: 0.3 }),
      rune: new THREE.MeshStandardMaterial({ color: 0x1e2c44, emissive: 0x3f6fb8, emissiveIntensity: 1.0, metalness: 0.4, roughness: 0.5 }),
    };
  }
  const g = new THREE.Group();
  // disc faces +Z of its own group
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.034, 26), _shieldMats.wood);
  disc.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.026, 10, 30), _shieldMats.rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.013, 8, 26), _shieldMats.woodDark);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), _shieldMats.boss);
  boss.position.z = 0.022; boss.scale.z = 0.5;
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.011, 8, 26), _shieldMats.rune);
  runeRing.position.z = 0.026;
  // spokes
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.012), _shieldMats.woodDark);
    sp.rotation.z = (i * Math.PI) / 4;
    sp.position.z = 0.012;
    g.add(sp);
  }
  g.add(disc, rim, inner, boss, runeRing);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Attach shield to the L hand bone; disc faces character-forward (+Z).
 *  Pushed forward of the forearm so it reads as a strapped shield instead of
 *  clipping through the arm; slight inward cant like a real battle strap. */
export function attachShield(rig, shield) {
  const hand = rig.bones.get('handL');
  shield.position.set(0.02, 0.055, 0.10);
  shield.rotation.set(0.10, -0.12, 0.10);
  shield.scale.setScalar(0.94);
  hand.add(shield);
  return shield;
}

/** Shield boss (center) world position — for bash fx / trail target. */
export function shieldCenterWorld(shield, out = new THREE.Vector3()) {
  out.set(0, 0, 0.05);
  return shield.localToWorld(out);
}

/** Attach sword to the R hand bone; tune per model facing.
 * Bind hand axes = character axes (+Z forward). Blade +Y tilts forward-up so
 * the guard pose carries the blade angled ahead of the hip. */
export function attachSword(rig, sword) {
  const hand = rig.bones.get('handR');
  sword.position.set(0.02, -0.04, 0.055);
  sword.rotation.set(0.55, 0, -0.15);
  hand.add(sword);
  return sword;
}

/** Sword tip world position helper (for trails & hit fx). */
export function swordTipWorld(sword, out = new THREE.Vector3()) {
  out.set(0, 1.12, 0); // tip in sword-local
  return sword.localToWorld(out);
}

export function swordMidWorld(sword, out = new THREE.Vector3()) {
  out.set(0, 0.6, 0);
  return sword.localToWorld(out);
}

// ---------------------------------------------------------------------------
// Procedural sword lag / follow-through (overlapping action).
// The blade trails behind the hand's angular motion and settles with a soft
// overshoot — this is what gives metal its "heavy" feel. Spring-damped,
// frame-rate independent, clamped against teleports.
// ---------------------------------------------------------------------------
export function createSwordLag(sword, { engage = 26, settle = 6.5, strength = 0.5 } = {}) {
  const baseQ = sword.quaternion.clone();
  const lagQ = new THREE.Quaternion();
  const prevHandW = new THREE.Quaternion();
  const curHandW = new THREE.Quaternion();
  const deltaQ = new THREE.Quaternion();
  const eQ = new THREE.Quaternion();
  const invCur = new THREE.Quaternion();
  const AXIS = new THREE.Vector3();
  let havePrev = false;

  return {
    reset() { havePrev = false; lagQ.identity(); },
    update(dt, handBone) {
      handBone.getWorldQuaternion(curHandW);
      if (!havePrev) { prevHandW.copy(curHandW); havePrev = true; }
      // world-space rotation the hand applied this frame: delta = cur * prev^-1
      deltaQ.copy(curHandW).multiply(_q.copy(prevHandW).invert());
      prevHandW.copy(curHandW);

      let w = THREE.MathUtils.clamp(deltaQ.w, -1, 1);
      let ang = 2 * Math.acos(w);
      if (ang > 1.0) ang = 1.0; // clamp teleports / blend snaps
      const k = ang > 1e-4 ? engage : settle; // fast engage, slow settle (follow-through)
      if (ang > 1e-4) {
        const s = Math.sqrt(Math.max(1e-9, 1 - w * w));
        AXIS.set(deltaQ.x / s, deltaQ.y / s, deltaQ.z / s);
        eQ.setFromAxisAngle(AXIS, -ang * strength); // trail behind, partial
      } else {
        eQ.set(0, 0, 0, 1);
      }
      lagQ.slerp(eQ, 1 - Math.exp(-k * dt));

      // to hand-local: L' = cur^-1 * lag * cur * base
      invCur.copy(curHandW).invert();
      sword.quaternion.copy(invCur).multiply(lagQ).multiply(curHandW).multiply(baseQ);
    },
  };
}

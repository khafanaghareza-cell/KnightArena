// enemies.js — «برادرت» (Your Brother): the single strong boss of the story.
// A wounded soldier fights himself inside his unconscious; the enemy wears
// his own face. Before the awakening he can NEVER fall — every "kill" makes
// him rise again with a speed/HP/damage boost (reviveCount). After the
// awakening, phase-2 death is the real victory. He also carries a rifle for
// the «خسته شو حاجی» taunt execution.
import * as THREE from 'three';
import { Fighter } from './fighters.js';
import { ARENA_RADIUS } from './arena.js';
import { toFa } from './fx.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

let BOSS_MATERIAL = null;
function getBossMaterial(prepared) {
  if (!BOSS_MATERIAL) {
    BOSS_MATERIAL = prepared.baseMaterial.clone();
    BOSS_MATERIAL.color.setRGB(0.5, 0.4, 0.44);
    BOSS_MATERIAL.roughness = 0.74;
    BOSS_MATERIAL.metalness = 0.5;
  }
  return BOSS_MATERIAL;
}

let EYE_GEO = null;
let EYE_MAT = null;

// ---------------------------------------------------------------- rifle
function buildRifle() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c2f34, metalness: 0.85, roughness: 0.42 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, metalness: 0.5, roughness: 0.66 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2a18, metalness: 0.1, roughness: 0.8 });
  // barrel points +Z of the rifle group
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.78, 8), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.42);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.085, 0.5), dark);
  body.position.set(0, 0.0, 0.02);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.10, 0.3), wood);
  stock.position.set(0, -0.015, -0.3);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.07), metal);
  mag.position.set(0, -0.1, 0.1);
  mag.rotation.x = -0.25;
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.1), metal);
  sight.position.set(0, 0.06, 0.14);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 8), dark);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.02, 0.82);
  g.add(barrel, body, stock, mag, sight, muzzle);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ===========================================================================
// Shade — wave-mode enemy. A hollow echo of the brother: same body, colder
// material, golden/red eyes. Comes in normal and elite (every 5th wave).
// ===========================================================================
let SHADE_SHARED = null;
function shadeMats(prepared, elite) {
  const base = prepared.baseMaterial.clone();
  if (elite) {
    base.color = new THREE.Color(0x4a2830);
    base.emissive = new THREE.Color(0x5a0a12);
    base.emissiveIntensity = 0.45;
    base.metalness = 0.75;
    base.roughness = 0.48;
  } else {
    base.color = new THREE.Color(0x3c4658);
    base.emissive = new THREE.Color(0x14204a);
    base.emissiveIntensity = 0.32;
    base.metalness = 0.72;
    base.roughness = 0.55;
  }
  return base;
}

export class Shade extends Fighter {
  constructor(scene, prepared, game, opts = {}) {
    super(scene, prepared, shadeMats(prepared, !!opts.elite));
    this.game = game;
    this.audio = game.audio;
    this.isShade = true;
    this.isElite = !!opts.elite;
    this.name = opts.elite ? 'سایهٔ برادر' : 'سایه';
    this.maxHp = opts.hp || 70;
    this.hp = this.maxHp;
    this.damage = opts.damage || 9;
    this.baseSpeed = opts.speed || 2.7;
    this.speed = this.baseSpeed;
    this.state = 'spawning';
    this.stateT = 0;
    this.struck = false;
    this.recoverT = 0;
    this.deathT = 0;
    this.removeMe = false;
    this.knock = new THREE.Vector3();
    this.flinchT = 0;
    this.attackClip = null;

    this.scaleBody(opts.scale || (opts.elite ? 1.28 : 1));
    this.hitRadius = (opts.elite ? 0.62 : 0.44);

    // glowing eyes
    const eyeColor = opts.elite ? 0xff2a10 : 0xffb347;
    this.eyes = [];
    if (!SHADE_SHARED) {
      SHADE_SHARED = { geo: new THREE.SphereGeometry(0.023, 8, 8) };
    }
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(
        SHADE_SHARED.geo,
        new THREE.MeshStandardMaterial({
          color: 0x100604, emissive: eyeColor, emissiveIntensity: opts.elite ? 3.4 : 2.1,
        })
      );
      eye.position.set(sx * 0.052, 0.055, game.eyeZ);
      this.bodyParts.bones.get('head').add(eye);
      this.eyes.push(eye);
    }

    // elite horns for silhouette
    if (opts.elite) {
      const hornMat = new THREE.MeshStandardMaterial({ color: 0x201014, metalness: 0.5, roughness: 0.6 });
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 5), hornMat);
        horn.position.set(sx * 0.075, 0.17, -0.015);
        horn.rotation.set(-0.35, 0, sx * 0.5);
        this.bodyParts.bones.get('head').add(horn);
      }
    }

    const spawn = opts.spawnPos || { x: 0, z: -8 };
    this.root.position.set(spawn.x, -1.75, spawn.z);
    this.spawnTargetY = 0;
    this.faceTowards(game.playerPos.x, game.playerPos.z, 99, 0.016);
    this.play('idle', { fade: 0 });
    game.fx.spawnFx(new THREE.Vector3(spawn.x, 0.1, spawn.z));
  }

  scaleBody(s) {
    this.root.scale.setScalar(s);
    this.hitRadius = 0.44 * s;
  }

  takeDamage(dmg, sourcePos) {
    if (this.dead || this.state === 'spawning') return false;
    this.hp -= dmg;
    const away = _v1.set(this.pos.x - sourcePos.x, 0, this.pos.z - sourcePos.z).normalize();
    this.knock.addScaledVector(away, dmg >= 30 ? 3.2 : 1.6);
    this.flinchT = 0.2;
    if (dmg >= 28 && this.state === 'attack') this.stagger(0.5);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
    return true;
  }

  stagger(dur = 0.8) {
    if (this.dead) return;
    this.state = 'stagger';
    this.stateT = 0;
    this.staggerDur = dur;
    this.play('stagger', { fade: 16 });
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dead';
    this.deathT = 0;
    this.play('death', { fade: 14 });
    this.audio.death();
    this.audio.shockwave(this.isElite ? 0.55 : 0.25);
    this.swordLag.reset();
    this.shieldLag.reset();
    this.game.fx.deathFx(this.pos.clone().add(new THREE.Vector3(0, 1.0, 0)));
    this.game.fx.shake.add(this.isElite ? 0.9 : 0.25);
    if (this.game.waves) this.game.waves.onKill(this);
  }

  doStrike() {
    const player = this.game.player;
    if (player.dead) return;
    const toP = _v2.set(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const dist = toP.length();
    toP.normalize();
    const facing = _v3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (dist > 2.15 + player.hitRadius) return;
    if (facing.dot(toP) < Math.cos(1.0)) return;
    const result = player.takeHit(this.damage, this.pos);
    if (result === 'parried') {
      this.stagger(1.1);
      this.game.onParry(this);
    } else if (result === 'blocked') {
      this.game.fx.sparks.burst(
        this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(toP, 0.8),
        8, 2.0, 0xffd090
      );
    }
  }

  update(dt) {
    this.stateT += dt;
    const game = this.game;
    const player = game.player;

    if (this.dead) {
      this.deathT += dt;
      const e = Math.min(1, this.deathT * 2.4);
      this.body.rotation.x = -Math.PI / 2 * (1 - Math.pow(1 - e, 3));
      if (this.deathT > 1.7) this.root.position.y -= dt * 0.7;
      this.vel.multiplyScalar(1 - 5 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      if (this.deathT > 3.4 && !this.removeMe) {
        this.removeMe = true;
        game.removeEnemy(this);
      }
      return;
    }

    if (this.state === 'spawning') {
      const u = Math.min(1, this.stateT / 0.85);
      this.root.position.y = -1.75 * (1 - u * u);
      if (u >= 1) {
        this.root.position.y = 0;
        this.state = 'chase';
        this.stateT = 0;
        this.game.fx.dust.puff(this.pos, 10);
        if (this.isElite) {
          this.audio.bossRoar();
          this.game.fx.shake.add(0.7);
          this.game.fx.shockwaveRing(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)));
        }
      }
      this.updateRig(dt);
      return;
    }

    if (this.knock.lengthSq() > 0.01) {
      this.pos.x += this.knock.x * dt * 2.6;
      this.pos.z += this.knock.z * dt * 2.6;
      this.knock.multiplyScalar(1 - 6 * dt);
    }

    if (this.flinchT > 0) this.flinchT -= dt;

    if (this.state === 'stagger') {
      if (this.stateT > this.staggerDur) {
        this.state = 'chase';
        this.stateT = 0;
        this.play('idle', { fade: 12 });
      }
      this.vel.multiplyScalar(1 - 6 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    if (this.state === 'recover') {
      this.recoverT -= dt;
      if (this.recoverT <= 0) {
        this.state = 'chase';
        this.stateT = 0;
      }
      this.vel.multiplyScalar(1 - 8 * dt);
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    const toP = _v1.set(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const dist = toP.length();
    toP.normalize();

    if (this.state !== 'attack') this.faceTowards(player.pos.x, player.pos.z, 7, dt);

    if (this.state === 'attack') {
      const t = this.clipTime();
      if (!this.struck && t >= (this.attackClip === 'eAttack' ? 0.58 : 0.66)) {
        this.struck = true;
        this.doStrike();
      }
      if (this.clipDone()) {
        this.state = 'recover';
        this.stateT = 0;
        this.recoverT = this.isElite ? 0.4 : 0.62;
        this.play('idle', { fade: 12 });
      }
      this.vel.multiplyScalar(1 - 8 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    // separation so shades don't stack into one body
    for (const other of game.enemies) {
      if (other === this || other.dead) continue;
      const dx = this.pos.x - other.pos.x;
      const dz = this.pos.z - other.pos.z;
      const d2 = dx * dx + dz * dz;
      const min = (this.hitRadius + other.hitRadius) * 1.6;
      if (d2 > 1e-5 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        this.pos.x += dx * push * 0.5;
        this.pos.z += dz * push * 0.5;
      }
    }

    // chase
    const desired = this.isElite ? 1.9 : 1.55;
    if (dist > desired) {
      const spd = this.speed * (this.flinchT > 0 ? 0.4 : 1);
      this.pos.x += toP.x * spd * dt;
      this.pos.z += toP.z * spd * dt;
      const clip = spd > 3.2 ? 'run' : 'walk';
      if (this.attackClip !== clip) {
        this.attackClip = clip;
        this.play(clip, { fade: 12 });
      }
      this.rigCtl.anim.speed = THREE.MathUtils.clamp(spd / 2.9, 0.6, 1.45);
    } else {
      if (this.attackClip !== 'idle') {
        this.attackClip = 'idle';
        this.play('idle', { fade: 12 });
        this.rigCtl.anim.speed = 1;
      }
      const facing = _v3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (!player.dead && facing.dot(toP) > 0.25) {
        this.state = 'attack';
        this.stateT = 0;
        this.struck = false;
        this.attackClip = Math.random() < 0.5 ? 'eAttack' : 'eAttack2';
        this.play(this.attackClip, { fade: 16, restart: true });
        this.setEyeIntensity?.(6);
        this.audio.telegraphCue();
        this.updateRig(dt);
        return;
      }
    }

    this.clampToArena();
    this.updateRig(dt);
  }

  clampToArena() {
    const max = ARENA_RADIUS - 0.45;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > max && r > 1e-5) {
      this.pos.x = (this.pos.x / r) * max;
      this.pos.z = (this.pos.z / r) * max;
    }
    this.root.position.x = this.pos.x;
    this.root.position.z = this.pos.z;
  }

  setEyeIntensity(v) {
    for (const e of this.eyes) e.material.emissiveIntensity = v;
  }

  dispose() {
    for (const e of this.eyes) {
      this.bodyParts.bones.get('head').remove(e);
      e.material.dispose();
    }
    this.eyes.length = 0;
    // sword/materials are per-instance; dispose their GPU resources
    this.sword.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
  }
}

export class BrotherBoss extends Fighter {
  constructor(scene, prepared, game, opts = {}) {
    super(scene, prepared, getBossMaterial(prepared));
    this.game = game;
    this.audio = game.audio;
    this.isBrother = true;
    this.name = 'برادرت';

    // --- difficulty story-tuned ---
    this.phase = 1;
    this.maxHp = opts.maxHp || 520;
    this.hp = this.maxHp;
    this.phase2Hp = opts.phase2Hp || 420;
    this.baseSpeed = opts.speed || 3.3;
    this.speed = this.baseSpeed;
    this.baseDamage = opts.damage || 26;
    this.damage = this.baseDamage;
    this.hitRadius = 0.5;
    this.scaleBody(1.08);

    // story guard: pre-awakening he refuses to fall — every "kill" is a
    // revive with a speed/HP/damage boost instead of a death.
    this.storyGuard = !!opts.storyGuard;
    this.reviveCount = 0;
    this.kneelOutcome = null; // 'revive' | 'phase2'

    // the rifle (taunt execution) — hidden until the «خسته شو حاجی» moment
    this.rifle = buildRifle();
    this.rifle.visible = false;
    this.bodyParts.bones.get('handR').add(this.rifle);
    this.rifle.position.set(0, 0.02, 0.16);
    this.rifle.rotation.set(Math.PI / 2 + 0.12, 0, 0); // blade-up hand -> barrel forward
    this.tauntUsed = false;
    this.tauntPhase = 0;

    this.state = 'spawning';
    this.stateT = 0;
    this.struck = false;
    this.orbitDir = Math.random() < 0.5 ? 1 : -1;
    this.recoverT = 0;
    this.comboPlanned = false;
    this.refuseCount = 0;

    // glowing eyes (red — brighter in phase 2)
    if (!EYE_GEO) {
      EYE_GEO = new THREE.SphereGeometry(0.024, 8, 8);
      EYE_MAT = new THREE.MeshStandardMaterial({
        color: 0x330000, emissive: 0xff1a0d, emissiveIntensity: 2.2,
      });
    }
    this.eyes = [];
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(EYE_GEO, EYE_MAT.clone());
      eye.position.set(sx * 0.052, 0.055, game.eyeZ);
      this.bodyParts.bones.get('head').add(eye);
      this.eyes.push(eye);
    }

    this.play('idle', { fade: 0 });
    this.root.position.set(game.spawnPoint.x, 0, game.spawnPoint.z);
    this.faceTowards(game.playerPos.x, game.playerPos.z, 99, 0.016);
    game.fx.spawnFx(this.root.position);
  }

  scaleBody(s) {
    this.root.scale.setScalar(s);
    this.hitRadius = 0.5 * s;
  }

  setEyeIntensity(v) {
    for (const e of this.eyes) e.material.emissiveIntensity = v;
  }

  takeDamage(dmg, sourcePos) {
    if (this.dead || this.state === 'kneel' || this.state === 'rise') return false;
    if (this.state === 'taunt' || this.state === 'drawGun' || this.state === 'aiming' || this.state === 'firing') return false;
    this.hp -= dmg;
    this.lastAggro = this.game.elapsed;

    // STORY GUARD: before the awakening, the brother refuses to fall ONCE,
    // then every depletion becomes a boosted revive instead of a death.
    if (this.storyGuard && this.hp <= this.maxHp * 0.15 && this.refuseCount < 1) {
      this.refuseCount++;
      this.hp = Math.round(this.maxHp * 0.3);
      this.stagger(1.6);
      this.audio.bossRoar();
      this.game.fx.shake.add(0.9);
      this.game.onBrotherRefuses();
      return false;
    }

    if (this.hp <= 0) {
      this.hp = 0;
      if (this.storyGuard) {
        this.enterKneel('revive'); // pre-awakening: he always rises again
      } else if (this.phase === 2) {
        this.die(); // the brother truly falls only in the awakened fight
      } else {
        this.enterKneel('phase2'); // awakened phase 1 -> the true phase 2
      }
      return false;
    }

    // knockback
    const away = _v1.set(this.pos.x - sourcePos.x, 0, this.pos.z - sourcePos.z).normalize();
    this.knock = this.knock || new THREE.Vector3();
    this.knock.addScaledVector(away, 2.2);

    // heavy hits interrupt windup
    const heavy = dmg >= 36;
    if (heavy && this.state === 'attack') {
      this.stagger(0.85);
    } else if (this.state !== 'attack' || heavy) {
      this.flinchT = 0.22;
    }
    return false;
  }

  enterKneel(outcome = 'phase2') {
    this.state = 'kneel';
    this.stateT = 0;
    this.kneelOutcome = outcome;
    this.hasToken = false;
    this.struck = false;
    this.play('bossKneel', { fade: 14 });
    this.swordLag.reset();
    this.audio.shockwave(0.4);
    this.game.fx.shake.add(0.7);
  }

  /** pre-awakening: rises from the kneel with a speed/HP/damage boost */
  doRevive() {
    this.reviveCount++;
    this.maxHp = Math.round(this.maxHp * 1.14);           // HP boost
    this.hp = this.maxHp;
    this.phase2Hp = this.maxHp;
    this.speed = Math.min(5.2, this.baseSpeed * (1 + 0.11 * this.reviveCount)); // speed boost
    this.damage = Math.round(this.baseDamage * (1 + 0.08 * this.reviveCount));
    this.setEyeIntensity(4.8 + this.reviveCount * 0.7);
    BOSS_MATERIAL.emissive = new THREE.Color(0x550000);
    BOSS_MATERIAL.emissiveIntensity = 0.18 + Math.min(0.5, this.reviveCount * 0.12);
    this.state = 'rise';
    this.stateT = 0;
    this.phase = 1;
    this.play('bossRoar', { fade: 10, restart: true });
    this.audio.bossRoar();
    this.game.fx.shockwaveRing(this.pos.clone().add(new THREE.Vector3(0, 0.15, 0)));
    this.game.fx.shake.add(1.0);
    this.game.onBrotherRevive(this);
  }

  risePhase2() {
    this.phase = 2;
    this.hp = this.phase2Hp;
    this.maxHp = this.phase2Hp;
    this.speed = this.baseSpeed * 1.28;
    this.damage = Math.round(this.baseDamage * 1.22);
    this.setEyeIntensity(4.5);
    // crimson tint
    BOSS_MATERIAL.emissive = new THREE.Color(0x550000);
    BOSS_MATERIAL.emissiveIntensity = 0.35;
    this.state = 'rise';
    this.stateT = 0;
    this.play('bossRoar', { fade: 10, restart: true });
    this.audio.bossRoar();
    this.game.fx.shockwaveRing(this.pos.clone().add(new THREE.Vector3(0, 0.15, 0)));
    this.game.fx.shake.add(1.0);
    this.game.onBrotherPhase2();
  }

  stagger(dur = 1.1) {
    if (this.dead || this.state === 'kneel' || this.state === 'rise') return;
    if (this.state === 'taunt' || this.state === 'drawGun' || this.state === 'aiming' || this.state === 'firing') return;
    this.state = 'stagger';
    this.stateT = dur;
    this.hasToken = false;
    this.struck = false;
    this.play('stagger', { fade: 20 });
  }

  die() {
    this.dead = true;
    this.state = 'dead';
    this.hasToken = false;
    this.deathT = 0;
    this.rifle.visible = false;
    this.play('death', { fade: 12 });
    this.audio.death();
    this.audio.shockwave(0.6);
    this.swordLag.reset();
    this.game.fx.deathFx(this.pos.clone().add(new THREE.Vector3(0, 1.0, 0)));
    this.game.fx.shake.add(1.0);
  }

  // =====================================================================
  // «خسته شو حاجی» — taunt + rifle headshot execution (the kill-cam)
  // =====================================================================
  triggerTauntKill() {
    if (this.dead || this.tauntUsed) return false;
    const p = this.game.player;
    if (!p || p.dead) return false;
    this.tauntUsed = true;
    this.state = 'taunt';
    this.stateT = 0;
    this.hasToken = false;
    this.struck = false;
    this.vel.set(0, 0, 0);
    this.currentMoveClip = null;
    this.faceTowards(p.pos.x, p.pos.z, 99, 0.016);
    this.game.onTauntStart(this);
    return true;
  }

  _muzzleWorld(out = new THREE.Vector3()) {
    out.set(0, 0.02, 0.86);
    return this.rifle.localToWorld(out);
  }

  _updateTaunt(dt) {
    const game = this.game;
    const player = game.player;
    this.vel.multiplyScalar(1 - 8 * dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    if (this.state === 'taunt') {
      this.faceTowards(player.pos.x, player.pos.z, 14, dt);
      if (this.stateT > 1.15) {
        this.state = 'drawGun';
        this.stateT = 0;
        this.play('drawGun', { fade: 16, restart: true });
        this.rifle.visible = true;
        this.audio.gunDraw();
        game.onTauntDraw(this);
      }
    } else if (this.state === 'drawGun') {
      this.faceTowards(player.pos.x, player.pos.z, 10, dt);
      if (this.stateT > 0.62) {
        this.state = 'aiming';
        this.stateT = 0;
        this.play('aim', { fade: 14, restart: true });
        game.onTauntAim(this);
      }
    } else if (this.state === 'aiming') {
      this.faceTowards(player.pos.x, player.pos.z, 12, dt);
      if (player.dead) { // abort if the player dropped for any reason
        this.state = 'recover'; this.stateT = 0; this.recoverT = 0.6;
        this.rifle.visible = false;
        game.onTauntEnd(this);
        return;
      }
      if (this.stateT > 1.5) {
        this.state = 'firing';
        this.stateT = 0;
        this.play('shoot', { fade: 2, restart: true });
        const mz = this._muzzleWorld();
        game.fx.flashAt(mz, 0xffd080, 60);
        game.fx.sparks.burst(mz, 14, 5.5, 0xffe0a0);
        this.audio.gunshot();
        this.game.fx.slowmo(0.7);
        this.game.fx.shake.add(1.0);
        player.executedDeath(this.pos);
        game.onTauntFire(this, mz);
      }
    } else if (this.state === 'firing') {
      this.faceTowards(player.pos.x, player.pos.z, 6, dt);
      if (this.stateT > 0.85) {
        this.rifle.visible = false; // tosses the rifle away
        this.audio.spawnWhoosh();
        this.state = 'recover';
        this.stateT = 0;
        this.recoverT = 1.1;
        game.onTauntEnd(this);
      }
    }
    this.updateRig(dt);
    this.clampToArena();
  }

  pickAttack(dist) {
    // readable telegraphs; sweep from slightly farther, chop up close
    if (dist < 1.8) return Math.random() < 0.62 ? 'chop' : 'sweep';
    if (dist < 3.0) return Math.random() < 0.5 ? 'sweep' : 'chop';
    return 'dash';
  }

  startAttack(move) {
    this.state = 'attack';
    this.stateT = 0;
    this.struck = false;
    this.comboPlanned = this.phase === 2 && Math.random() < 0.38 && move === 'chop';
    this.attackMove = move;
    if (move === 'dash') {
      this.state = 'dash';
      this.stateT = 0;
      this.play('run', { fade: 14 });
      this.rigCtl.anim.speed = 1.3;
    } else {
      this.play(move === 'chop' ? 'eAttack' : 'eAttack2', { fade: 18, restart: true });
      this.rigCtl.anim.speed = 1;
      this.setEyeIntensity(this.phase === 2 ? 6.5 : 5.2); // telegraph flash
      this.audio.telegraphCue();
    }
    this.faceTowards(this.game.playerPos.x, this.game.playerPos.z, 12, 0.016);
  }

  endAttack() {
    this.setEyeIntensity(this.phase === 2 ? 4.5 : 2.2);
    this.state = 'recover';
    this.stateT = 0;
    this.recoverT = this.phase === 2 ? 0.45 : 0.75;
    this.play('idle', { fade: 14 });
  }

  doStrike(dmg, reach, arc) {
    const player = this.game.player;
    if (player.dead) return;
    const toP = _v3.set(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const dist = toP.length();
    toP.normalize();
    const facing = _v2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (dist > reach + player.hitRadius) return;
    if (facing.dot(toP) < Math.cos(arc)) return;
    const result = player.takeHit(dmg, this.pos);
    if (result === 'parried') {
      this.stagger(1.6);
      this.game.onParry(this);
      this.setEyeIntensity(this.phase === 2 ? 4.5 : 2.2);
    } else if (result === 'blocked') {
      this.game.fx.sparks.burst(
        this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(toP, 0.8),
        10, 2.2, 0xffd090
      );
    }
  }

  update(dt) {
    this.stateT += dt;
    const game = this.game;
    const player = game.player;

    if (this.dead) {
      this.deathT += dt;
      const e = Math.min(1, this.deathT * 2.0);
      const ease = 1 - Math.pow(1 - e, 3);
      this.body.rotation.x = -Math.PI / 2 * ease;
      if (this.deathT > 2.6) {
        const f = Math.min(1, (this.deathT - 2.6) / 1.8);
        this.root.position.y = -f * 1.1;
      }
      this.vel.multiplyScalar(1 - 5 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      return;
    }

    if (this.state === 'spawning') {
      if (this.stateT > 0.6) {
        this.state = 'chase';
        this.stateT = 0;
      }
      this.updateRig(dt);
      return;
    }

    // scripted rifle execution sequence
    if (this.state === 'taunt' || this.state === 'drawGun' || this.state === 'aiming' || this.state === 'firing') {
      this._updateTaunt(dt);
      return;
    }

    if (this.state === 'kneel') {
      // kneel for 2.4s -> boosted revive (pre-awakening) or phase-2 rise
      if (this.stateT > 2.4) {
        if (this.kneelOutcome === 'revive') this.doRevive();
        else this.risePhase2();
      }
      this.vel.multiplyScalar(1 - 6 * dt);
      this.updateRig(dt);
      return;
    }
    if (this.state === 'rise') {
      if (this.clipDone() || this.stateT > 1.8) {
        this.state = 'chase';
        this.stateT = 0;
        this.play('idle', { fade: 12 });
      }
      this.updateRig(dt);
      return;
    }

    // knockback decay
    if (this.knock && this.knock.lengthSq() > 0.01) {
      this.pos.x += this.knock.x * dt * 3;
      this.pos.z += this.knock.z * dt * 3;
      this.knock.multiplyScalar(1 - 6 * dt);
    }

    if (this.state === 'stagger') {
      if (this.clipDone() || this.stateT > 1.7) {
        this.state = 'chase';
        this.stateT = 0;
        this.play('idle', { fade: 12 });
      }
      this.vel.multiplyScalar(1 - 6 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    if (this.state === 'recover') {
      this.recoverT -= dt;
      if (this.recoverT <= 0) {
        this.state = 'chase';
        this.stateT = 0;
      }
      this.vel.multiplyScalar(1 - 8 * dt);
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    const toP = _v1.set(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const dist = toP.length();
    toP.normalize();

    // face the player unless mid-attack
    if (this.state !== 'attack') {
      this.faceTowards(player.pos.x, player.pos.z, 8, dt);
    }

    if (this.state === 'attack') {
      const t = this.clipTime();
      const move = this.attackMove;
      if (move === 'chop' && !this.struck && t >= 0.55) {
        this.struck = true;
        this.doStrike(this.damage, 2.35, 0.85);
        if (this.comboPlanned) {
          // phase 2: quick follow-up swing
          this.comboPlanned = false;
          this.play('eAttack2', { fade: 12, restart: true });
          this.struck = false;
          this.setEyeIntensity(5.5);
          this.audio.telegraphCue();
        }
      } else if (move === 'sweep' && !this.struck && t >= 0.62) {
        this.struck = true;
        this.doStrike(Math.round(this.damage * 1.2), 2.75, 1.35);
      }
      if (this.clipDone()) {
        if (!this.struck && this.attackMove === 'chop') { /* whiffed before striking */ }
        this.endAttack();
      }
      this.vel.multiplyScalar(1 - 8 * dt);
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    if (this.state === 'dash') {
      // closing lunge, then chop
      if (this.stateT < 0.42) {
        const dash = 8.2;
        this.vel.set(toP.x * dash, 0, toP.z * dash);
      } else {
        this.vel.set(0, 0, 0);
        this.startAttack('chop');
        this.updateRig(dt);
        return;
      }
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    // flinch overlay
    if (this.flinchT > 0) {
      this.flinchT -= dt;
      this.rigCtl.anim.adjustments.chest = [-10, 0, 0];
      this.rigCtl.anim.adjustments.head = [-8, 0, 0];
    }

    // chase / circle AI
    if (this.state === 'chase') {
      const desired = 1.75;
      if (dist > desired) {
        const spd = this.speed * (this.flinchT > 0 ? 0.35 : 1);
        const move = _v2.copy(toP).multiplyScalar(spd * dt);
        this.pos.x += move.x;
        this.pos.z += move.z;
        const clip = spd > 3.1 ? 'run' : 'walk';
        if (this.currentMoveClip !== clip) {
          this.currentMoveClip = clip;
          this.play(clip, { fade: 14 });
        }
        this.rigCtl.anim.speed = THREE.MathUtils.clamp(spd / 2.9, 0.55, 1.4);
        // occasionally dash-attack from mid range
        if (dist > 3.2 && dist < 5.5 && Math.random() < dt * 0.9) {
          this.startAttack('dash');
          this.updateRig(dt);
          return;
        }
      } else {
        if (this.currentMoveClip !== 'idle') {
          this.currentMoveClip = 'idle';
          this.play('idle', { fade: 12 });
          this.rigCtl.anim.speed = 1;
        }
        // orbit slowly while winding up
        const tangent = _v2.set(-toP.z * this.orbitDir, 0, toP.x * this.orbitDir);
        this.pos.x += tangent.x * this.speed * 0.35 * dt;
        this.pos.z += tangent.z * this.speed * 0.35 * dt;
        if (dist < 2.15 && !player.dead) {
          // only commit to a strike when actually facing the target —
          // otherwise keep turning (prevents whiffs after sidesteps)
          const facing = _v3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          if (facing.dot(toP) > 0.3) {
            this.startAttack(this.pickAttack(dist));
            this.updateRig(dt);
            return;
          }
        }
      }
    }

    this.clampToArena();
    this.updateRig(dt);
  }

  clampToArena() {
    const r = Math.hypot(this.pos.x, this.pos.z);
    const max = ARENA_RADIUS - 0.45;
    if (r > max) {
      this.pos.x *= max / r;
      this.pos.z *= max / r;
    }
  }
}

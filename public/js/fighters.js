// fighters.js — Fighter base (dual-wield wiring) + Player controller (4-hit combo).
import * as THREE from 'three';
import { CLIPS, clipDuration } from './clips.js';
import {
  buildSword, attachSword,
  buildShield, attachShield, shieldCenterWorld,
  makeKnightRig, createKnightBody, createSwordLag,
} from './rig.js';
import {
  WEAPONS, getWeapon, buildWeaponModel, attachWeaponModel,
  weaponTipWorld, weaponMidWorld,
} from './weapons.js';
import { ARENA_RADIUS } from './arena.js';
import { toFa } from './fx.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

export const MODEL_PIVOT = 0.95;

export class Fighter {
  constructor(scene, prepared, material) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.body.position.y = MODEL_PIVOT;
    this.holder = new THREE.Group();
    this.holder.position.y = -MODEL_PIVOT;
    this.root.add(this.body);
    this.body.add(this.holder);

    this.bodyParts = createKnightBody(prepared, material);
    this.mesh = this.bodyParts.mesh;
    this.holder.add(this.mesh);
    scene.add(this.root);

    this.rigCtl = makeKnightRig(this.bodyParts);
    // dual-wield: sword RIGHT hand, shield LEFT hand (both procedural, both
    // visible — the knight GLB has no sculpted shield, we verified the mesh).
    this.sword = buildSword();
    attachSword(this.bodyParts, this.sword);
    this.swordLag = createSwordLag(this.sword, { engage: 26, settle: 6.5, strength: 0.5 });
    this.shield = buildShield();
    attachShield(this.bodyParts, this.shield);
    this.shield.visible = true;
    this.shieldLag = createSwordLag(this.shield, { engage: 13, settle: 4.2, strength: 0.3 });

    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.dead = false;
    this.scene = scene;
    this.hitRadius = 0.45;

    // procedural secondary-motion state
    this._prevYaw = 0;
    this._headLag = 0;  // rad — damped spring offset
    this._headV = 0;    // rad/s
    this._breathT = Math.random() * 8; // desync breath between fighters
  }

  get pos() { return this.root.position; }

  play(name, opts = {}) {
    this.rigCtl.setClip(CLIPS[name], opts);
  }

  clipTime() { return this.rigCtl.anim.time; }
  clipDone() { return this.rigCtl.anim.finished; }

  faceTowards(x, z, turnSpeed, dt) {
    const dx = x - this.root.position.x;
    const dz = z - this.root.position.z;
    if (dx * dx + dz * dz < 1e-6) return;
    const target = Math.atan2(dx, dz);
    let d = target - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const maxStep = turnSpeed * dt;
    this.yaw += Math.max(-maxStep, Math.min(maxStep, d));
  }

  faceYaw(targetYaw, turnSpeed, dt) {
    let d = targetYaw - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const maxStep = turnSpeed * dt;
    this.yaw += Math.max(-maxStep, Math.min(maxStep, d));
  }

  updateTransform() {
    this.root.rotation.y = this.yaw;
  }

  updateRig(dt) {
    // never leave the rig clip-less (a clip-less rig holds the bind pose)
    if (!this.rigCtl.anim.clip) this.play('idle', { fade: 8 });
    this.applyProcedural(dt);
    this.rigCtl.update(dt);
    this.swordLag.update(dt, this.bodyParts.bones.get('handR'));
    this.shieldLag.update(dt, this.bodyParts.bones.get('handL'));
    this.updateTransform();
  }

  /** Additive secondary motion on top of whatever clip is playing. */
  applyProcedural(dt) {
    const adj = this.rigCtl.anim.adjustments;

    const sp = Math.hypot(this.vel.x, this.vel.z);
    const lean = Math.min(6, sp * 0.9);

    this._breathT += dt;
    const breath = Math.sin(this._breathT * 1.7) * 0.7 + Math.sin(this._breathT * 0.53) * 0.3;

    let dYaw = this.yaw - this._prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this._prevYaw = this.yaw;
    const stiff = 90, damp = 10;
    const kick = THREE.MathUtils.clamp(-dYaw * 1.2, -0.25, 0.25);
    this._headV += (-stiff * this._headLag - damp * this._headV) * dt + kick;
    this._headLag += this._headV * dt;
    if (this._headLag > 0.35) this._headLag = 0.35;
    else if (this._headLag < -0.35) this._headLag = -0.35;
    const headDeg = this._headLag * 57.29578;

    const head0 = adj.head ? adj.head[0] : 0;
    const head1 = adj.head ? adj.head[1] : 0;
    adj.head = [head0, head1 + headDeg, 0];
    const chest0 = adj.chest ? adj.chest[0] : 0;
    adj.chest = [chest0 + lean + breath, 0, 0];
    const spine0 = adj.spine ? adj.spine[0] : 0;
    adj.spine = [spine0 + breath * 0.45, 0, 0];
  }
}

// ---------------------------------------------------------------------------
// Player — 4-hit combo (weapon dependent): slash/thrust -> alt cut ->
// SHIELD BASH -> weapon finisher. Stats come from weapons.js.
// ---------------------------------------------------------------------------
export class Player extends Fighter {
  constructor(scene, prepared, fx, audio, hooks) {
    super(scene, prepared, prepared.baseMaterial);
    this.fx = fx;
    this.audio = audio;
    this.hooks = hooks; // { onDeath, enemies(), ... }
    this.fx.trail.mat.uniforms.uColor.value.set(WEAPONS.sword.trail);

    this.stamina = 100;
    this.maxStamina = 100;
    this.staminaDelay = 0;
    this.lastHurtTime = -99;
    this.now = 0;

    this.state = 'idle'; // idle | move | attack | dodge | block | blockHit | staggered | dead
    this.attackIndex = 0;
    this.attackT = 0;
    this.attackHitDone = false;
    this.attackBuffered = false;
    this.comboStep = 0;
    this.comboDisplay = 0;
    this.comboTimer = 0;

    this.blocking = false;
    this.blockTime = 0;
    this.parryWindow = 0.26;
    this.staggerT = 0;

    this.dodgeT = -1;
    this.dodgeDur = 0.42;
    this.dodgeDir = new THREE.Vector3();
    this.dodgeIFrames = false;
    this.dodgeCd = 0;

    this.hurtT = 0;
    this.input = { mx: 0, mz: 0, run: false, attack: false, block: false, dodge: false };
    this.externalYaw = 0;
    this._lastStepPh = 0;

    // awakening state (story)
    this.awakened = false;
    this.awakenedMult = 1.6;

    // ---- wave-mode weapon + run upgrades
    this.weaponId = 'sword';
    this.weapon = WEAPONS.sword;
    this.attacks = this.weapon.profiles;
    this.dmgMult = 1;
    this.moveMult = 1;
    this.attackSpeedMult = 1;
    this.staminaRegenMult = 1;
    this.damageTakenMult = 1;
    this.critChance = 0;
    this.lifesteal = 0;

    this.play('idle', { fade: 8 });
  }

  /** Swap the right-hand weapon (wave mode). Keeps the shield. */
  equipWeapon(id) {
    const def = getWeapon(id);
    if (def.id === this.weaponId && this.sword) return;
    if (this.state === 'attack') this.cancelAttack();
    const hand = this.bodyParts.bones.get('handR');
    if (this.sword) hand.remove(this.sword);
    this.weaponId = def.id;
    this.weapon = def;
    this.attacks = def.profiles;
    this.sword = buildWeaponModel(def.id);
    attachWeaponModel(this.bodyParts, this.sword, def.id);
    this.swordLag = createSwordLag(this.sword, {
      engage: 26,
      settle: 6.5,
      strength: def.id === 'axe' || def.id === 'mace' ? 0.62 : 0.5,
    });
    this.swordLag.reset();
    if (this.fx) this.fx.trail.mat.uniforms.uColor.value.set(def.trail);
    if (this.awakened) {
      this.sword.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) o.material.emissiveIntensity = 2.2;
      });
    }
    this.play('idle', { fade: 18 });
  }

  /** Reset all roguelite upgrades (start of a wave run). */
  resetRunStats() {
    this.dmgMult = 1;
    this.moveMult = 1;
    this.attackSpeedMult = 1;
    this.staminaRegenMult = 1;
    this.damageTakenMult = 1;
    this.critChance = 0;
    this.lifesteal = 0;
    this.maxHp = 100;
    this.hp = 100;
    this.maxStamina = 100;
    this.stamina = 100;
  }

  /** Wave-mode upgrade cards. */
  applyUpgrade(id) {
    switch (id) {
      case 'damage': this.dmgMult *= 1.12; break;
      case 'maxhp':
        this.maxHp += 20;
        this.hp = Math.min(this.maxHp, this.hp + 35);
        break;
      case 'speed': this.moveMult = Math.min(1.6, this.moveMult * 1.07); break;
      case 'stamina': this.staminaRegenMult += 0.25; break;
      case 'lifesteal': this.lifesteal = Math.min(0.3, this.lifesteal + 0.05); break;
      case 'atkspeed': this.attackSpeedMult = Math.min(1.55, this.attackSpeedMult * 1.08); break;
      case 'armor': this.damageTakenMult = Math.max(0.5, this.damageTakenMult * 0.92); break;
      case 'crit': this.critChance = Math.min(0.6, this.critChance + 0.1); break;
      default: break;
    }
  }

  get isInvulnerable() {
    return this.dead || this.dodgeIFrames;
  }

  awaken() {
    if (this.awakened) return;
    this.awakened = true;
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    // faint golden glow on the rune strip of the sword + shield ring
    this.sword.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) o.material.emissiveIntensity = 2.2;
    });
    this.shield.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) o.material.emissiveIntensity = 2.4;
    });
  }

  tryBufferAttack() {
    if (this.dead || this.staggerT > 0 || this.dodgeT >= 0) return;
    if (this.state === 'attack') {
      this.attackBuffered = true;
    } else if (this.state !== 'blockHit') {
      this.startAttack(this.comboStep % this.attacks.length);
    }
  }

  startAttack(index) {
    this.state = 'attack';
    this.attackIndex = index;
    this.attackT = 0;
    this.attackHitDone = false;
    this.attackBuffered = false;
    const a = this.attacks[index];
    // play the clip at the speed that makes its visual length match `a.dur`
    const clipDur = clipDuration(CLIPS[a.clip]);
    this.play(a.clip, {
      fade: 20,
      speed: (clipDur / Math.max(0.2, a.dur)) * this.attackSpeedMult,
    });
    this.faceYaw(this.externalYaw + Math.PI, 30, 0.016);
    if (a.kind === 'bash') this.audio.bashShield();
    else this.audio.swing((this.weapon.pitch || 1) * (0.9 + index * 0.09));
  }

  tryDodge() {
    if (this.dead || this.staggerT > 0 || this.dodgeT >= 0) return;
    if (this.stamina < 25) return;
    if (this.state === 'attack' && this.attackT < 0.25) return; // commitment window
    this.stamina -= 25;
    this.staminaDelay = 0.8;
    this.dodgeT = 0;
    this.state = 'dodge';
    const i = this.input;
    if (i.mx !== 0 || i.mz !== 0) {
      this.dodgeDir.set(i.mx, 0, i.mz).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }
    this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.dodgeIFrames = true;
    this.fx.dodgeFx(this.root.position);
    this.audio.dodge();
    this.play('dodge', { fade: 26 });
  }

  takeHit(dmg, sourcePos) {
    // returns: 'parried' | 'blocked' | 'guardbreak' | 'hit' | 'missed'
    if (this.dead) return 'missed';
    if (this.dodgeIFrames) return 'missed';
    dmg = Math.max(1, Math.round(dmg * this.damageTakenMult));

    const toSource = _v1.set(sourcePos.x - this.pos.x, 0, sourcePos.z - this.pos.z).normalize();
    const facing = _v2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const facingDot = facing.dot(toSource);

    if (this.blocking && facingDot > 0.25) {
      if (this.blockTime <= this.parryWindow) {
        // PARRY! (shield catch — crystal clear metallic ping)
        this.fx.parryFx(this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(toSource, 0.9));
        this.audio.parry();
        this.fx.dmg.spawn(this.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), 'پارری!', 'parry');
        return 'parried';
      }
      // normal block — the shield eats most of the blow
      this.stamina -= 16;
      this.staminaDelay = 0.8;
      const blocked = Math.max(1, Math.round(dmg * 0.13));
      this.hp -= blocked;
      this.lastHurtTime = this.now;
      this.audio.block();
      this.fx.sparks.burst(this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(toSource, 0.8), 8, 2.2, 0xbfd0e0);
      this.play('blockHit', { fade: 24 });
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.staggerT = 1.0;
        this.state = 'staggered';
        return 'guardbreak';
      }
      this.state = 'block';
      return 'blocked';
    }

    // clean hit
    this.hp -= dmg;
    this.lastHurtTime = this.now;
    this.hurtT = 0.42;
    this.state = 'staggered';
    this.staggerT = 0.45;
    this.attackBuffered = false;
    this.cancelAttack();
    this.play('hit', { fade: 24 });
    this.audio.hurt();
    this.fx.shake.add(0.55);
    hooks_vignette(this.hooks);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
    return 'hit';
  }

  cancelAttack() {
    if (this.trailActive) {
      this.trailActive = false;
      this.fx.trail.end();
    }
  }

  die() {
    this.dead = true;
    this.state = 'dead';
    this.blocking = false;
    this.cancelAttack();
    this.play('death', { fade: 10 });
    this.audio.death();
    this.swordLag.reset();
    this.shieldLag.reset();
    this.deathFallT = 0;
    if (this.hooks.onDeath) this.hooks.onDeath();
  }

  /** headshot execution death — instant, violent, no gameplay window */
  executedDeath(sourcePos) {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dead';
    this.blocking = false;
    this.staggerT = 0;
    this.dodgeT = -1;
    this.dodgeIFrames = false;
    this.cancelAttack();
    this.hp = 0;
    this.play('exec', { fade: 26 });
    this.audio.death();
    this.audio.shockwave(0.7);
    this.swordLag.reset();
    this.shieldLag.reset();
    this.deathFallT = 0;
    // snap toward the shooter so the fall reads as knocked back
    if (sourcePos) this.faceTowards(sourcePos.x, sourcePos.z, 99, 0.016);
    if (this.hooks.onDeath) this.hooks.onDeath();
  }

  revive() {
    this.dead = false;
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.state = 'idle';
    this.staggerT = 0;
    this.dodgeT = -1;
    this.attackBuffered = false;
    this.comboStep = 0;
    this.comboDisplay = 0;
    this.body.rotation.set(0, 0, 0);
    this.swordLag.reset();
    this.shieldLag.reset();
    this.play('idle', { fade: 12 });
  }

  update(dt) {
    this.now += dt;
    if (this.dead) {
      this.deathFallT = Math.min(1, (this.deathFallT || 0) + dt * 2.4);
      const e = 1 - Math.pow(1 - this.deathFallT, 3);
      this.body.rotation.x = -Math.PI / 2 * e;
      this.vel.multiplyScalar(1 - 6 * dt);
      this.root.position.addScaledVector(this.vel, dt);
      this.updateRig(dt);
      return;
    }

    const i = this.input;
    const canAct = this.staggerT <= 0 && this.dodgeT < 0;

    // ---------- timers
    if (this.staggerT > 0) this.staggerT -= dt;
    if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else this.stamina = Math.min(this.maxStamina, this.stamina + (this.awakened ? 38 : 26) * this.staminaRegenMult * dt);
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) { this.comboDisplay = 0; this.comboStep = 0; if (this.hooks.onCombo) this.hooks.onCombo(0); } }
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.dodgeCd > 0) this.dodgeCd -= dt;
    if (this.now - this.lastHurtTime > 6 && this.hp > 0) {
      this.hp = Math.min(this.maxHp, this.hp + (this.awakened ? 6.5 : 4.5) * dt);
    }

    // ---------- dodge roll
    if (this.dodgeT >= 0) {
      this.dodgeT += dt;
      const u = this.dodgeT / this.dodgeDur;
      if (u >= 1) {
        this.dodgeT = -1;
        this.dodgeIFrames = false;
        this.body.rotation.x = 0;
        this.state = 'idle';
        this.comboStep = 0;
      } else {
        const ease = u * u * (3 - 2 * u);
        this.body.rotation.x = Math.PI * 2 * ease;
        const dashSpeed = 8.6 * (1 - 0.55 * ease) * this.moveMult;
        this.vel.copy(this.dodgeDir).multiplyScalar(dashSpeed);
        this.root.position.addScaledVector(this.vel, dt);
        if (this.dodgeT > 0.36) this.dodgeIFrames = false;
        this.updateRig(dt);
        this.clampToArena();
        return;
      }
    }

    // ---------- staggered
    if (this.staggerT > 0) {
      this.vel.multiplyScalar(1 - 8 * dt);
      this.root.position.addScaledVector(this.vel, dt);
      this.updateRig(dt);
      this.clampToArena();
      return;
    }

    // ---------- attack state
    if (this.state === 'attack') {
      const a = this.attacks[this.attackIndex];
      this.attackT += dt * this.attackSpeedMult;
      const t = this.attackT;

      if (t >= a.strikeStart - 0.06 && t < a.strikeEnd) {
        const fwd = _v1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.vel.addScaledVector(fwd, a.lunge * 5.2 * dt);
      }
      this.vel.multiplyScalar(1 - 6.5 * dt);
      this.root.position.addScaledVector(this.vel, dt);
      this.clampToArena();

      // blade trail (sword attacks only)
      if (a.kind !== 'bash' && t >= a.trailStart && t <= a.trailEnd) {
        if (!this.trailActive) { this.trailActive = true; this.fx.trail.begin(); }
        this.fx.trail.sample(
          weaponTipWorld(this.sword, this.weapon),
          weaponMidWorld(this.sword, this.weapon)
        );
      }
      if (this.trailActive && t > a.trailEnd) { this.trailActive = false; this.fx.trail.end(); }

      if (!this.attackHitDone && t >= a.strikeStart) {
        this.attackHitDone = true;
        this.doStrike(a);
      }

      // combo chaining (4 steps now)
      if (this.attackBuffered && t >= a.chainFrom && t <= a.chainTo) {
        const next = (this.attackIndex + 1) % this.attacks.length;
        this.comboStep = this.attackIndex + 1;
        this.startAttack(next);
        this.updateRig(dt);
        return;
      }

      if (t >= a.dur) {
        this.state = 'idle';
        this.comboStep = (this.attackIndex + 1) % this.attacks.length;
        this.comboTimer = Math.max(this.comboTimer, 1.4);
        this.play('idle', { fade: 14 });
      }
      this.updateRig(dt);
      return;
    }

    // ---------- block state (shield)
    this.blocking = i.block && canAct && this.stamina > 0;
    if (this.blocking) {
      this.blockTime += dt;
      if (this.state !== 'block') {
        this.state = 'block';
        this.blockTime = 0;
        this.play('block', { fade: 22 });
        this.faceYaw(this.externalYaw + Math.PI, 18, dt);
      }
      const speed = 1.5;
      this.applyMove(dt, speed);
      this.updateRig(dt);
      return;
    } else if (this.state === 'block') {
      this.state = 'idle';
      this.play('idle', { fade: 14 });
    }

    // ---------- locomotion
    const moving = i.mx !== 0 || i.mz !== 0;
    const wantRun = i.run && moving && this.stamina > 5 && this.staminaDelay <= 0;
    if (wantRun) {
      this.stamina -= 11 * dt;
      this.staminaDelay = Math.max(this.staminaDelay, 0.15);
    }
    const speed = (wantRun ? 4.8 : 2.9) * (this.awakened ? 1.1 : 1) * this.moveMult;
    this.applyMove(dt, speed);

    if (moving) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const clip = sp > 3.4 ? 'run' : 'walk';
      if (this.state !== clip) {
        this.state = clip;
        this.play(clip, { fade: 16 });
      }
      const ref = clip === 'run' ? 4.8 : 2.9;
      this.rigCtl.anim.speed = THREE.MathUtils.clamp(sp / ref, 0.55, 1.35);
      const stridePeriod = 0.5 / this.rigCtl.anim.speed;
      const ph = this.rigCtl.anim.time % stridePeriod;
      if (ph < this._lastStepPh) {
        this.audio.step();
        this.fx.dust.puff(this.root.position, 3);
      }
      this._lastStepPh = ph;
    } else if (this.state !== 'idle') {
      this.state = 'idle';
      this.play('idle', { fade: 14 });
    }

    this.updateRig(dt);
  }

  applyMove(dt, speed) {
    const i = this.input;
    const target = _v3.set(i.mx, 0, i.mz);
    if (target.lengthSq() > 0) target.normalize().multiplyScalar(speed);
    const k = 1 - Math.exp(-10 * dt);
    this.vel.lerp(target, k);
    this.root.position.addScaledVector(this.vel, dt);
    this.clampToArena();
    if (target.lengthSq() > 0) {
      this.faceYaw(Math.atan2(target.x, target.z), 11, dt);
    }
  }

  doStrike(a) {
    const enemies = this.hooks.enemies();
    const facing = _v2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const heavy = a.kind === 'heavy' || this.attackIndex === 3;
    let anyHit = false;
    for (const e of enemies) {
      if (e.dead || e.state === 'spawning') continue;
      const to = _v1.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z);
      const dist = to.length();
      if (dist > a.reach + e.hitRadius) continue;
      to.normalize();
      if (facing.dot(to) < Math.cos(a.arc)) continue;

      // crit roll (wave-mode upgrade)
      const crit = this.critChance > 0 && Math.random() < this.critChance;
      const dmgBase = Math.round(
        a.dmg * (this.awakened ? this.awakenedMult : 1) * this.dmgMult * (crit ? 1.8 : 1)
      );
      const hitPos = e.pos.clone().add(new THREE.Vector3(0, 1.25, 0)).addScaledVector(to, -0.3);
      e.takeDamage(dmgBase, this.pos);
      anyHit = true;

      if (a.kind === 'bash') {
        // heavy shield slam: no sparks spray, a deep concussive thud + shake
        this.audio.bashShield();
        this.fx.shake.add(0.5);
        this.fx.dmg.spawn(hitPos, toFa(dmgBase), '');
      } else {
        this.fx.hitSparks(hitPos, heavy);
        this.audio.hit(heavy);
        this.fx.dmg.spawn(hitPos, toFa(dmgBase), crit ? 'crit' : (heavy ? 'crit' : ''));
        if (heavy) {
          this.fx.shake.add(0.22);
          this.fx.dust.puff(e.pos, 6);
        }
      }
      if (this.lifesteal > 0) {
        this.hp = Math.min(this.maxHp, this.hp + Math.max(1, Math.round(dmgBase * this.lifesteal)));
      }
      if (this.comboDisplay < 99) {
        this.comboDisplay++;
        this.comboTimer = 2.2;
        if (this.hooks.onCombo) this.hooks.onCombo(this.comboDisplay);
      }
    }
    if (!anyHit) {
      // whiff — nothing
    }
  }

  clampToArena() {
    const r = Math.hypot(this.pos.x, this.pos.z);
    const max = ARENA_RADIUS - 0.5;
    if (r > max) {
      this.pos.x *= max / r;
      this.pos.z *= max / r;
    }
  }
}

function hooks_vignette(hooks) {
  if (hooks && hooks.onPlayerHurt) hooks.onPlayerHurt();
}

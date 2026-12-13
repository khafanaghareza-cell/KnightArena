// story.js — cinematic system: intro, the mindscape (chained in the dark),
// chain-break awakening, narration/subtitles, scripted camera.
//
// Story: a soldier carrying lifelong trauma fights himself, unaware — inside
// his own unconscious. The enemy is his brother. After the 10th failure, one
// more attempt opens the mindscape: tinnitus -> darkness -> the boy chained to
// the ground -> consciousness -> chains break -> wake up for the final fight.
import * as THREE from 'three';
import { Fighter } from './fighters.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Scripted camera: keyframes [{t, pos:[x,y,z], look:[x,y,z], shake?}]
// ---------------------------------------------------------------------------
export class CineCam {
  constructor(camera) {
    this.camera = camera;
    this.keys = [];
    this.t = 0;
    this.active = false;
    this.look = new THREE.Vector3();
    this.shake = 0;
  }
  play(keys) {
    this.keys = keys.map((k) => ({ ...k, pos: new THREE.Vector3(...k.pos), look: new THREE.Vector3(...k.look) }));
    this.t = 0;
    this.active = true;
    if (this.keys.length) {
      this.camera.position.copy(this.keys[0].pos);
      this.look.copy(this.keys[0].look);
      this.camera.lookAt(this.look);
    }
  }
  stop() { this.active = false; }
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const K = this.keys;
    let i = 0;
    while (i < K.length - 1 && this.t > K[i + 1].t) i++;
    const a = K[i];
    const b = K[Math.min(i + 1, K.length - 1)];
    const span = Math.max(1e-4, b.t - a.t);
    let u = THREE.MathUtils.clamp((this.t - a.t) / span, 0, 1);
    const e = u * u * (3 - 2 * u); // smoothstep between keys
    this.camera.position.lerpVectors(a.pos, b.pos, e);
    this.look.lerpVectors(a.look, b.look, e);
    // cinematic shake decays
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.shake > 0.001) {
      const s = this.shake * 0.12;
      this.camera.position.x += (Math.random() * 2 - 1) * s;
      this.camera.position.y += (Math.random() * 2 - 1) * s;
    }
    this.camera.lookAt(this.look);
  }
}

// ---------------------------------------------------------------------------
// Chain: N torus links tracked between a floor anchor and a moving bone.
// On break, links fly off with spin and fade.
// ---------------------------------------------------------------------------
const LINK_GEO = new THREE.TorusGeometry(0.042, 0.015, 8, 12);
const LINK_MAT = new THREE.MeshStandardMaterial({ color: 0x565b64, metalness: 0.88, roughness: 0.42 });

class Chain {
  constructor(scene, anchor, nLinks = 9) {
    this.anchor = anchor.clone();
    this.group = new THREE.Group();
    this.links = [];
    for (let i = 0; i < nLinks; i++) {
      const m = new THREE.Mesh(LINK_GEO, LINK_MAT);
      m.rotation.y = i % 2 ? Math.PI / 2 : 0;
      this.links.push(m);
      this.group.add(m);
    }
    scene.add(this.group);
    this.flying = false;
    this._d = new THREE.Vector3();
    this._v = [];
  }
  /** stretch links between anchor and target (wrist/ankle), slight sag when slack */
  set(target, taut = true) {
    const a = this.anchor;
    const b = target;
    const n = this.links.length;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const m = this.links[i];
      m.position.lerpVectors(a, b, u);
      // slack sag when not taut
      if (!taut) m.position.y -= Math.sin(Math.PI * u) * 0.08;
      m.rotation.x = Math.PI / 2 - 0.4;
      m.rotation.y = (i % 2 ? Math.PI / 2 : 0) + Math.atan2(b.x - a.x, b.z - a.z);
      m.rotation.z = 0;
      const s = 1 - Math.abs(u - 0.5) * 0.1;
      m.scale.setScalar(s);
    }
  }
  breakFly(strength = 1) {
    this.flying = true;
    this._v = this.links.map(() => new THREE.Vector3(
      (Math.random() * 2 - 1) * 3.2 * strength,
      1.5 + Math.random() * 2.6 * strength,
      (Math.random() * 2 - 1) * 3.2 * strength,
    ));
    this.life = 1.4;
  }
  update(dt) {
    if (!this.flying) return;
    this.life -= dt;
    const fade = Math.max(0, this.life / 1.4);
    for (let i = 0; i < this.links.length; i++) {
      const m = this.links[i];
      const v = this._v[i];
      v.y -= 9.8 * dt;
      m.position.addScaledVector(v, dt);
      if (m.position.y < 0.03) { m.position.y = 0.03; v.y = Math.abs(v.y) * 0.35; v.x *= 0.6; v.z *= 0.6; }
      m.rotation.x += dt * 7;
      m.rotation.z += dt * 5;
      m.scale.setScalar(fade);
    }
  }
}

// tiny local spark burst (the mindscape/bedroom have their own scenes, main FX can't reach them)
function sparkBurst(scene, pos, n = 14, color = 0xffd9a0, strength = 1) {
  const geo = new THREE.TetrahedronGeometry(0.035);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat.clone());
    m.position.copy(pos);
    m.userData.vel = new THREE.Vector3(
      (Math.random() * 2 - 1) * 3.5 * strength,
      (1 + Math.random() * 3.5) * strength,
      (Math.random() * 2 - 1) * 3.5 * strength
    );
    m.userData.life = 0.7 + Math.random() * 0.4;
    parts.push(m);
    scene.add(m);
  }
  return {
    update(dt) {
      for (const m of parts) {
        if (m.userData.life <= 0) continue;
        m.userData.life -= dt;
        m.userData.vel.y -= 9.8 * dt;
        m.position.addScaledVector(m.userData.vel, dt);
        m.rotation.x += dt * 9;
        m.material.opacity = Math.max(0, m.userData.life / 1.0);
      }
    },
    dispose() {
      for (const m of parts) scene.remove(m);
      geo.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// StoryDirector
// ---------------------------------------------------------------------------
export class StoryDirector {
  constructor({ game, ui, audio, narrator, camera, prepared }) {
    this.game = game;
    this.ui = ui;
    this.audio = audio;
    this.narrator = narrator;
    this.camera = camera;
    this.prepared = prepared;
    this.cine = new CineCam(camera);
    this.mode = null;        // null | 'intro' | 'chains'
    this.t = 0;
    this.events = [];
    this.evIdx = 0;
    this.onDone = null;
    this.skipRequested = false;
    this.timeScale = 1;
    this.sparks = null;
    this._headTwitchT = 0;
    this._headacheTimer = 0;
    this._breathTimer = 0;
  }

  // ---------------- mindscape scene ----------------
  buildMindscape() {
    if (this.mind) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.16);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(8, 40),
      new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.94, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // cold single spotlight from above
    const spot = new THREE.SpotLight(0xcfdcff, 320, 30, 0.5, 0.7, 1.9);
    spot.position.set(0.5, 9.5, 1.2);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0004;
    scene.add(spot);
    scene.add(spot.target);
    scene.add(new THREE.AmbientLight(0x1a2030, 0.9));
    const rim = new THREE.DirectionalLight(0x35486e, 0.55);
    rim.position.set(-4, 3, -6);
    scene.add(rim);

    // the boy — same knight body, raw material, no weapons yet
    const self = new Fighter(scene, this.prepared, this.prepared.baseMaterial);
    self.sword.visible = false;
    self.shield.visible = false;
    self.root.position.set(0, 0, 0);
    self.yaw = Math.PI; // face toward +Z... lying with head toward -Z
    self.play('lie', { fade: 0 });
    // lying pose: hips resting on the ground, body rotated onto the back
    self.body.position.y = 0.26;
    self.body.rotation.x = -Math.PI / 2;

    // chains: 2 wrists + 2 ankles, anchored to the floor
    const mkAnchor = (x, z) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 14), LINK_MAT);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.035, 12), LINK_MAT);
      plate.position.y = 0.012;
      g.add(ring, plate);
      g.position.set(x, 0, z);
      scene.add(g);
      return g;
    };
    mkAnchor(-1.78, -0.55); mkAnchor(1.78, -0.55);
    mkAnchor(-0.58, 1.95); mkAnchor(0.58, 1.95);
    const anchors = [
      new THREE.Vector3(-1.78, 0.02, -0.55), new THREE.Vector3(1.78, 0.02, -0.55),
      new THREE.Vector3(-0.58, 0.02, 1.95), new THREE.Vector3(0.58, 0.02, 1.95),
    ];
    const bones = self.bodyParts.bones;
    const targets = [
      { bone: bones.get('handL'), taut: false },
      { bone: bones.get('handR'), taut: false },
      { bone: bones.get('footL'), taut: false },
      { bone: bones.get('footR'), taut: false },
    ];
    this.chains = anchors.map((a, i) => new Chain(scene, a, i < 2 ? 11 : 9));
    this.chainTargets = targets;

    this.mind = { scene, self, spot };
    return;
  }

  currentScene() {
    if (this.mode === 'chains' && this.mind) return this.mind.scene;
    if (this.mode === 'ending' && this.end) return this.end.scene;
    return null;
  }

  // ---------------- sequence machinery ----------------
  beginSeq(mode, events, onDone) {
    this.mode = mode;
    this.events = events;
    this.evIdx = 0;
    this.t = 0;
    this.onDone = onDone;
    this.skipRequested = false;
    this.timeScale = 1;
  }

  say(text, dur = 3.4, { voice = true, key = null } = {}) {
    this.ui.subtitle(text, dur);
    if (!voice) return;
    if (key) {
      const d = this.narrator.speakKey(key);
      if (d > 0 && d + 0.5 > dur) {
        // extend the subtitle so it stays readable for the whole line
        this.ui.subtitle(text, d + 0.6);
      }
      return;
    }
    this.narrator.speak(text);
  }

  update(rawDt) {
    if (!this.mode || this.paused) return;
    const dt = rawDt * this.timeScale;
    this.t += dt;

    // run due events
    while (this.evIdx < this.events.length && this.t >= this.events[this.evIdx].at) {
      const ev = this.events[this.evIdx++];
      ev.fn();
      if (this.skipRequested) break;
    }

    if (this.mode === 'chains') this.updateChains(rawDt, dt);
    if (this.mode === 'ending') this.updateEnding(rawDt, dt);
    this.cine.update(rawDt);
  }

  updateChains(rawDt, dt) {
    const { self } = this.mind;
    // chains follow bones
    if (!this.chainsBroken) {
      for (let i = 0; i < this.chains.length; i++) {
        const c = this.chains[i];
        const tg = this.chainTargets[i];
        tg.bone.getWorldPosition(_v1);
        c.set(_v1, tg.taut);
      }
    }
    for (const c of this.chains) c.update(dt);
    if (this.sparks) { this.sparks.update(rawDt); if (this.t > this.sparksUntil) { this.sparks.dispose(); this.sparks = null; } }
    // headache pulses during the first phase
    if (this.t < 7) {
      this._headacheTimer -= rawDt;
      if (this._headacheTimer <= 0) { this.audio.headache(); this._headacheTimer = 1.15; }
    }
    // faint breathing thump while unconscious
    if (this.t < 8.5) {
      this._breathTimer -= rawDt;
      if (this._breathTimer <= 0) { this.audio.heartThump(0.22); this._breathTimer = 1.6; }
    }
    // head twitch at consciousness (small additive motion)
    if (this.conscious && this.t < this.twitchUntil) {
      this._headTwitchT -= rawDt;
      if (this._headTwitchT <= 0) {
        self.rigCtl.anim.adjustments.head = [(Math.random() * 8 - 2), (Math.random() * 10 - 5), 0];
        self.rigCtl.anim.adjustments.chest = [Math.random() * 3, 0, 0];
        this._headTwitchT = 0.14;
      }
    }
    // wake-up: body rotation from lying to upright, synced with the clip
    this.syncWakeupBody();
    self.updateRig(dt);
  }

  pause(p = !this.paused) { this.paused = p; }

  skip() {
    if (!this.mode || this.skipRequested) return;
    this.skipRequested = true;
    // run all remaining events instantly (state jumps to the end)
    while (this.evIdx < this.events.length) {
      const ev = this.events[this.evIdx++];
      ev.fn();
      if (ev.final) break;
    }
    this.finishSeq();
  }

  finishSeq() {
    const done = this.onDone;
    this.mode = null;
    this.events = [];
    this.cine.stop();
    this.ui.letterbox(false);
    this.ui.subtitle('', 0);
    if (done) this.onDone = null, done();
  }

  // ================= INTRO (~15s) =================
  startIntro(onDone) {
    const ui = this.ui, audio = this.audio;
    const card = document.getElementById('title-card');
    ui.letterbox(true);
    ui.fade('black', 300);
    if (card) { card.classList.remove('hidden'); card.classList.remove('show'); }
    this.beginSeq('intro', [
      { at: 0.9, fn: () => { audio.setMood('mind'); } },
      { at: 1.6, fn: () => { if (card) card.classList.add('show'); } },
      { at: 2.2, fn: () => { this.say('همه‌ی عمرم جنگیدم… با آدم‌ها، با جنگ‌ها، با دوا و شمشیر.', 5.0, { key: 'intro1' }); } },
      { at: 7.4, fn: () => { this.say('اما دشمنِ اصلی، همیشه همین‌جا بود… در ناخودآگاهم.', 4.6, { key: 'intro2' }); audio.bell(196, 0.05); } },
      { at: 12.2, fn: () => { this.say('با چهره‌ای شبیه خودم. برادرم.', 3.6, { key: 'intro3' }); audio.heartThump(0.5); } },
      { at: 16.0, fn: () => { if (card) card.classList.remove('show'); } },
      { at: 16.8, fn: () => { ui.fade('clear', 900); } },
      { at: 17.4, fn: () => { this.finishSeq(); } },
    ], onDone);
  }

  // ================= CHAINS (~30s) =================
  startChains(onDone) {
    this.buildMindscape();
    const ui = this.ui, audio = this.audio;
    const self = this.mind.self;
    this.chainsBroken = false;
    this.conscious = false;
    this.twitchUntil = 0;
    this.sparksUntil = 0;

    // reset body to lying
    self.body.position.y = 0.26;
    self.body.rotation.x = -Math.PI / 2;
    self.sword.visible = false;
    self.shield.visible = false;
    self.play('lie', { fade: 0, restart: true });

    // cut to black immediately, then reveal the mindscape slowly
    ui.letterbox(true);
    ui.fade('black', 700);
    audio.setMood('mind');

    this.cine.play([
      { t: 0.0,  pos: [0, 8.2, 2.6],   look: [0, 0.3, 0.2] },    // high overhead
      { t: 5.0,  pos: [1.1, 2.4, 3.0], look: [0, 0.3, 0.1] },    // descending push-in
      { t: 9.0,  pos: [0.85, 1.05, 1.7], look: [0, 0.28, -0.1] },// close over the body
      { t: 13.0, pos: [1.5, 0.75, 0.3],  look: [0, 0.3, 0.0] },  // side profile for strains
      { t: 15.8, pos: [0.4, 1.9, 2.9],   look: [0, 0.4, 0.0] },  // wide for the break
      { t: 19.5, pos: [0.7, 1.35, 2.3],  look: [0, 0.75, 0.3] }, // follow the rise
      { t: 25.0, pos: [0, 1.5, 3.1],     look: [0, 1.35, 0.2] }, // final guard framing
      { t: 30.0, pos: [0, 1.5, 3.1],     look: [0, 1.35, 0.2] },
    ]);

    this.beginSeq('chains', [
      // --- tinnitus + headache in the dark ---
      { at: 0.3,  fn: () => { audio.tinnitus(10, 0.05); } },
      { at: 2.6,  fn: () => { ui.fade('clear', 3400); } },
      { at: 3.6,  fn: () => { this.say('سوت گوش… و این درد… تو دوباره شکست خوردی.', 3.8, { key: 'chains1' }); } },
      { at: 7.4,  fn: () => { this.say('اما این‌جا آخرِ راه نیست.', 3.0, { key: 'chains2' }); audio.chainCreak(0.6); } },
      // --- consciousness returns ---
      { at: 9.6,  fn: () => { this.conscious = true; this.twitchUntil = 12.6; audio.groan(0.78, 1.1, 0.26); } },
      { at: 10.8, fn: () => { this.say('…نه. نه دوباره. نه!', 2.6, { key: 'chains3' }); audio.heartThump(0.6); } },
      // --- strains against the chains ---
      { at: 13.0, fn: () => { self.play('strain', { fade: 10, restart: true }); this.chainTargets[0].taut = true; this.chainTargets[1].taut = true; audio.chainRattle(1); audio.groan(0.9, 1.0); this.cine.shake = 0.35; } },
      { at: 14.4, fn: () => { self.play('strain', { fade: 6, speed: 1.25, restart: true }); audio.chainCreak(1.3); audio.chainRattle(1.4); audio.groan(1.05, 0.9, 0.4); this.cine.shake = 0.5; } },
      { at: 16.0, fn: () => { this.say('این بار… فقط خودمم. فقط خودم!', 2.4, { key: 'chains4' }); } },
      // --- THE BREAK ---
      { at: 16.8, fn: () => {
          self.play('breakFree', { fade: 2, restart: true, speed: 1.0 });
        } },
      { at: 17.02, fn: () => {
          // chains snap at the clip's snap key
          this.chainsBroken = true;
          for (const c of this.chains) c.breakFly(1.2);
          audio.chainBreak();
          this.cine.shake = 1.1;
          this.timeScale = 0.3; // hitstop on the snap
        } },
      { at: 17.8, fn: () => { this.timeScale = 1; } },
      { at: 18.2, fn: () => {
          const hp = self.bodyParts.bones.get('handR').getWorldPosition(new THREE.Vector3());
          this.sparks = sparkBurst(this.mind.scene, hp, 16);
          this.sparksUntil = this.t + 2.0;
        } },
      // --- wake up ---
      { at: 19.0, fn: () => { this.conscious = false; self.play('wakeup', { fade: 6, restart: true }); audio.bell(233, 0.06); this._wakeupStart = this.t; } },
      { at: 21.2, fn: () => { this.say('بیدار شو… برای آخرین نبرد.', 3.0, { key: 'chains5' }); } },
      { at: 24.2, fn: () => {
          // summon weapons
          self.sword.visible = true;
          self.shield.visible = true;
          audio.awakenFlash();
          ui.flashWhite(500);
          this.cine.shake = 0.5;
        } },
      { at: 27.2, fn: () => { this.say('برادرم! این‌بار نمی‌میرم. تو باید بیدار شوی.', 4.2, { key: 'chains6' }); } },
      { at: 30.2, fn: () => { ui.fade('white', 900); } },
      { at: 31.2, fn: () => { this.finishSeq(); } },
    ], onDone);
  }

  /** body rotation tween during wakeup (called from updateChains) */
  syncWakeupBody() {
    const self = this.mind.self;
    if (!this._wakeupStart || this.mode !== 'chains') return;
    const w = this.t - this._wakeupStart; // seconds into wakeup clip
    const lieRot = -Math.PI / 2;
    if (w < 2.2) {
      // still lying
      self.body.position.y = 0.26;
      self.body.rotation.x = lieRot;
    } else if (w < 3.4) {
      // push up: rotate to upright, hips rise from ground
      const u = (w - 2.2) / 1.2;
      const e = u * u * (3 - 2 * u);
      self.body.rotation.x = lieRot * (1 - e);
      self.body.position.y = 0.26 + (0.95 - 0.26) * e;
    } else {
      self.body.rotation.x = 0;
      self.body.position.y = 0.95;
    }
  }

  // =====================================================================
  //  THE ENDING — waking up from the bed, the family, the bird, the top
  // =====================================================================
  buildBedroom() {
    if (this.end) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07060b);
    scene.fog = new THREE.FogExp2(0x07060b, 0.055);

    const M = (c, r = 0.85, m = 0.04, extra = {}) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });

    // --- room shell
    const room = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.1, 6.4), M(0x4a3524, 0.88));
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    room.add(floor);
    const wallMat = M(0x232a38, 0.95);
    const mkWall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      room.add(m);
      return m;
    };
    mkWall(7.2, 3.0, 0.14, 0, 1.5, -3.2);   // back (window wall)
    mkWall(7.2, 3.0, 0.14, 0, 1.5, 3.2);    // front
    mkWall(0.14, 3.0, 6.4, -3.6, 1.5, 0);   // left
    const rightWall = mkWall(0.14, 3.0, 6.4, 3.6, 1.5, 0); // right (door wall)
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.1, 6.4), M(0x141822, 0.98));
    ceiling.position.y = 3.05;
    room.add(ceiling);

    // --- window (back wall) — moonlit pane that will shatter
    const winGroup = new THREE.Group();
    const frameMat = M(0x3d3226, 0.8);
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.1), frameMat);
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x28406a, emissive: 0x7e9fd8, emissiveIntensity: 0.9, roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    pane.position.z = 0.02;
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.06), frameMat);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.06), frameMat);
    barH.position.z = 0.02;
    winGroup.add(wFrame, pane, barV, barH);
    winGroup.position.set(-1.1, 1.6, -3.14);
    room.add(winGroup);
    // cold moonlight through the window
    const moonSpot = new THREE.SpotLight(0x8ea6d8, 60, 9, 0.7, 0.6, 1.6);
    moonSpot.position.set(-1.1, 2.6, -2.0);
    moonSpot.target.position.set(0, 0.3, -1.4);
    scene.add(moonSpot, moonSpot.target);
    scene.add(new THREE.AmbientLight(0x3a4358, 0.55));

    // --- bed
    const bed = new THREE.Group();
    const bedTop = 0.52;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 2.25), M(0x2f2318, 0.85));
    frame.position.y = 0.17;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 2.1), M(0x9a917e, 0.94));
    mattress.position.y = 0.44;
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.36), M(0xc9c2b0, 0.96));
    pillow.position.set(0, 0.58, -0.82);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.25), M(0x5f3644, 0.98));
    blanket.position.set(0, 0.56, 0.42);
    bed.add(frame, mattress, pillow, blanket);
    bed.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    bed.position.set(-1.1, 0, -1.85);
    room.add(bed);

    // --- nightstand + warm lamp
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.5), M(0x352a1c, 0.85));
    stand.position.set(0.05, 0.275, -2.35);
    room.add(stand);
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9b98a, emissive: 0xffa050, emissiveIntensity: 1.1, roughness: 0.6 })
    );
    lampShade.position.set(0.05, 0.72, -2.35);
    room.add(lampShade);
    const lamp = new THREE.PointLight(0xffa050, 9, 5.5, 1.9);
    lamp.position.set(0.05, 0.78, -2.3);
    room.add(lamp);

    // --- rug
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.15, 26), M(0x4c2e2a, 0.98));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.2, 0.005, 0.4);
    room.add(rug);

    // --- door on the right wall (opens outward toward the corridor)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(3.53, 0, 0.95);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 0.95), M(0x4a3521, 0.8));
    door.position.set(0, 1.05, -0.475);
    door.castShadow = true;
    doorPivot.add(door);
    room.add(doorPivot);
    // warm corridor light behind the door + family silhouettes
    const hallLight = new THREE.PointLight(0xffc078, 0, 6, 1.6);
    hallLight.position.set(4.5, 1.6, 0.9);
    room.add(hallLight);
    const famMat = new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: 0.98 });
    const mkPerson = (h, x, z) => {
      const g = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, h * 0.42, 4, 8), famMat);
      torso.position.y = h * 0.62;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), famMat);
      head.position.y = h * 0.94;
      g.add(torso, head);
      g.position.set(x, 0, z);
      return g;
    };
    const family = new THREE.Group();
    family.add(mkPerson(1.68, 4.6, 0.6), mkPerson(1.28, 4.6, 1.4));
    family.visible = false;
    room.add(family);

    // --- wardrobe silhouette
    const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.5), M(0x271f16, 0.9));
    wardrobe.position.set(2.4, 1.15, -2.9);
    room.add(wardrobe);

    scene.add(room);

    // --- the boy (no weapons) — lying on the bed
    const self = new Fighter(scene, this.prepared, this.prepared.baseMaterial);
    self.sword.visible = false;
    self.shield.visible = false;
    self.root.position.set(-1.1, 0, -1.75);
    self.yaw = Math.PI;
    self.body.rotation.x = -Math.PI / 2;   // lying on his back
    self.body.position.y = 0.26 + bedTop;  // on the mattress
    self.play('lie', { fade: 0, restart: true });

    // --- the echo (dark human the bird becomes)
    const echoMat = this.prepared.baseMaterial.clone();
    echoMat.color.setRGB(0.10, 0.10, 0.13);
    echoMat.roughness = 0.85;
    echoMat.metalness = 0.25;
    const echo = new Fighter(scene, this.prepared, echoMat);
    echo.sword.visible = false;
    echo.shield.visible = false;
    echo.eyes = [];
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3018, emissiveIntensity: 2.0 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat.clone());
      eye.position.set(sx * 0.052, 0.055, 0.115);
      echo.bodyParts.bones.get('head').add(eye);
    }
    echo.root.position.set(0.15, -2.4, 0.35); // below the floor until the reveal
    echo.yaw = 1.38; // facing toward where the boy will stand
    echo.play('bossKneel', { fade: 0 });
    echo.updateRig(0.016);
    echo.root.visible = false;

    // --- the bird
    const bird = new THREE.Group();
    const bMat = M(0x14161d, 0.6, 0.3);
    const bBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.16, 4, 8), bMat);
    bBody.rotation.x = Math.PI / 2;
    const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bMat);
    bHead.position.set(0, 0.06, 0.16);
    const bBeak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6), M(0xd9a24a, 0.5));
    bBeak.rotation.x = Math.PI / 2;
    bBeak.position.set(0, 0.05, 0.25);
    const wingGeo = new THREE.BoxGeometry(0.34, 0.02, 0.16);
    const wingL = new THREE.Mesh(wingGeo, bMat);
    const wingR = new THREE.Mesh(wingGeo, bMat);
    wingL.position.set(-0.2, 0.04, 0); wingR.position.set(0.2, 0.04, 0);
    bird.add(bBody, bHead, bBeak, wingL, wingR);
    bird.visible = false;
    scene.add(bird);

    // --- the Inception top
    const top = new THREE.Group();
    const tMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.92, roughness: 0.28, emissive: 0x8a6a20, emissiveIntensity: 0.35 });
    const tBody = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 0.055, 14), tMat);
    tBody.position.y = 0.03;
    const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.055, 6), tMat);
    tStem.position.y = 0.085;
    const tTip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.02, 8), tMat);
    tTip.rotation.x = Math.PI;
    top.add(tBody, tStem, tTip);
    top.scale.setScalar(1.6);
    top.visible = false;
    scene.add(top);
    // dedicated cool key light for the finale (Inception mood)
    const topLight = new THREE.PointLight(0xbfd4ff, 0, 2.6, 2.0);
    topLight.position.set(1.5, 0.65, 0.55);
    scene.add(topLight);

    this.end = {
      scene, self, echo, bird, wingL, wingR, top, topLight, doorPivot, hallLight, family,
      pane, winGroup, moonSpot, lamp,
      bedTop, bedX: -1.1, bedZ: -1.85,
      sweat: null, shards: null,
      walkPath: null, walkIdx: 0,
      topSpinT: -1, topWobble: 0,
      birdT: -1, birdFrom: new THREE.Vector3(-1.1, 1.55, -3.0), birdTo: new THREE.Vector3(0.3, 0.14, 0.5),
      echoT: -1,
    };
  }

  // ------------------------------------------------------------------
  // ENDING TIMELINE (~40 s)
  // ------------------------------------------------------------------
  startEnding(onDone) {
    this.buildBedroom();
    const ui = this.ui, audio = this.audio;
    const end = this.end;
    this.t = 0;
    ui.letterbox(true);
    ui.fade('black', 500);
    audio.setMood('ending');

    // reset boy onto the bed
    end.self.root.position.set(end.bedX, 0, end.bedZ);
    end.self.yaw = Math.PI;
    end.self.body.rotation.x = -Math.PI / 2;
    end.self.body.position.y = 0.26 + end.bedTop;
    end.self.play('lie', { fade: 0, restart: true });
    end.self.sword.visible = false;
    end.self.shield.visible = false;
    end.self.updateRig(0.016);

    end.echo.root.visible = false;
    end.echo.root.position.set(0.15, -2.4, 0.35);
    end.echo.yaw = 1.38;
    end.bird.visible = false;
    end.top.visible = false;
    end.doorPivot.rotation.y = 0;
    end.hallLight.intensity = 0;
    end.family.visible = false;
    end.pane.visible = true;
    if (end.sweat) { end.sweat.dispose(); end.sweat = null; }
    if (end.shards) { end.shards.dispose(); end.shards = null; }

    this.cine.play([
      { t: 0.0,  pos: [-1.05, 1.25, 1.1], look: [-1.1, 0.75, -0.2] },  // over the boy's face
      { t: 4.5,  pos: [-1.15, 1.3, 0.95], look: [-1.1, 0.8, -0.3] },   // slow push on the gasp
      { t: 8.0,  pos: [-2.9, 2.0, 0.9],   look: [-1.0, 0.85, -1.2] },  // wide, sitting on the bed
      { t: 12.5, pos: [-2.2, 2.0, 1.9],   look: [1.6, 1.0, 0.85] },    // follow toward the door
      { t: 16.0, pos: [-1.7, 1.9, 1.9],   look: [2.6, 1.0, 0.9] },     // the door + family
      { t: 20.0, pos: [-1.3, 1.6, 1.8],   look: [0.4, 0.45, 0.65] },   // bird lands
      { t: 25.0, pos: [-0.9, 1.5, 1.9],   look: [0.15, 0.9, 0.4] },   // the echo rises
      { t: 30.0, pos: [1.78, 0.6, 1.15],  look: [1.5, 0.12, 0.52] },   // push to the top
      { t: 36.0, pos: [1.56, 0.4, 0.98],  look: [1.5, 0.1, 0.55] },    // tight on the top
      { t: 42.0, pos: [1.56, 0.4, 0.98],  look: [1.5, 0.1, 0.55] },
    ]);

    this.beginSeq('ending', [
      { at: 0.6,  fn: () => { ui.fade('clear', 3600); audio.heartThump(0.4); } },
      { at: 1.0,  fn: () => { audio.bedCreak(); } },
      { at: 2.6,  fn: () => { // THE GASP
          audio.gasp();
          audio.heartThump(0.7);
          end.self.play('situp', { fade: 4, restart: true });
          this._sitStart = this.t;
          const headW = end.self.bodyParts.bones.get('head').getWorldPosition(new THREE.Vector3());
          end.sweat = sparkBurst(end.scene, headW, 10, 0x9fc8ff, 0.55);
          this.cine.shake = 0.25;
        } },
      { at: 4.4,  fn: () => { this.say('…فقط یه خواب بود؟ فقط یه خواب…', 3.2, { key: 'end_wake' }); } },
      { at: 8.0,  fn: () => { // gets off the bed
          end.self.play('wakeup', { fade: 8, restart: true, speed: 1.05 });
          this._getupStart = this.t;
          audio.bedCreak();
        } },
      { at: 12.6, fn: () => { // walk to the door
          end.walkPath = [
            new THREE.Vector3(-1.0, 0, -0.6),
            new THREE.Vector3(0.4, 0, 0.35),
            new THREE.Vector3(2.6, 0, 0.75),
            new THREE.Vector3(3.0, 0, 0.9),
          ];
          end.walkIdx = 0;
          end.self.play('walk', { fade: 12, restart: true });
        } },
      { at: 15.6, fn: () => { // door opens, family appears
          end.walkPath = null;
          end.self.play('idle', { fade: 10 });
          audio.doorCreak();
          end.family.visible = true;
          this._doorT = this.t;
          this.say('مامان؟ بابا؟ من… من کجام؟', 3.0, { key: 'end_door' });
          audio.murmur(2.2);
        } },
      { at: 18.6, fn: () => { // BIRD — the window shatters
          end.pane.visible = false;
          audio.glassShatter();
          const wp = new THREE.Vector3(-1.1, 1.55, -3.05);
          end.shards = sparkBurst(end.scene, wp, 16, 0xdde8ff, 0.8);
          end.bird.visible = true;
          end.birdT = this.t;
          audio.wingFlap(0.34);
          this.cine.shake = 0.5;
        } },
      { at: 21.2, fn: () => { this.say('پرنده… پنجره رو شکست. و چیزی که دیدم… دیگه خواب نبود.', 4.2, { key: 'end_bird' }); } },
      { at: 24.6, fn: () => { // the bird becomes the echo (a man)
          audio.transformSting();
          ui.flashWhite(380);
          end.bird.visible = false;
          end.echo.root.visible = true;
          end.echoT = this.t;
          this.cine.shake = 0.65;
        } },
      { at: 27.4, fn: () => { // the echo kneels and sets the top spinning
          end.echo.play('bossKneel', { fade: 10, restart: true });
          audio.chainCreak(0.5);
        } },
      { at: 29.6, fn: () => { // THE TOP — Inception
          end.top.visible = true;
          end.topSpinT = this.t;
          audio.topSpin();
          this.say('فرفره هنوز می‌چرخه… تا وقتی می‌چرخه، هیچ‌کس نمی‌دونه کجا بیداره.', 5.0, { key: 'end_top' });
        } },
      { at: 31.0, fn: () => { end.topLight.intensity = 7; } },
      { at: 36.2, fn: () => { ui.fade('black', 2200); } },
      { at: 38.4, fn: () => {
          this.say('آینهٔ برادر. پایانِ رؤیا — یا شروعش؟', 3.4, { key: 'end_final', voice: true });
        } },
      { at: 42.6, fn: () => { this.finishSeq(); } },
    ], onDone);
  }

  /** per-frame updates for the bedroom ending */
  updateEnding(rawDt, dt) {
    const end = this.end;
    const self = end.self;

    // sit-up tween (body rotates from lying to sitting on the bed edge)
    if (this._sitStart && !this._getupStart) {
      const w = this.t - this._sitStart;
      if (w < 1.6) {
        const u = Math.min(1, w / 1.4);
        const e = u * u * (3 - 2 * u);
        self.body.rotation.x = (-Math.PI / 2) * (1 - e);
        self.body.position.y = 0.26 + end.bedTop + (0.03 * e);
        // slide toward the bed edge while sitting
        self.root.position.z = end.bedZ + 1.0 * e;
      }
    }
    // get-off-the-bed tween (stand on the floor beside the bed)
    if (this._getupStart) {
      const w = this.t - this._getupStart;
      if (w < 4.4) {
        const u = Math.min(1, w / 4.2);
        const e = u * u * (3 - 2 * u);
        self.body.position.y = 0.95; // clip handles the pose; drop to floor height
        self.root.position.z = end.bedZ + 1.0 + (0.85 * e);
        self.root.position.x = end.bedX + (0.45 * e);
      }
    }
    // scripted walk
    if (end.walkPath) {
      const target = end.walkPath[end.walkIdx];
      if (target) {
        const dx = target.x - self.root.position.x;
        const dz = target.z - self.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14) {
          end.walkIdx++;
        } else {
          const sp = 2.0 * dt;
          self.root.position.x += (dx / dist) * sp;
          self.root.position.z += (dz / dist) * sp;
          self.faceYaw(Math.atan2(dx, dz), 10, dt);
        }
        self.rigCtl.anim.speed = 1.25;
      }
    }
    // door swing
    if (this._doorT) {
      const w = this.t - this._doorT;
      const u = Math.min(1, w / 1.8);
      end.doorPivot.rotation.y = -1.9 * u * u * (3 - 2 * u);
      end.hallLight.intensity = 14 * (0.2 + 0.8 * u);
    }
    // bird flight (bezier-ish arc, wings flapping)
    if (end.birdT >= 0) {
      const w = this.t - end.birdT;
      const u = Math.min(1, w / 2.1);
      const a = end.birdFrom, b = end.birdTo;
      const lift = Math.sin(u * Math.PI) * 0.5;
      end.bird.position.set(
        a.x + (b.x - a.x) * u,
        a.y + (b.y - a.y) * u + lift,
        a.z + (b.z - a.z) * u
      );
      end.bird.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      const flap = Math.sin(w * 16) * 0.7;
      end.wingL.rotation.z = flap;
      end.wingR.rotation.z = -flap;
      if (u >= 1) end.birdT = -1;
    }
    // echo rising from beneath the floor
    if (end.echoT >= 0) {
      const w = this.t - end.echoT;
      const u = Math.min(1, w / 2.2);
      const e = 1 - Math.pow(1 - u, 3);
      end.echo.root.visible = true;
      end.echo.root.position.y = -2.4 + 2.4 * e;
      end.echo.play('bossRoar', { fade: 6, restart: false });
      if (u >= 1) {
        end.echoT = -1;
        end.echo.play('bossKneel', { fade: 8, restart: true });
      }
    }
    // spinning top with decaying wobble
    if (end.topSpinT >= 0) {
      const w = this.t - end.topSpinT;
      const spin = 14 - Math.min(9, w * 0.6);
      end.top.rotation.y += spin * dt;
      end.topWobble = Math.min(0.16, w * 0.008);
      end.top.rotation.z = Math.sin(w * 5.2) * end.topWobble;
      end.top.position.set(1.5, 0.01, 0.52);
    }
    // particle systems (sweat, glass)
    if (end.sweat) { end.sweat.update(rawDt); }
    if (end.shards) { end.shards.update(rawDt); if (this.t > 20.6) { end.shards.dispose(); end.shards = null; } }

    self.updateRig(dt);
    end.echo.updateRig(dt);
  }
}

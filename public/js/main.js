// main.js — bootstrap, input, camera, game loop, story-driven duel flow.
import * as THREE from 'three';
import { loadKnightGLB, prepareKnightGeometry, MODEL_FACES, REST_POSE } from './rig.js';
import { buildArena, buildEnvironment, ARENA_RADIUS, GATE_ANGLES } from './arena.js';
import { Player } from './fighters.js';
import { BrotherBoss } from './enemies.js';
import { FX } from './fx.js';
import { AudioFX, Narrator } from './audio.js';
import { StoryDirector } from './story.js';
import { UI } from './ui.js';
import { toFa } from './fx.js';
import { WaveDirector } from './waves.js';
import { TouchControls } from './touch.js';
import { WEAPONS, WEAPON_ORDER, getWeapon } from './weapons.js';

// ---------------------------------------------------------------------------
function fatal(msg) {
  const box = document.getElementById('load-error');
  const txt = document.getElementById('load-error-text');
  if (box && txt) { txt.textContent = msg; box.classList.remove('hidden'); }
  const note = document.getElementById('loading-note');
  if (note) note.textContent = '';
}

const canvas = document.getElementById('game-canvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  fatal('مرورگر شما از WebGL پشتیبانی نمی‌کند یا WebGL غیرفعال است.');
  throw err;
}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.34;   // brighter, readable night scene
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0c14, 0.042);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 240);
camera.position.set(0, 4, 12);

const fx = new FX(scene, document.getElementById('dmg-layer'));
const audio = new AudioFX();
const narrator = new Narrator(audio);
const ui = new UI();

// ---------------------------------------------------------------------------
// Quality system (adaptive)
// ---------------------------------------------------------------------------
const LEVELS = [
  { key: 'low',    label: 'کم',     step: 0.58, shadows: false, torchLights: 0, shadowSize: 512  },
  { key: 'medium', label: 'متعادل', step: 0.80, shadows: true,  torchLights: 4, shadowSize: 1024 },
  { key: 'high',   label: 'بالا',   step: 1.00, shadows: true,  torchLights: 4, shadowSize: 1024 },
];
const quality = {
  mode: localStorage.getItem('ka-quality') || 'auto',
  level: 1,
  dyn: 1,
  baseDpr: Math.min(window.devicePixelRatio || 1, 2),
  torches: null,
  moonDir: null,
  label() { return LEVELS[this.level].label + (this.mode === 'auto' ? ' (خودکار)' : ''); },
  apply() {
    const L = LEVELS[this.level];
    renderer.setPixelRatio(Math.max(0.55, Math.min(2, this.baseDpr * L.step * this.dyn)));
    renderer.shadowMap.enabled = L.shadows;
    if (this.moonDir) {
      this.moonDir.castShadow = L.shadows;
      if (this.moonDir.shadow.mapSize.x !== L.shadowSize) {
        this.moonDir.shadow.mapSize.set(L.shadowSize, L.shadowSize);
        if (this.moonDir.shadow.map) { this.moonDir.shadow.map.dispose(); this.moonDir.shadow.map = null; }
      }
    }
    if (this.torches) {
      let lit = 0;
      for (const t of this.torches) {
        const lt = t.userData.light;
        if (!lt) continue;
        lt.visible = lit < L.torchLights;
        if (lt.visible) lit++;
      }
    }
    renderer.shadowMap.needsUpdate = true;
    ui.setQualityLabel(this.label());
  },
  setLevel(n, resetDyn = true) {
    this.level = Math.max(0, Math.min(LEVELS.length - 1, n));
    if (resetDyn) this.dyn = 1;
    this.apply();
  },
};

const isTouch = new URLSearchParams(location.search).has('touch') || (
  (navigator.maxTouchPoints || 0) > 0 && (
    window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 900
  )
);
const touchDevice = isTouch;
document.body.classList.toggle('touch', isTouch);
const particleScale = isTouch ? 0.5 : 1;
const arena = buildArena(scene, particleScale);
buildEnvironment(renderer, scene);
quality.torches = arena.pillarTorches;
quality.moonDir = arena.moonDir;
// mobile GPUs: start light, the auto-quality can still climb later
quality.setLevel(isTouch ? 0 : 1);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Story progress (attempts loop) — persisted so the grind survives reloads
// ---------------------------------------------------------------------------
const MAX_ATTEMPTS = 10;
const progress = {
  failures: parseInt(localStorage.getItem('ka-failures') || '0', 10) || 0,
  awakened: localStorage.getItem('ka-awakened') === '1',
  hits: 0,
  save() {
    localStorage.setItem('ka-failures', String(this.failures));
    localStorage.setItem('ka-awakened', this.awakened ? '1' : '0');
  },
  reset() {
    this.failures = 0;
    this.awakened = false;
    this.hits = 0;
    this.save();
  },
};

// ---------------------------------------------------------------------------
// Records (leaderboard) — personal bests persisted in localStorage
// ---------------------------------------------------------------------------
const records = {
  data: JSON.parse(localStorage.getItem('ka-records') || '{}'),
  save() { localStorage.setItem('ka-records', JSON.stringify(this.data)); },
  update(failures, elapsedSec, hits, revives) {
    const d = this.data;
    if (d.bestFailures === undefined || failures < d.bestFailures) d.bestFailures = failures;
    if (d.bestTime === undefined || elapsedSec < d.bestTime) d.bestTime = Math.round(elapsedSec);
    if (d.bestHits === undefined || hits > d.bestHits) d.bestHits = hits;
    if (d.bestRevives === undefined || revives > d.bestRevives) d.bestRevives = revives;
    d.victories = (d.victories || 0) + 1;
    this.save();
  },
  updateWave(wave, kills, elapsedSec, weaponId, countRun = true) {
    const d = this.data;
    if (d.bestWave === undefined || wave > d.bestWave) d.bestWave = wave;
    if (d.waveKills === undefined || kills > d.waveKills) d.waveKills = kills;
    if (d.waveTime === undefined || elapsedSec > d.waveTime) d.waveTime = Math.round(elapsedSec);
    if (countRun) d.waveRuns = (d.waveRuns || 0) + 1;
    const key = 'waveBest_' + weaponId;
    if (d[key] === undefined || wave > d[key]) d[key] = wave;
    d.lastWeapon = weaponId;
    this.save();
  },
  waveHtml() {
    const d = this.data;
    if (!d.bestWave) return '';
    return (
      'بهترین موج: <b>' + toFa(d.bestWave) + '</b> · ' +
      'بیشترین کشته در یک موج: <b>' + toFa(d.waveKills || 0) + '</b> · ' +
      'طولانی‌ترین نبرد: <b>' + toFa(d.waveTime || 0) + '</b> ثانیه'
    );
  },
  html() {
    const d = this.data;
    if (d.victories === undefined && d.bestHits === undefined) {
      return 'هنوز رکوردی ثبت نشده — اولین پیروزی‌ات را ثبت کن.';
    }
    return (
      'پیروزی‌ها: <b>' + toFa(d.victories || 0) + '</b> · ' +
      'کم‌ترین شکست تا پیروزی: <b>' + toFa(d.bestFailures ?? '—') + '</b><br>' +
      'سریع‌ترین پیروزی: <b>' + toFa(d.bestTime != null ? d.bestTime : '—') + '</b> ثانیه · ' +
      'بیشترین ضربهٔ کاری: <b>' + toFa(d.bestHits || 0) + '</b> · ' +
      'سخت‌ترین دوباره‌زنده‌شدن‌ها: <b>' + toFa(d.bestRevives || 0) + '</b>'
    );
  },
  cardHtml() {
    const story = this.html();
    const wave = this.waveHtml();
    if (!wave) return story;
    return story + '<div class="records-sep"></div>' + wave;
  },
};

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------
const game = {
  state: 'loading', // loading | title | intro | cine | playing | paused | dead | victory | upgrade
  mode: 'story',    // story | wave
  elapsed: 0,
  enemies: [],      // story: the Brother | wave: many shades
  audio,
  fx,
  ui,
  scene,
  prepared: null,
  isTouch,
  waves: null,
  weaponId: localStorage.getItem('ka-weapon') || 'sword',
  player: null,
  playerPos: null,
  spawnPoint: { x: 0, z: 0 },
  eyeZ: 0.115,
  story: null,
  movieMode: false,
  requestFullscreen: () => requestFullscreen(),
  removeEnemy(e) {
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
    scene.remove(e.root);
    e.dispose?.();
    ui.setBoss(null);
  },
  saveWaveRecord() {
    if (!this.waves || !this.player || this.mode !== 'wave') return;
    const s = this.waves.summary();
    records.updateWave(s.wave, s.kills, s.time, this.player.weaponId, false);
    ui.renderRecords(records.cardHtml());
  },
  spawnBrother() {
    const gate = GATE_ANGLES[Math.floor(Math.random() * GATE_ANGLES.length)];
    this.spawnPoint.x = Math.cos(gate) * (ARENA_RADIUS - 2.0);
    this.spawnPoint.z = Math.sin(gate) * (ARENA_RADIUS - 2.0);
    const opts = {
      storyGuard: !this.player.awakened,
      speed: 3.1 + Math.min(0.5, progress.failures * 0.03),
      damage: 26,
    };
    const e = new BrotherBoss(scene, preparedKnight, this, opts);
    this.enemies.push(e);
    ui.setBoss(1, e.name, 1);
  },
  onParry(enemy) { /* stagger applied in enemy.doStrike */ },
  onBrotherRefuses() {
    ui.showWaveBanner('برادرت زانو نمی‌زند', 'چیزی در تو هنوز بیدار نشده…');
    narrator.speakKey('refuse');
    ui.setBoss(this.enemies[0].hp / this.enemies[0].maxHp, this.enemies[0].name, 1);
  },
  onBrotherRevive(boss) {
    // he rose again — stronger (speed/HP/damage boost)
    ui.showWaveBanner('دوباره بلند شد', 'هر بار که زمینش می‌زنی قوی‌تر برمی‌گردد');
    narrator.speakKey(boss.reviveCount % 2 === 1 ? 'revive1' : 'revive2');
    audio.setMood('imperial');
    if (this.enemies[0]) ui.setBoss(this.enemies[0].hp / this.enemies[0].maxHp, this.enemies[0].name, 1);
  },
  onBrotherPhase2() {
    ui.showWaveBanner('برادرت برخاست', 'دوباره. قوی‌تر از قبل.');
    audio.bell(233, 0.07);
    audio.setMood('imperial2');
    if (this.enemies[0]) ui.setBoss(this.enemies[0].hp / this.enemies[0].phase2Hp, this.enemies[0].name, 2);
  },

  // ----- «خسته شو حاجی» rifle execution hooks -----
  onTauntStart(boss) {
    ui.letterbox(true);
    this.player.controlLocked = true;
    ui.subtitle('«خسته شو حاجی!»', 2.2);
    narrator.speakKey('taunt');
    ui.setBoss(boss.hp / boss.maxHp, boss.name, boss.phase);
  },
  onTauntDraw(boss) {
    ui.subtitle('…خسته شدی، نه؟', 1.4);
  },
  onTauntAim(boss) {
    ui.subtitle('برادرت تفنگ را برداشت — سرت را نشانه گرفته', 1.8);
  },
  onTauntFire(boss, mz) {
    ui.subtitle('تیر در پیشانی فرود آمد.', 1.6);
    ui.flashVignette();
  },
  onTauntEnd(boss) {
    if (!this.movieMode) ui.letterbox(false);
    this.player.controlLocked = false;
  },
};

let preparedKnight = null;
game.waves = new WaveDirector(game);

// ---------------------------------------------------------------------------
// Mode + weapon selection (title screen)
// ---------------------------------------------------------------------------
const modeUI = {
  mode: localStorage.getItem('ka-mode') === 'wave' ? 'wave' : 'story',
  weapon: getWeapon(localStorage.getItem('ka-weapon') || 'sword').id,
};
function weaponUnlocked(id) {
  return (records.data.bestWave || 0) >= getWeapon(id).unlockWave;
}
function renderWeaponGrid() {
  const grid = document.getElementById('weapon-grid');
  if (!grid) return;
  grid.innerHTML = WEAPON_ORDER.map((id) => {
    const w = WEAPONS[id];
    const locked = !weaponUnlocked(id);
    const sel = modeUI.weapon === id;
    const bar = (label, v) =>
      `<div class="wbar-row"><i>${label}</i><span class="wbar"><b style="width:${(v / 5) * 100}%"></b></span></div>`;
    return (
      `<div class="wcard ${sel ? 'sel' : ''} ${locked ? 'locked' : ''}" data-w="${id}">` +
      `<span class="wicon">${w.icon}</span>` +
      `<span class="wname">${w.short}</span>` +
      (locked
        ? `<span class="wlock">از موج ${toFa(w.unlockWave)}</span>`
        : `<span class="wlock" style="color:#7f9a6a">آماده</span>`) +
      `<div class="wbars">${bar('ض', w.bars.damage)}${bar('س', w.bars.speed)}${bar('ب', w.bars.reach)}</div>` +
      `</div>`
    );
  }).join('');

  grid.querySelectorAll('.wcard').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.w;
      if (!weaponUnlocked(id)) {
        const note = document.getElementById('weapon-note');
        if (note) note.textContent = `این سلاح در موج ${toFa(getWeapon(id).unlockWave)} آزاد می‌شود — اول رکورد موجت را بالا ببر.`;
        return;
      }
      modeUI.weapon = id;
      localStorage.setItem('ka-weapon', id);
      renderWeaponGrid();
      const note = document.getElementById('weapon-note');
      if (note) note.textContent = getWeapon(id).desc;
    });
    card.addEventListener('pointerenter', () => {
      if (!weaponUnlocked(card.dataset.w)) return;
      const note = document.getElementById('weapon-note');
      if (note) note.textContent = getWeapon(card.dataset.w).desc;
    });
  });
}

function applyModeUI() {
  const isWave = modeUI.mode === 'wave';
  document.getElementById('mode-story')?.classList.toggle('sel', !isWave);
  document.getElementById('mode-wave')?.classList.toggle('sel', isWave);
  document.getElementById('weapon-select')?.classList.toggle('hidden', !isWave);
  if (ui.el.startBtn) ui.el.startBtn.textContent = isWave ? 'شروع موج بی‌پایان' : 'ورود به ناخودآگاه';
  if (isWave) renderWeaponGrid();
}

function selectMode(mode) {
  modeUI.mode = mode;
  localStorage.setItem('ka-mode', mode);
  applyModeUI();
}

document.getElementById('mode-story')?.addEventListener('click', () => selectMode('story'));
document.getElementById('mode-wave')?.addEventListener('click', () => selectMode('wave'));

// ---------------------------------------------------------------------------
// Camera rig (third-person orbit)
// ---------------------------------------------------------------------------
const camRig = {
  yaw: 0.4,
  pitch: 0.32,
  dist: 5.0,
  targetDist: 5.0,
  target: new THREE.Vector3(0, 1.55, 3),
  lookAt: new THREE.Vector3(),
  smoothTarget: new THREE.Vector3(0, 1.55, 3),
  update(dt, playerAlive) {
    const p = game.player;
    // ---- movie (cinematic) view: slow auto-orbit around the duel midpoint
    if (game.movieMode && game.state === 'playing') {
      const boss = game.enemies[0];
      if (boss && p) {
        _mid.set((p.pos.x + boss.pos.x) / 2, 1.25, (p.pos.z + boss.pos.z) / 2);
        const sep = Math.hypot(boss.pos.x - p.pos.x, boss.pos.z - p.pos.z);
        this.targetDist = THREE.MathUtils.clamp(sep * 1.9 + 3.0, 3.6, 8.5);
        this.dist += (this.targetDist - this.dist) * (1 - Math.exp(-4 * dt));
        this.yaw += dt * 0.22; // slow orbit
        this.pitch += (0.18 - this.pitch) * (1 - Math.exp(-2 * dt));
        this.target.lerp(_mid, 1 - Math.exp(-8 * dt));
        this.smoothTarget.copy(this.target);
        const cp = Math.cos(this.pitch);
        const off = _camOff.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist);
        camera.position.lerp(_camDesired.copy(this.smoothTarget).add(off), 1 - Math.exp(-10 * dt));
        const sh = fx.shake.update(dt);
        const so = fx.shake.offset;
        this.lookAt.copy(this.smoothTarget);
        this.lookAt.x += so.x; this.lookAt.y += so.y; this.lookAt.z += so.z;
        camera.lookAt(this.lookAt);
        return;
      }
    }
    this.targetDist = Math.max(3.2, Math.min(7.5, this.targetDist));
    this.dist += (this.targetDist - this.dist) * (1 - Math.exp(-8 * dt));
    if (p) {
      this.target.set(p.pos.x, 1.55 + (p.dead ? -0.6 : 0), p.pos.z);
    }
    this.smoothTarget.lerp(this.target, 1 - Math.exp(-11 * dt));
    const cp = Math.cos(this.pitch);
    const off = _camOff.set(
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cp
    ).multiplyScalar(this.dist);
    const desired = _camDesired.copy(this.smoothTarget).add(off);
    const r = Math.hypot(desired.x, desired.z);
    const maxR = 15.5;
    if (r > maxR) {
      desired.x *= maxR / r;
      desired.z *= maxR / r;
    }
    if (desired.y < 0.4) desired.y = 0.4;
    camera.position.lerp(desired, 1 - Math.exp(-16 * dt));
    const sh = fx.shake.update(dt);
    const so = fx.shake.offset;
    this.lookAt.copy(this.smoothTarget);
    this.lookAt.x += so.x; this.lookAt.y += so.y; this.lookAt.z += so.z;
    camera.lookAt(this.lookAt);
  },
};

let touchUI = null;
if (isTouch) {
  touchUI = new TouchControls({
    canvas,
    camRig,
    onAttack: () => {
      if (game.state !== 'playing' || !game.player || game.player.controlLocked) return;
      mouseAttackQueued = true;
      audio.resume();
    },
    onDodge: () => {
      if (game.state === 'playing' && game.player && !game.player.controlLocked) mouseDodgeQueued = true;
    },
    onBlock: () => {},
    onPause: () => {
      if (game.state === 'playing') pauseGame();
      else if (game.state === 'paused') resumeGame();
    },
  });
}

let titleOrbit = 0;

const _camOff = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _barPos = new THREE.Vector3();
const _mid = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const keys = new Set();
let mouseAttackQueued = false;
let mouseDodgeQueued = false;

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') {
    e.preventDefault();
    if (game.state === 'cine' || game.state === 'intro') { game.story.skip(); return; }
    if (game.state === 'playing') mouseDodgeQueued = true;
  }
  if (e.code === 'KeyM') {
    const m = audio.toggleMute();
    narrator.setMuted(m);
    ui.setProgress(m ? 'صدا: خاموش' : 'صدا: روشن');
    setTimeout(() => { if (game.state === 'playing') ui.setProgress(''); }, 1200);
  }
  if (e.code === 'KeyV' && (game.state === 'playing' || game.state === 'paused')) {
    game.movieMode = !game.movieMode;
    ui.letterbox(game.movieMode);
    if (game.movieMode) ui.hideHud(); else ui.showHud();
    ui.setProgress(game.movieMode ? 'حالت سینمایی (V) — روشن' : 'حالت سینمایی — خاموش');
    setTimeout(() => { if (game.state === 'playing' && !game.movieMode) ui.setProgress(''); }, 1400);
  }
  if (e.code === 'Escape') {
    if (game.state === 'playing') pauseGame();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousedown', (e) => {
  if (game.state === 'cine' || game.state === 'intro') { game.story.skip(); return; }
  if (game.state !== 'playing') return;
  if (e.button === 0) { mouseAttackQueued = true; audio.resume(); }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

let blockHeld = false;
canvas.addEventListener('mousedown', (e) => {
  if (game.state !== 'playing') return;
  if (e.button === 2) blockHeld = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) blockHeld = false;
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  camRig.yaw -= e.movementX * 0.0026;
  camRig.pitch -= e.movementY * 0.0022;
  camRig.pitch = Math.max(-0.25, Math.min(1.05, camRig.pitch));
});
window.addEventListener('wheel', (e) => {
  if (game.state !== 'playing') return;
  camRig.targetDist += Math.sign(e.deltaY) * 0.45;
}, { passive: true });

document.addEventListener('pointerlockchange', () => {
  if (isTouch) return;
  if (game.state === 'playing' && document.pointerLockElement !== canvas) {
    pauseGame();
  }
});

function readPlayerInput() {
  const i = game.player.input;
  // scripted moments (the rifle execution) take the controls away
  if (game.player.controlLocked) {
    i.mx = 0; i.mz = 0; i.run = false; i.block = false;
    i.attack = false; i.dodge = false;
    mouseAttackQueued = false; mouseDodgeQueued = false;
    return;
  }
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (touchUI && touchUI.visible) {
    mx += touchUI.move.x;
    mz += touchUI.move.y;
  }
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const fwdX = -Math.sin(camRig.yaw), fwdZ = -Math.cos(camRig.yaw);
  const rightX = -fwdZ, rightZ = fwdX;
  i.mx = fwdX * mz + rightX * mx;
  i.mz = fwdZ * mz + rightZ * mx;
  i.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || (touchUI && touchUI.wantsRun);
  i.block = blockHeld || (touchUI ? touchUI.blocking : false);
  i.attack = false; i.dodge = false;
  if (mouseAttackQueued) { mouseAttackQueued = false; game.player.tryBufferAttack(); }
  if (mouseDodgeQueued) { mouseDodgeQueued = false; game.player.tryDodge(); }
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
ui.showTitle();
ui.setProgress('در حال آماده‌سازی سرباز…');
ui.setLoadProgress(0.02, 'دانلود مدل… ۰٪');
ui.setTitleAttempts(
  progress.failures > 0 || progress.awakened
    ? (progress.awakened ? 'تو بیدار شده‌ای — قلق آخر نفس' : `شکست‌ها تاکنون: ${toFa(progress.failures)} از ۱۰`)
    : ''
);
ui.renderRecords(records.cardHtml());
applyModeUI();

// any first interaction unlocks the audio context and starts the menu theme
document.getElementById('title-screen').addEventListener('pointerdown', () => {
  audio.resume();
  narrator.bank.load();
  audio.setMood('requiem');
}, { once: false });

ui.el.startBtn.addEventListener('click', () => {
  requestFullscreen();
  startGame();
});
ui.el.resumeBtn.addEventListener('click', resumeGame);
ui.el.retryBtn.addEventListener('click', retryAttempt);
ui.el.victoryBtn.addEventListener('click', () => { progress.reset(); location.reload(); });
document.getElementById('quit-btn')?.addEventListener('click', () => {
  if (game.mode === 'wave' && game.player && !game.player.dead) game.saveWaveRecord();
  location.reload();
});

let autoRespawnTimer = null;

function requestFullscreen() {
  if (!isTouch) return;
  try {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
  } catch (e) { /* iOS ignores fullscreen */ }
  try {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (e) { /* unsupported */ }
}

function startAttempt() {
  game.mode = 'story';
  // reset player to arena start
  game.player.revive();
  game.player.controlLocked = false;
  game.player.pos.set(0, 0, 3);
  game.player.yaw = Math.PI;
  // clear boss
  for (const e of [...game.enemies]) game.removeEnemy(e);
  game.spawnBrother();
  audio.setMood(game.player.awakened ? 'imperial2' : 'imperial');
  ui.showHud();
  ui.setBoss(1, game.enemies[0].name, 1);
  if (game.player.awakened) {
    ui.setAttempts('تلاشِ بیداری — آخرین نبرد');
    ui.el.attemptChip.classList.add('awake');
  } else {
    ui.setAttempts(`تلاش ${toFa(progress.failures + 1)} از ${toFa(MAX_ATTEMPTS)}`);
    ui.el.attemptChip.classList.remove('awake');
  }
  game.state = 'playing';
  if (!isTouch) {
    try { canvas.requestPointerLock(); } catch (e) { /* headless / denied */ }
  }

  // the «خسته شو حاجی» rifle execution — scripted kill-cam on these attempts
  if (!game.player.awakened && (progress.failures === 3 || progress.failures === 7)) {
    setTimeout(() => {
      const boss = game.enemies[0];
      if (boss && game.state === 'playing') boss.triggerTauntKill();
    }, 1400);
  }
}

function startGame() {
  if (game.state !== 'title') return;
  audio.resume();
  narrator.bank.load();
  narrator.setMuted(audio.muted);
  if (modeUI.mode === 'wave') {
    startWaveRun();
    return;
  }
  ui.hideTitle();
  game.state = 'intro';
  // first launch: intro cinematic, then the duel
  game.story.startIntro(() => {
    startAttempt();
    // brother intro roar once
    setTimeout(() => {
      if (game.enemies[0]) {
        audio.bossRoar();
        ui.showWaveBanner('برادرت', 'او همیشه این‌جا بوده. تو نیستی.');
      }
    }, 900);
  });
}

function startWaveRun() {
  if (!game.player) return;
  if (!weaponUnlocked(modeUI.weapon)) modeUI.weapon = 'sword';
  game.mode = 'wave';
  audio.setMood('imperial');
  ui.hideTitle();
  ui.hideDeath();
  ui.hideVictory();
  ui.hidePause();
  ui.hideUpgrades();
  ui.showHud();
  ui.setKills(0);
  ui.setCombo(0);
  ui.setBoss(null);
  ui.el.attemptChip.classList.remove('awake');

  const p = game.player;
  p.revive();
  p.controlLocked = false;
  p.equipWeapon(modeUI.weapon);
  p.pos.set(0, 0, 3);
  p.yaw = Math.PI;
  p.maxHp = 100;
  p.hp = 100;

  if (touchUI) touchUI.setVisible(true);
  game.waves.start(modeUI.weapon);
  if (!isTouch) {
    try { canvas.requestPointerLock(); } catch (e) { /* denied */ }
  }
}

function pauseGame() {
  if (game.state !== 'playing') return;
  game.state = 'paused';
  const line = document.getElementById('pause-mode-line');
  if (line) {
    line.textContent = game.mode === 'wave'
      ? `موج ${toFa(game.waves?.wave || 1)} — ${toFa(game.waves?.kills || 0)} کشته`
      : 'داستان — نبرد با برادرت';
  }
  ui.showPause();
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (game.state !== 'paused') return;
  game.state = 'playing';
  ui.hidePause();
  if (!isTouch) canvas.requestPointerLock();
}

function retryAttempt() {
  if (game.state !== 'dead') return;
  if (autoRespawnTimer) { clearTimeout(autoRespawnTimer); autoRespawnTimer = null; }
  ui.hideDeath();
  if (game.mode === 'wave') {
    // a new wave run starts from wave 1 (roguelite restart)
    startWaveRun();
    return;
  }
  progress.failures++;
  progress.save();

  if (progress.failures >= MAX_ATTEMPTS && !progress.awakened) {
    // THE 10th failure just happened -> next attempt opens the mindscape
    game.state = 'cine';
    ui.hideHud();
    audio.setMood('mind');
    game.story.startChains(() => {
      // awakening complete — final fight
      game.player.awaken();
      progress.awakened = true;
      progress.save();
      ui.fade('clear', 1200);
      startAttempt();
      setTimeout(() => {
        ui.showWaveBanner('تو بیدار شدی', 'برادرت منتظر است. آخرین نبرد.');
      }, 1000);
    });
  } else {
    startAttempt();
  }
}

// player hooks
const playerHooks = {
  onDeath: () => {
    setTimeout(() => {
      if (game.state === 'playing') {
        game.state = 'dead';
        if (document.pointerLockElement) document.exitPointerLock();
        audio.setMood('none');
        narrator.stop();

        if (game.mode === 'wave') {
          const sum = game.waves.summary();
          records.updateWave(sum.wave, sum.kills, sum.time, modeUI.weapon);
          ui.renderRecords(records.cardHtml());
          const best = records.data.bestWave || sum.wave;
          ui.showDeath(
            `موج ${toFa(sum.wave)} — سایه‌ها ایستادند`,
            `کشته‌ها: ${toFa(sum.kills)} · زمان: ${toFa(sum.time)} ثانیه · بهترین رکورد: موج ${toFa(best)}`
          );
          const auto = document.getElementById('death-auto');
          if (auto) auto.classList.add('hidden');
          game.waves.stop();
          audio.death();
          setTimeout(() => narrator.speak('سایه‌ها ایستادند… اما نه برای همیشه.'), 700);
          return;
        }

        const failed = progress.failures + 1;
        // the narrator comments every death — a different line each time
        const dl = ['death1', 'death2', 'death3', 'death4'][progress.failures % 4];
        if (!game.player.awakened && failed >= MAX_ATTEMPTS) {
          ui.showDeath(
            'برادرت ایستاد… اما چیزی درونت بیدار شد',
            `ده بار شکست خوردی. یک تلاش دیگر مانده — چیزی عجیب در انتظار توست…`
          );
        } else if (!game.player.awakened) {
          ui.showDeath(
            'برادرت همچنان ایستاده…',
            `تلاش ${toFa(failed)} از ${toFa(MAX_ATTEMPTS)} — او قوی‌تر از آن است که با دست خالی زمینش بزنی`
          );
        } else {
          ui.showDeath(
            'برادرت دوباره ایستاد…',
            'بیدار شده‌ای — دوباره برخیز. این دفعه می‌توانی.'
          );
        }
        ui.subtitle('', 0);
        setTimeout(() => { narrator.speakKey(dl); }, 500);
        // THE GAME NEVER ENDS — automatic respawn (the button still works)
        if (autoRespawnTimer) clearTimeout(autoRespawnTimer);
        autoRespawnTimer = setTimeout(() => {
          autoRespawnTimer = null;
          if (game.state === 'dead') retryAttempt();
        }, 3400);
      }
    }, 1400);
  },
  onPlayerHurt: () => ui.flashVignette(),
  onCombo: (n) => ui.setCombo(n),
  enemies: () => game.enemies,
};

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
window.__boot = { stage: 'before-load' };
loadKnightGLB((p) => {
  window.__boot.progress = p;
  ui.setLoadProgress(p * 0.70, `دانلود مدل… ${Math.round(p * 100)}٪`);
}).then((gltf) => {
  window.__boot.stage = 'loaded';
  ui.setLoadProgress(0.72, 'پردازش هندسه…');
  return new Promise((r) => setTimeout(() => r(gltf), 16));
}).then((gltf) => {
  preparedKnight = prepareKnightGeometry(gltf);
  game.prepared = preparedKnight;
  window.__boot.stage = 'prepared';
  ui.setLoadProgress(0.82, 'ساخت اسکلت و وزن‌های انیمیشن…');
  return new Promise((r) => setTimeout(r, 16));
}).then(() => {
  const baseMat = preparedKnight.baseMaterial;
  baseMat.envMapIntensity = 0.85;
  baseMat.needsUpdate = true;
  game.eyeZ = 0.115 * MODEL_FACES;
  ui.setLoadProgress(0.88, 'آماده‌سازی سرباز…');
  return new Promise((r) => setTimeout(r, 16));
}).then(() => {
  const player = new Player(scene, preparedKnight, fx, audio, playerHooks);
  player.pos.set(0, 0, 3);
  player.yaw = Math.PI;
  if (progress.awakened) player.awaken();
  game.player = player;
  game.playerPos = player.pos;

  game.story = new StoryDirector({
    game, ui, audio, narrator, camera, prepared: preparedKnight,
  });
  window.__story = game.story; // debug handle

  ui.setLoadProgress(1, 'آماده! برای ورود دکمه را بزن');
  game.state = 'title';
  window.__boot.stage = 'ready';
  window.__dbg = {
    mesh: () => player.bodyParts.mesh,
    enemy0: () => game.enemies[0],
    killPlayer: () => { game.player.takeHit(9999, game.enemies[0] ? game.enemies[0].pos : { x: 0, z: 0 }); return 'hp=' + Math.round(game.player.hp); },
    quat: (name) => [...player.bodyParts.bones.get(name).quaternion.toArray()].map((x) => +x.toFixed(3)),
    rig: () => ({
      hasClip: !!player.rigCtl.anim.clip,
      time: +player.rigCtl.anim.time.toFixed(3),
      fade: player.rigCtl.anim.fade,
      finished: player.rigCtl.anim.finished,
      restUR: REST_POSE.upperArmR,
      fps: window.__fps || 0,
    }),
    mat: () => {
      const m = preparedKnight.baseMaterial;
      return { metal: m.metalness, rough: m.roughness, color: m.color && m.color.getHexString(), hasMap: !!m.map, hasMR: !!(m.metalnessMap || m.roughnessMap), hasN: !!m.normalMap };
    },
    boss: (i = 0) => {
      const e = game.enemies[i];
      return e ? { hp: Math.round(e.hp), maxHp: e.maxHp, phase: e.phase, state: e.state } : null;
    },
    bossInfo: () => ({ gameState: game.state, attempts: progress.failures, awakened: progress.awakened, boss: game.enemies[0] ? { hp: Math.round(game.enemies[0].hp), phase: game.enemies[0].phase, state: game.enemies[0].state } : null }),
    killBoss: (i = 0) => {
      const e = game.enemies[i];
      if (!e) return 'no boss';
      e.takeDamage(9999, game.player.pos);
      return 'boss hp=' + Math.round(e.hp) + ' state=' + e.state;
    },
    forceBoss: (x, z) => {
      game.spawnBrother();
      const e = game.enemies[0];
      if (e) {
        e.root.position.set(x, 0, z);
        e.state = 'chase';
        e.stateT = 1;
      }
      return 'boss at ' + x + ',' + z;
    },
    playerState: () => ({ state: game.player.state, hp: Math.round(game.player.hp), st: Math.round(game.player.stamina), pos: game.player.pos.toArray().map((v) => +v.toFixed(2)), yaw: +game.player.yaw.toFixed(2), awakened: game.player.awakened }),
    camYaw: () => +camRig.yaw.toFixed(2),
    setCam: (yaw, pitch, dist) => { camRig.yaw = yaw; camRig.pitch = pitch; camRig.dist = dist; camRig.targetDist = dist; return 'cam set'; },
    simulateStrike: (dmg = 12) => {
      const e = game.enemies[0];
      const src = e ? e.pos : { x: 0, z: -3 };
      game.player.blocking = true;
      game.player.blockTime = 0.1;
      const r = game.player.takeHit(dmg, src);
      game.player.blocking = false;
      return r + ' | bossState=' + (e ? e.state : '-') + ' | hp=' + Math.round(game.player.hp);
    },
    simulateBlock: (dmg = 12) => {
      const e = game.enemies[0];
      const src = e ? e.pos : { x: 0, z: -3 };
      game.player.blocking = true;
      game.player.blockTime = 0.6;
      const r = game.player.takeHit(dmg, src);
      game.player.blocking = false;
      return r + ' | hp=' + Math.round(game.player.hp) + ' | st=' + Math.round(game.player.stamina);
    },
    // resetStory: () => { progress.reset(); return 'story reset'; },
    forceChains: () => {
      ui.hideTitle();
      game.state = 'cine';
      game.story.startChains(() => {
        game.player.awaken();
        progress.awakened = true; progress.save();
        ui.fade('clear', 800);
        startAttempt();
      });
      return 'chains cine started';
    },
    forceIntro: () => {
      ui.hideTitle();
      game.state = 'intro';
      game.story.startIntro(() => { startAttempt(); });
      return 'intro started';
    },
    forceEnding: () => {
      ui.hideTitle();
      ui.hideDeath();
      ui.hideHud();
      game.state = 'cine';
      game.story.startEnding(() => {
        game.state = 'victory';
        ui.showVictory(`<div class="records-box">${records.html()}</div>`);
      });
      return 'ending started';
    },
    forceTaunt: () => {
      const boss = game.enemies[0];
      if (!boss) return 'no boss';
      return boss.triggerTauntKill() ? 'taunt started' : 'taunt unavailable';
    },
    resetStory: () => { progress.reset(); return 'story reset'; },
    records: () => records.data,
    startWave: (weapon = 'sword', wave = 1) => {
      modeUI.mode = 'wave';
      modeUI.weapon = weapon;
      ui.hideTitle();
      game.player.equipWeapon(weapon);
      startWaveRun();
      if (wave > 1) { game.waves.nextWave(wave); }
      return 'wave started at ' + wave;
    },
    listEnemies: () => game.enemies.map((e) => ({
      type: e.isShade ? 'shade' : 'boss',
      elite: !!e.isElite,
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
      state: e.state,
      dead: !!e.dead,
      hpVisible: e.hp,
    })),
    waveState: () => ({
      mode: game.mode,
      state: game.state,
      wave: game.waves.wave,
      phase: game.waves.phase,
      alive: game.waves.aliveCount(),
      kills: game.waves.kills,
      hp: Math.round(game.player.hp),
      weapon: game.player.weaponId,
      dmgMult: +game.player.dmgMult.toFixed(2),
    }),
    skipWave: () => {
      for (const e of [...game.enemies]) if (e.isShade && !e.dead) e.takeDamage(99999, game.player.pos);
      return 'cleared';
    },
    setWeapon: (id) => { game.player.equipWeapon(id); return game.player.weaponId; },
    attack: () => { game.player.tryBufferAttack(); return game.player.state; },
    tickPlayer: (sec = 1) => {
      const steps = Math.max(1, Math.round(sec * 60));
      for (let i = 0; i < steps; i++) game.player.update(1 / 60);
      return {
        state: game.player.state,
        attackT: +game.player.attackT.toFixed(2),
        clip: game.player.rigCtl.anim.clip ? game.player.rigCtl.anim.time.toFixed(2) : null,
      };
    },
    tickWorld: (sec = 1) => {
      const steps = Math.max(1, Math.round(sec * 60));
      for (let i = 0; i < steps; i++) {
        game.player.update(1 / 60);
        for (const e of [...game.enemies]) e.update(1 / 60);
        game.waves.update(1 / 60, game.player);
        fx.update(1 / 60, camera);
      }
      return {
        state: game.state,
        wave: game.waves.wave,
        phase: game.waves.phase,
        alive: game.waves.aliveCount(),
        kills: game.waves.kills,
      };
    },
    shot: (w = 900) => {
      renderer.render(scene, camera);
      const c = document.createElement('canvas');
      const s = w / canvas.width;
      c.width = w;
      c.height = Math.round(canvas.height * s);
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      const a = document.createElement('a');
      a.download = 'arena-test.jpg';
      a.href = c.toDataURL('image/jpeg', 0.82);
      a.click();
      return a.download;
    },
  };
  ui.el.startBtn.disabled = false;
}).catch((err) => {
  window.__boot.stage = 'error';
  window.__boot.error = String(err && err.stack || err);
  console.error(err);
  ui.showLoadError('بارگذاری ناموفق بود. اتصال اینترنت را بررسی و دوباره تلاش کنید.');
});

// PWA service worker (skip inside Electron — its local server is already offline)
if ('serviceWorker' in navigator && location.protocol.startsWith('http') &&
    !/Electron|KnightArenaAndroid/i.test(navigator.userAgent)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// quality selector buttons
function wireQuality() {
  const btns = document.querySelectorAll('.qbtn');
  btns.forEach((b) => {
    b.addEventListener('click', () => {
      quality.mode = b.dataset.q;
      localStorage.setItem('ka-quality', quality.mode);
      btns.forEach((x) => x.classList.toggle('sel', x === b));
      if (quality.mode === 'low') quality.setLevel(0);
      else if (quality.mode === 'medium') quality.setLevel(1);
      else if (quality.mode === 'high') quality.setLevel(2);
      else quality.setLevel(1);
    });
    b.classList.toggle('sel', b.dataset.q === quality.mode);
  });
  const reload = document.getElementById('reload-btn');
  if (reload) reload.addEventListener('click', () => location.reload());
  const fpsChip = document.getElementById('fps-chip');
  if (fpsChip) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyF') fpsChip.classList.toggle('off');
    });
  }
}
wireQuality();
quality.apply();

// hit counting: wrap boss takeDamage
const _origSpawn = game.spawnBrother.bind(game);
game.spawnBrother = function () {
  _origSpawn();
  const e = this.enemies[this.enemies.length - 1];
  const origTakeDamage = e.takeDamage.bind(e);
  e.takeDamage = (dmg, src) => {
    const pre = e.hp;
    const r = origTakeDamage(dmg, src);
    if (e.hp < pre) {
      progress.hits++;
      ui.setKills(progress.hits);
    }
    // keep boss bar in sync (phase-2 maxHp swaps)
    const maxRef = e.phase === 2 ? e.phase2Hp : e.maxHp;
    ui.setBoss(e.hp / maxRef, e.name, e.phase);
    return r;
  };
};

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let _fpsN = 0;
let _adaptCool = 0, _goodStreak = 0;
setInterval(() => {
  const fps = _fpsN; _fpsN = 0;
  window.__fps = fps;
  ui.setFps(fps);
  if (quality.mode === 'auto' && game.state === 'playing') {
    _adaptCool--;
    if (fps < 44 && _adaptCool <= 0) {
      _goodStreak = 0; _adaptCool = 2;
      if (quality.dyn > 0.72) { quality.dyn = Math.max(0.72, quality.dyn - 0.14); quality.apply(); }
      else if (quality.level > 0) quality.setLevel(quality.level - 1, false);
    } else if (fps > 57 && _adaptCool <= 0) {
      if (++_goodStreak >= 5) {
        _goodStreak = 0; _adaptCool = 3;
        if (quality.dyn < 1) { quality.dyn = Math.min(1, quality.dyn + 0.12); quality.apply(); }
        else if (quality.level < 2) quality.setLevel(quality.level + 1, false);
      }
    } else if (fps <= 57) _goodStreak = 0;
  }
}, 1000);

// victory check helper
function checkVictory() {
  if (game.state !== 'playing') return;
  const boss = game.enemies[0];
  if (!boss || !boss.dead) return;
  // the brother can only truly fall in the awakened fight — pre-awakening
  // he always revives stronger (the false-victory bug is dead)
  if (boss.phase === 2 && boss.deathT > 1.6 && game.player.awakened) {
    game.state = 'cine';
    if (document.pointerLockElement) document.exitPointerLock();
    ui.hideHud();
    ui.setBoss(0, boss.name, 2);
    narrator.speakKey('victory');
    ui.subtitle('تمومه… برادرم آروم شد. حالا می‌تونم بیدار شم.', 4.2);
    audio.setMood('victory');
    // save the records
    records.update(progress.failures, Math.round(game.elapsed), progress.hits, Math.max(0, boss.reviveCount || 0));
    ui.renderRecords(records.html());
    // the awakening — bed, sweat, family, bird, the top
    setTimeout(() => {
      game.story.startEnding(() => {
        game.state = 'victory';
        ui.fade('clear', 1200);
        ui.showVictory(
          `برادرت سرانجام زمین خورد — یا شاید تو زمین خوردی؟<br>` +
          `شکست‌ها: <b>${toFa(Math.min(progress.failures, 10))}</b> · ضربه‌های کاری: <b>${toFa(progress.hits)}</b> · دوباره‌زنده‌شدن‌ها: <b>${toFa(boss.reviveCount || 0)}</b><br><br>` +
          `<div class="records-box">${records.html()}</div>`
        );
      });
    }, 2600);
  }
}

function animate() {
  requestAnimationFrame(animate);
  // real elapsed time (uncapped) drives the cinematic timeline so cutscenes
  // play at real speed even when the renderer drops frames; gameplay uses the
  // clamped dt for stable physics.
  const realDt = Math.min(clock.getDelta(), 0.25);
  const dt = Math.min(realDt, 0.05);
  const rawDt = realDt;

  _fpsN++;

  if (touchUI) touchUI.setVisible(isTouch && game.state === 'playing');

  // cinematic states: intro (black + narration) and chains (mindscape)
  if (game.state === 'intro' || game.state === 'cine') {
    const st = game.story;
    fx.update(rawDt, camera);
    st.update(rawDt);
    const mindScene = st.currentScene();
    if (game.state === 'cine' && mindScene) {
      renderer.render(mindScene, camera);
    } else {
      // intro: world is hidden behind black fade; still render arena for smooth exit
      if (game.player) game.player.update(rawDt * 0.2);
      arena.update(rawDt, game.elapsed += rawDt);
      renderer.render(scene, camera);
    }
    return;
  }

  if (game.state === 'playing') {
    fx.update(rawDt, camera);
    const sdt = dt * fx.timeScale;
    game.elapsed += sdt;

    readPlayerInput();
    if (!game.player.dead) game.player.externalYaw = camRig.yaw;
    game.player.update(sdt);
    ui.setHp(game.player.hp, game.player.maxHp);
    ui.setStamina(game.player.stamina, game.player.maxStamina);

    for (const e of [...game.enemies]) e.update(sdt);

    if (game.mode === 'wave') {
      game.waves.update(sdt, game.player);
      const elite = game.enemies.find((e) => e.isElite && !e.dead);
      if (elite) ui.setBoss(elite.hp / elite.maxHp, elite.name, 2);
      else ui.setBoss(null);
    } else {
      // boss hp bar sync + phase-2 maxHp swap
      const boss = game.enemies[0];
      if (boss) {
        const maxRef = boss.phase === 2 ? boss.phase2Hp : boss.maxHp;
        ui.setBoss(boss.hp / maxRef, boss.name, boss.phase);
      }
    }

    camRig.update(rawDt, !game.player.dead);

    arena.update(sdt, game.elapsed);
    if (game.mode === 'story') checkVictory();
  } else {
    fx.update(rawDt, camera);
    if (game.state === 'title' && game.player) {
      titleOrbit += rawDt * 0.12;
      camRig.yaw = titleOrbit;
      camRig.pitch = 0.22;
      camRig.dist = 6.2;
      game.player.update(rawDt);
      arena.update(rawDt, game.elapsed += rawDt);
      camRig.update(rawDt, true);
    } else if (game.state === 'paused') {
      arena.update(rawDt * 0.2, game.elapsed);
    } else if (game.state === 'upgrade') {
      arena.update(rawDt * 0.2, game.elapsed);
      if (game.player) game.player.update(rawDt * 0.15);
      camRig.update(rawDt, true);
    } else if (game.state === 'dead') {
      game.elapsed += rawDt;
      game.player.update(rawDt);
      for (const e of [...game.enemies]) e.update(rawDt * 0.5);
      arena.update(rawDt, game.elapsed);
      camRig.update(rawDt, false);
    } else if (game.state === 'victory') {
      game.elapsed += rawDt;
      game.player.update(rawDt);
      for (const e of [...game.enemies]) e.update(rawDt * 0.4);
      arena.update(rawDt, game.elapsed);
      camRig.update(rawDt, true);
    }
  }

  renderer.render(scene, camera);
}
animate();

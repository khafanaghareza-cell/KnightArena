// waves.js — endless wave mode: spawn rings of shades, elite every 5th wave,
// wave-clear upgrades (roguelite), run summary for the death screen.
import * as THREE from 'three';
import { Shade } from './enemies.js';
import { ARENA_RADIUS, GATE_ANGLES } from './arena.js';
import { toFa } from './fx.js';

// ---------------------------------------------------------------------------
// Upgrade pool — shown as three cards after every cleared wave.
// ---------------------------------------------------------------------------
export const UPGRADES = [
  { id: 'damage', icon: '⚔️', name: 'تیزیِ فولاد', desc: '+۱۲٪ آسیب همهٔ ضربه‌ها' },
  { id: 'maxhp', icon: '❤️', name: 'جانِ دوباره', desc: '+۲۰ سلامت بیشینه و ۳۵ درمان' },
  { id: 'speed', icon: '🥾', name: 'سبک‌سار', desc: '+۷٪ سرعت حرکت' },
  { id: 'stamina', icon: '🌀', name: 'نفسِ عمیق', desc: '+۲۵٪ بازیابی نیرو' },
  { id: 'lifesteal', icon: '🩸', name: 'تشنگیِ نبرد', desc: '۵٪ آسیب به سلامت تبدیل می‌شود' },
  { id: 'atkspeed', icon: '⚡', name: 'دستِ تند', desc: '+۸٪ سرعت حمله' },
  { id: 'armor', icon: '🛡️', name: 'زرهٔ کهنه', desc: '۸٪ آسیب کمتر می‌گیری' },
  { id: 'crit', icon: '🎯', name: 'ضربهٔ کاری', desc: '+۱۰٪ شانس ضربهٔ بحرانی' },
];

function shuffle(a) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class WaveDirector {
  constructor(game) {
    this.game = game;
    this.wave = 0;
    this.kills = 0;
    this.runTime = 0;
    this.phase = 'idle'; // idle | spawning | fighting | clear | upgrade
    this.spawnQueue = [];
    this.spawnT = 0;
    this.spawnPause = 0;
    this.clearT = 0;
    this.elite = null;
    this.started = false;
    this.maxConcurrent = 6;
  }

  start(weaponId = 'sword') {
    for (const e of [...this.game.enemies]) this.game.removeEnemy(e);
    this.wave = 0;
    this.kills = 0;
    this.runTime = 0;
    this.elite = null;
    this.spawnQueue = [];
    this.phase = 'idle';
    this.started = true;
    this.maxConcurrent = this.game.isTouch ? 5 : 7;
    this.game.player.equipWeapon(weaponId);
    this.game.player.resetRunStats();
    this.nextWave(1);
  }

  stop() {
    this.started = false;
    this.phase = 'idle';
    this.spawnQueue = [];
  }

  nextWave(n) {
    this.wave = n;
    this.phase = 'spawning';
    this.spawnT = 0.9;
    this.spawnPause = 0;
    this.clearT = 0;
    this.elite = null;

    const isElite = n % 5 === 0;
    const total = Math.min(7, 2 + Math.floor((n - 1) / 2));
    const normals = isElite ? Math.max(2, total - 2) : total;
    const list = [];
    for (let i = 0; i < normals; i++) list.push({ elite: false });
    if (isElite) list.push({ elite: true });

    this.spawnQueue = shuffle(list);
    const game = this.game;
    game.state = 'playing';
    game.ui.setAttempts(`موج ${toFa(n)} — بی‌پایان`);
    game.ui.el.attemptChip.classList.remove('awake');
    game.ui.setBoss(null);
    game.ui.showWaveBanner(
      isElite ? `موج ${toFa(n)} — نخبه` : `موج ${toFa(n)}`,
      isElite ? 'سایهٔ برادر از دل تاریکی برمی‌خیزد' : 'سایه‌ها از دروازه‌ها بیرون می‌آیند…'
    );
    game.audio.setMood(isElite ? 'imperial2' : 'imperial');
    game.audio.bell(isElite ? 180 : 320, 0.055);
  }

  /** Spawn one shade at a gate far from the player. */
  spawnOne(spec) {
    const game = this.game;
    const player = game.player;
    let best = null;
    for (let tries = 0; tries < 6; tries++) {
      const ang = GATE_ANGLES[Math.floor(Math.random() * GATE_ANGLES.length)] +
        (Math.random() - 0.5) * 0.55;
      const r = ARENA_RADIUS - 1.35;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const d = Math.hypot(x - player.pos.x, z - player.pos.z);
      if (!best || d > best.d) best = { x, z, d };
      if (d > 6) break;
    }
    const n = this.wave;
    const opts = spec.elite
      ? {
          elite: true,
          hp: 230 + n * 42,
          damage: 16 + Math.round(n * 1.5),
          speed: 2.5 + Math.min(1.0, n * 0.04),
          scale: 1.28,
          spawnPos: best,
        }
      : {
          hp: 58 + n * 19,
          damage: 8 + Math.round(n * 1.25),
          speed: 2.55 + Math.min(1.15, n * 0.05),
          scale: 1.0,
          spawnPos: best,
        };
    const shade = new Shade(game.scene, game.prepared, game, opts);
    game.enemies.push(shade);
    if (spec.elite) {
      this.elite = shade;
      game.ui.setBoss(1, shade.name, 2);
    }
  }

  onKill(shade) {
    this.kills++;
    this.game.ui.setKills(this.kills);
    if (shade === this.elite) this.elite = null;
  }

  aliveCount() {
    return this.game.enemies.filter((e) => e.isShade && !e.dead).length;
  }

  update(dt) {
    if (!this.started) return;
    if (this.game.state !== 'playing') return;
    this.runTime += dt;

    if (this.phase === 'spawning') {
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.spawnQueue.length) {
        if (this.aliveCount() < this.maxConcurrent) {
          const spec = this.spawnQueue.shift();
          this.spawnOne(spec);
          this.spawnT = spec.elite ? 0.9 : 0.45;
        } else {
          this.spawnT = 0.25;
        }
      }
      if (!this.spawnQueue.length && this.spawnT <= 0) {
        this.phase = 'fighting';
      }
      return;
    }

    if (this.phase === 'fighting') {
      if (this.aliveCount() === 0) {
        this.phase = 'clear';
        this.clearT = 1.15;
        this.game.audio.bell(392, 0.05);
        this.game.ui.showWaveBanner('موج پاک شد', 'یک هدیه از تاریکی بردار');
        this.game.player.hp = Math.min(
          this.game.player.maxHp,
          this.game.player.hp + Math.round(this.game.player.maxHp * 0.15) + 10
        );
        this.game.player.stamina = this.game.player.maxStamina;
      }
      return;
    }

    if (this.phase === 'clear') {
      this.clearT -= dt;
      if (this.clearT <= 0) {
        this.phase = 'upgrade';
        this.offerUpgrades();
      }
    }
  }

  offerUpgrades() {
    const game = this.game;
    game.state = 'upgrade';
    this.phase = 'upgrade';
    if (document.pointerLockElement) document.exitPointerLock();
    const cards = shuffle(UPGRADES).slice(0, 3);
    game.ui.showUpgrades(cards, (id) => this.pickUpgrade(id));
  }

  pickUpgrade(id) {
    const game = this.game;
    game.player.applyUpgrade(id);
    game.ui.hideUpgrades();
    game.audio.bell(523, 0.055);
    game.ui.setHp(game.player.hp, game.player.maxHp);
    game.saveWaveRecord?.();
    game.state = 'playing';
    if (game.isTouch) game.requestFullscreen?.();
    this.nextWave(this.wave + 1);
  }

  summary() {
    return {
      wave: this.wave,
      kills: this.kills,
      time: Math.round(this.runTime),
    };
  }
}

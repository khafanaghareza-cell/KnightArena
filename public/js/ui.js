// ui.js — HUD bindings, boss bar, attempts chip, subtitles, letterbox, fades.
import * as THREE from 'three';
import { toFa } from './fx.js';

export class UI {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      hpFill: document.getElementById('hp-fill'),
      hpText: document.getElementById('hp-text'),
      stFill: document.getElementById('st-fill'),
      waveNum: document.getElementById('wave-num'),
      killsNum: document.getElementById('kills-num'),
      comboLine: document.getElementById('combo-line'),
      comboNum: document.getElementById('combo-num'),
      leftNum: document.getElementById('left-num'),
      hintLine: document.getElementById('hint-line'),
      waveBanner: document.getElementById('wave-banner'),
      titleScreen: document.getElementById('title-screen'),
      pauseScreen: document.getElementById('pause-screen'),
      deathScreen: document.getElementById('death-screen'),
      deathStats: document.getElementById('death-stats'),
      deathTitle: document.getElementById('death-title'),
      startBtn: document.getElementById('start-btn'),
      resumeBtn: document.getElementById('resume-btn'),
      retryBtn: document.getElementById('retry-btn'),
      loadingNote: document.getElementById('loading-note'),
      vignette: document.getElementById('vignette'),
      dmgLayer: document.getElementById('dmg-layer'),
      enemyBars: document.getElementById('enemy-bars'),
      loadFill: document.getElementById('load-fill'),
      loadBar: document.getElementById('load-bar'),
      loadError: document.getElementById('load-error'),
      loadErrorText: document.getElementById('load-error-text'),
      fpsChip: document.getElementById('fps-chip'),
      // story elements
      bossBar: document.getElementById('boss-bar'),
      bossFill: document.getElementById('boss-fill'),
      bossName: document.getElementById('boss-name'),
      attemptChip: document.getElementById('attempt-chip'),
      subtitle: document.getElementById('subtitle'),
      lbTop: document.getElementById('lb-top'),
      lbBottom: document.getElementById('lb-bottom'),
      fade: document.getElementById('fade'),
      cineSkip: document.getElementById('cine-skip'),
      victoryScreen: document.getElementById('victory-screen'),
      victoryStats: document.getElementById('victory-stats'),
      victoryBtn: document.getElementById('victory-btn'),
      titleAttempts: document.getElementById('title-attempts'),
      upgradeScreen: document.getElementById('upgrade-screen'),
      upgradeCards: document.getElementById('upgrade-cards'),
    };
    this._upgradeCb = null;
    this._lastHp = -1;
    this._lastSt = -1;
    this._bannerTimer = null;
    this._subTimer = null;
    this._qualityLabel = '';
  }

  showHud() { this.el.hud.classList.remove('hidden'); }
  hideHud() { this.el.hud.classList.add('hidden'); }

  setHp(v, max) {
    const pct = Math.max(0, Math.min(1, v / max));
    const p = Math.round(pct * 100);
    if (p !== this._lastHp) {
      this._lastHp = p;
      this.el.hpFill.style.width = p + '%';
      this.el.hpText.textContent = toFa(Math.round(v));
    }
  }
  setStamina(v, max) {
    const p = Math.round(Math.max(0, Math.min(1, v / max)) * 100);
    if (p !== this._lastSt) {
      this._lastSt = p;
      this.el.stFill.style.width = p + '%';
    }
  }
  setWave(n) { this.el.waveNum.textContent = toFa(n); }
  setKills(n) { this.el.killsNum.textContent = toFa(n); }
  setLeft(n) { this.el.leftNum.textContent = toFa(n); }
  setCombo(n) {
    if (n >= 2) {
      this.el.comboLine.classList.remove('hidden');
      this.el.comboNum.textContent = toFa(n);
      this.el.comboLine.style.animation = 'none';
      void this.el.comboLine.offsetWidth;
      this.el.comboLine.style.animation = '';
    } else {
      this.el.comboLine.classList.add('hidden');
    }
  }

  // ---------- story UI ----------
  setAttempts(text) {
    if (!this.el.attemptChip) return;
    if (!text) { this.el.attemptChip.classList.add('hidden'); return; }
    this.el.attemptChip.textContent = text;
    this.el.attemptChip.classList.remove('hidden');
  }

  setBoss(pct, name, phase) {
    if (!this.el.bossBar) return;
    if (pct == null) { this.el.bossBar.classList.add('hidden'); return; }
    this.el.bossBar.classList.remove('hidden');
    this.el.bossFill.style.width = Math.max(0, Math.min(1, pct)) * 100 + '%';
    if (name) this.el.bossName.textContent = name + (phase === 2 ? ' — خشمگین' : '');
    this.el.bossBar.classList.toggle('phase2', phase === 2);
  }

  subtitle(text, dur = 3.2) {
    if (!this.el.subtitle) return;
    clearTimeout(this._subTimer);
    if (!text) {
      this.el.subtitle.classList.remove('show');
      this.el.subtitle.style.opacity = '0';
      return;
    }
    this.el.subtitle.textContent = text;
    this.el.subtitle.classList.add('show');
    this.el.subtitle.style.opacity = '1';
    this._subTimer = setTimeout(() => {
      this.el.subtitle.classList.remove('show');
      this.el.subtitle.style.opacity = '0';
    }, dur * 1000);
  }

  letterbox(on) {
    if (!this.el.lbTop) return;
    this.el.lbTop.classList.toggle('on', on);
    this.el.lbBottom.classList.toggle('on', on);
    if (this.el.cineSkip) this.el.cineSkip.classList.toggle('show', on);
  }

  /** mode: 'black' | 'white' | 'clear' — instantly sets overlay color, fades opacity */
  fade(mode, durMs = 600) {
    if (!this.el.fade) return;
    const f = this.el.fade;
    if (mode === 'black') { f.style.background = '#000'; f.style.opacity = 1; f.style.transition = `opacity ${durMs}ms ease`; }
    else if (mode === 'white') { f.style.background = '#e8ecf4'; f.style.opacity = 1; f.style.transition = `opacity ${durMs}ms ease`; }
    else { // clear: fade out whatever is showing
      f.style.transition = `opacity ${durMs}ms ease`;
      f.style.opacity = 0;
    }
  }

  flashWhite(durMs = 400) {
    if (!this.el.fade) return;
    const f = this.el.fade;
    f.style.transition = 'none';
    f.style.background = '#e8ecf4';
    f.style.opacity = 0.85;
    requestAnimationFrame(() => {
      f.style.transition = `opacity ${durMs}ms ease`;
      f.style.opacity = 0;
    });
  }

  showCineSkip(show) {
    if (this.el.cineSkip) this.el.cineSkip.classList.toggle('show', show);
  }

  showWaveBanner(main, sub) {
    this.el.waveBanner.innerHTML = `${main}<div class="sub">${sub || ''}</div>`;
    this.el.waveBanner.classList.remove('hidden');
    this.el.waveBanner.style.animation = 'none';
    void this.el.waveBanner.offsetWidth;
    this.el.waveBanner.style.animation = '';
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this.el.waveBanner.classList.add('hidden'), 2600);
  }

  flashVignette() {
    this.el.vignette.classList.add('hurt');
    setTimeout(() => this.el.vignette.classList.remove('hurt'), 220);
  }

  showTitle() { this.el.titleScreen.classList.remove('hidden'); }
  hideTitle() { this.el.titleScreen.classList.add('hidden'); }
  showPause() { this.el.pauseScreen.classList.remove('hidden'); }
  hidePause() { this.el.pauseScreen.classList.add('hidden'); }

  showDeath(title, stats) {
    if (this.el.deathTitle && title) this.el.deathTitle.textContent = title;
    this.el.deathStats.textContent = stats || '';
    this.el.deathScreen.classList.remove('hidden');
    // automatic respawn note — the game never ends on death
    const auto = document.getElementById('death-auto');
    if (auto) {
      auto.classList.remove('hidden');
      auto.style.animation = 'none';
      void auto.offsetWidth;
      auto.style.animation = '';
    }
  }
  hideDeath() {
    this.el.deathScreen.classList.add('hidden');
    const auto = document.getElementById('death-auto');
    if (auto) auto.classList.add('hidden');
  }

  /** wave-clear reward picker (3 cards) */
  showUpgrades(cards, cb) {
    if (!this.el.upgradeScreen || !this.el.upgradeCards) { cb?.(cards[0]?.id); return; }
    this._upgradeCb = cb;
    this.el.upgradeCards.innerHTML = cards.map((c) =>
      `<button class="ucard" data-up="${c.id}">` +
      `<span class="uicon">${c.icon}</span>` +
      `<span class="uname">${c.name}</span>` +
      `<span class="udesc">${c.desc}</span>` +
      `</button>`
    ).join('');
    this.el.upgradeCards.querySelectorAll('.ucard').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.up;
        const fn = this._upgradeCb;
        this._upgradeCb = null;
        fn?.(id);
      });
    });
    this.el.upgradeScreen.classList.remove('hidden');
    this.el.upgradeScreen.style.animation = 'none';
    void this.el.upgradeScreen.offsetWidth;
    this.el.upgradeScreen.style.animation = '';
  }

  hideUpgrades() {
    if (this.el.upgradeScreen) this.el.upgradeScreen.classList.add('hidden');
    this._upgradeCb = null;
  }

  showVictory(statsHtml) {
    if (this.el.victoryStats) this.el.victoryStats.innerHTML = statsHtml;
    if (this.el.victoryScreen) this.el.victoryScreen.classList.remove('hidden');
  }
  hideVictory() { if (this.el.victoryScreen) this.el.victoryScreen.classList.add('hidden'); }

  setTitleAttempts(text) {
    if (this.el.titleAttempts) this.el.titleAttempts.textContent = text;
  }

  /** leaderboard / personal-records box on the title screen */
  renderRecords(html) {
    const box = document.getElementById('records-box');
    if (box) box.innerHTML = html || '';
  }

  setProgress(text) { this.el.loadingNote.textContent = text; }

  setLoadProgress(p, text) {
    if (this.el.loadFill) this.el.loadFill.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
    if (text && this.el.loadingNote) this.el.loadingNote.textContent = text;
    if (p >= 1 && this.el.fpsChip) this.el.fpsChip.classList.remove('off');
  }

  showLoadError(msg) {
    if (this.el.loadError) {
      this.el.loadErrorText.textContent = msg;
      this.el.loadError.classList.remove('hidden');
    }
    if (this.el.loadBar) this.el.loadFill.style.background = 'linear-gradient(90deg, #8a2018, #d95040)';
    this.setProgress('');
  }

  setQualityLabel(label) {
    this._qualityLabel = label;
    if (this.el.fpsChip && window.__fps !== undefined) this.setFps(window.__fps);
  }

  setFps(fps) {
    if (!this.el.fpsChip || this._qualityLabel === undefined) return;
    this.el.fpsChip.textContent = `${toFa(fps || 0)} قاب/ثانیه · کیفیت: ${this._qualityLabel || '—'}`;
  }
}

const _ebV = new THREE.Vector3();

export class EnemyBar {
  constructor(container) {
    this.el = document.createElement('div');
    this.el.className = 'ebar';
    this.fill = document.createElement('div');
    this.fill.className = 'efill';
    this.el.appendChild(this.fill);
    container.appendChild(this.el);
    this.dirty = true;
    this.lastPct = -1;
  }
  update(worldPos, camera, visible) {
    if (!visible) { this.el.style.display = 'none'; return; }
    const v = _ebV.copy(worldPos).project(camera);
    if (v.z > 1) { this.el.style.display = 'none'; return; }
    this.el.style.display = 'block';
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    this.el.style.left = x + 'px';
    this.el.style.top = y + 'px';
    if (this.dirty) {
      this.dirty = false;
    }
  }
  setPct(p) {
    const pct = Math.max(0, Math.min(1, p)) * 100;
    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.fill.style.width = pct + '%';
    }
  }
  destroy() {
    this.el.remove();
  }
}

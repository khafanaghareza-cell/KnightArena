// audio.js — procedural WebAudio SFX + layered music + narrator (soft male voice).
// The narrator now prefers REAL pre-rendered Persian voice files (Piper
// neural voice, velvet-processed) bundled in /audio/voice/*.mp3 — no robotic
// browser TTS. Optional real music mp3s can be dropped into /music/ to
// replace the two procedural themes.
const VOICE_MANIFEST = '/audio/voice/manifest.json';
const VOICE_DIR = '/audio/voice/';

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.windSource = null;
    this.windGain = null;
    // music state
    this.musGain = null;
    this.mood = 'none';
    this._musTimer = null;
    this._beatAt = 0;
    this._bellAt = 0;
    this._stepAt = 0;   // ostinato / motif cursor
    this._stepIdx = 0;
    this._barIdx = 0;
    this._droneVoices = [];
    // optional real music files (user drops mp3 into /music/)
    this.musicBuffers = new Map();
    this._fileSrc = null;
    this._fileSrcMood = null;
    // voice chain (narrator)
    this.voiceIn = null;
    this.voiceOut = null;
    this._voiceBankLoading = false;
  }
  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.buildVoiceChain();
    this.startAmbient();
    this.startMusic();
    this.tryLoadMusicFiles();
  }
  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
    if (m && 'speechSynthesis' in window) speechSynthesis.cancel();
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  noiseBuffer(dur = 1) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  startAmbient() {
    // low wind loop: filtered noise with slow LFO
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(4);
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 320;
    filt.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.master);
    src.start();
    lfo.start();
    this.windSource = src;
    this.windGain = gain;
  }

  // =========================================================================
  // VOICE CHAIN — warm "studio VO" treatment for the narrator files
  // =========================================================================
  buildVoiceChain() {
    const ctx = this.ctx;
    this.voiceIn = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6800;
    lp.Q.value = 0.6;
    const warm = ctx.createBiquadFilter();
    warm.type = 'peaking';
    warm.frequency.value = 240;
    warm.gain.value = 2.2;
    warm.Q.value = 0.9;
    this.voiceOut = ctx.createGain();
    this.voiceOut.gain.value = 1.15;
    this.voiceIn.connect(lp);
    lp.connect(warm);
    warm.connect(this.voiceOut);
    this.voiceOut.connect(this.master);
    // subtle plate reverb (synthetic IR)
    try {
      const conv = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 1.9);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 6.2));
        }
      }
      conv.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      warm.connect(conv);
      conv.connect(wet);
      wet.connect(this.master);
    } catch (e) { /* convolver optional */ }
  }

  // =========================================================================
  // OPTIONAL REAL MUSIC FILES — /music/menu.mp3 + /music/lobby.mp3
  // If the user drops these files in (server serves them), they replace the
  // two procedural themes.
  // =========================================================================
  async tryLoadMusicFiles() {
    if (!this.ctx) return;
    for (const name of ['menu', 'lobby']) {
      try {
        const res = await fetch(`/music/${name}.mp3`, { method: 'GET' });
        if (!res.ok) continue;
        const ab = await res.arrayBuffer();
        if (ab.byteLength < 20000) continue; // error page / empty
        const buf = await this.ctx.decodeAudioData(ab);
        this.musicBuffers.set(name, buf);
      } catch (e) { /* file absent — procedural theme stays */ }
    }
  }

  _stopFileSrc() {
    if (this._fileSrc) {
      try { this._fileSrc.stop(); } catch (e) { /* already stopped */ }
      try { this._fileSrc.disconnect(); } catch (e) { /* noop */ }
      this._fileSrc = null;
      this._fileSrcMood = null;
    }
  }

  _startFileSrc(bufferName) {
    const buf = this.musicBuffers.get(bufferName);
    if (!buf || !this.ctx || !this.musGain) return false;
    this._stopFileSrc();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musGain);
    src.start();
    this._fileSrc = src;
    this._fileSrcMood = bufferName;
    return true;
  }

  // =========================================================================
  // MUSIC — layered dark score (drone + heartbeat + pulse + sparse bells)
  // moods: requiem (menu) | imperial (duel) | imperial2 (phase 2) | mind |
  //        ending (bedroom) | victory | none
  // =========================================================================
  startMusic() {
    if (this.musGain) return;
    const ctx = this.ctx;
    this.musGain = ctx.createGain();
    this.musGain.gain.value = 0.0001;
    this.musGain.connect(this.master);
    const mkDrone = (freq, type, vol, filtHz) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filtHz;
      const g = ctx.createGain();
      g.gain.value = vol;
      o.connect(f); f.connect(g); g.connect(this.musGain);
      o.start();
      return { o, g };
    };
    this._droneVoices = [
      mkDrone(55.0, 'sawtooth', 0.055, 240),   // A1 body
      mkDrone(82.4, 'sawtooth', 0.038, 300),   // E2 fifth
      mkDrone(36.7, 'sine', 0.10, 120),        // sub weight
      mkDrone(110.0, 'triangle', 0.020, 500),  // faint octave shimmer
    ];
    // slow breathing LFO over the whole drone bed
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.5;
    lfo.connect(lfoG);
    for (const v of this._droneVoices) lfoG.connect(v.g.gain);
    lfo.start();
    this._beatAt = ctx.currentTime + 0.5;
    this._bellAt = ctx.currentTime + 2;
    this._stepAt = ctx.currentTime + 0.8;
    this._stepIdx = 0;
    this._barIdx = 0;
    this._musTimer = setInterval(() => this._musTick(), 160);
  }

  setMood(m) {
    if (this.mood === m) return;
    this.mood = m;
    if (!this.ctx || !this.musGain) return;
    const t = this.ctx.currentTime;
    const target = { none: 0.0001, requiem: 0.8, imperial: 0.95, imperial2: 1.15, duel: 1.0, phase2: 1.15, mind: 0.9, ending: 0.55, victory: 0.8, title: 0.85 }[m] ?? 0.5;
    this.musGain.gain.cancelScheduledValues(t);
    this.musGain.gain.setValueAtTime(Math.max(0.0001, this.musGain.gain.value), t);
    this.musGain.gain.linearRampToValueAtTime(target, t + 2.2);
    // reset melodic cursors on every mood switch
    this._stepAt = t + 0.5;
    this._stepIdx = 0;
    this._barIdx = 0;
    this._beatAt = t + 0.5;
    this._bellAt = t + 1.5;
    // real-file overrides: menu.mp3 on the title, lobby.mp3 in the arena
    this._stopFileSrc();
    if (m === 'requiem' && this.musicBuffers.has('menu')) { this._startFileSrc('menu'); return; }
    if ((m === 'imperial' || m === 'imperial2' || m === 'duel' || m === 'phase2') && this.musicBuffers.has('lobby')) { this._startFileSrc('lobby'); return; }
  }

  _tone(at, freq, { type = 'sawtooth', dur = 0.3, vol = 0.08, attack = 0.012, release = 0.14, filt = 2000, filtEnd = null, detune = 0, slideTo = null, dest = null } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + dur * 0.85);
    if (detune) o.detune.value = detune;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(filt, at);
    if (filtEnd) f.frequency.exponentialRampToValueAtTime(Math.max(60, filtEnd), at + dur);
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.setValueAtTime(vol * 0.85, at + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(f); f.connect(g); g.connect(dest || this.musGain);
    o.start(at); o.stop(at + dur + 0.08);
  }

  _noiseAt(at, dur, { band = 1800, Q = 1.2, vol = 0.12, dest = null } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(Math.max(0.3, dur + 0.05));
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = band;
    f.Q.value = Q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.musGain);
    src.start(at); src.stop(at + dur + 0.08);
  }

  _timpani(at, freq = 73.4, vol = 0.5) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, at);
    o.frequency.exponentialRampToValueAtTime(freq, at + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
    o.connect(g); g.connect(this.musGain);
    o.start(at); o.stop(at + 0.6);
  }

  // D-minor dark ostinato (the «requiem» menu theme) — hypnotic 8th-note
  // string pattern over toms + timpani, string swells rising every other bar.
  _requiemTick(ahead, now) {
    const STEP = 0.26;              // 8th at ~115bpm
    const PAT = [146.83, 146.83, 174.61, 146.83, 220.0, 174.61, 146.83, 130.81];
    const PAT2 = [146.83, 146.83, 174.61, 146.83, 233.08, 220.0, 174.61, 164.81];
    while (this._stepAt < ahead) {
      const at = this._stepAt;
      const i = this._stepIdx % 16;
      if (at > now - 0.1) {
        const f = i < 8 ? PAT[i] : (this._barIdx % 4 >= 2 ? PAT2[i - 8] : PAT[i - 8]);
        this._tone(at, f, { type: 'sawtooth', dur: STEP * 0.94, vol: 0.075, attack: 0.02, release: 0.09, filt: 2100 });
        this._tone(at, f / 2, { type: 'triangle', dur: STEP * 0.94, vol: 0.05, filt: 900 });
        if (i % 8 === 0) this._timpani(at, 73.42, 0.34);
        if (i % 8 === 4) this._noiseAt(at, 0.09, { band: 420, vol: 0.09 }); // tom
        // string swells from the second bar onwards
        if (i === 0 && this._barIdx >= 1) {
          const swell = this._barIdx % 4 >= 2 ? 440.0 : 349.23;
          this._tone(at, swell, { type: 'sawtooth', dur: STEP * 7.6, vol: 0.016 + Math.min(0.02, this._barIdx * 0.003), attack: STEP * 3.2, release: STEP * 2.4, filt: 1500 });
        }
        if (i === 0 && this._barIdx >= 5 && this._barIdx % 2 === 0) {
          this._tone(at, 880, { type: 'sine', dur: STEP * 7.4, vol: 0.012, attack: STEP * 3, release: STEP * 2.6, filt: 3000 });
        }
      }
      this._stepIdx++;
      if (this._stepIdx % 16 === 0) this._barIdx++;
      this._stepAt += STEP;
    }
  }

  // Imperial-march homage (the «imperial» arena theme) — brass motif,
  // march snare, timpani. dark=true (phase 2) adds the octave layer + speed.
  _imperialTick(ahead, now, dark) {
    const BEAT = dark ? 0.55 : 0.6;   // quarter note
    const G3 = 196.0, Eb3 = 155.56, Bb3 = 233.08;
    const UP = dark ? 2 : 1;
    // 16-beat loop, [startBeat, freq, durBeats]
    const PHRASE = [
      [0, G3, 0.75], [0.75, G3, 0.25], [1, G3, 1], [2, Eb3, 0.5], [2.5, Bb3, 0.5], [3, G3, 1.5],
      [4, Eb3, 0.5], [4.5, Bb3, 0.5], [5, G3, 0.75], [5.75, G3, 0.25], [6, G3, 1],
      [7, Eb3, 0.5], [7.5, Bb3, 0.5], [8, G3, 1.5],
      [10, G3, 0.75], [10.75, G3, 0.25], [11, G3, 1], [12, Eb3, 0.5], [12.5, Bb3, 0.5], [13, G3, 1.5],
      [14, Eb3, 0.5], [14.5, Bb3, 0.5], [15, Bb3, 1],
    ];
    const LOOP = 16; // beats
    let guard = 0;
    while (guard++ < 64) {
      const t0 = this._stepAt;
      let scheduled = false;
      for (const [b, f, d] of PHRASE) {
        const at = t0 + b * BEAT;
        if (at >= ahead) continue;
        if (at > now - 0.1) {
          const fq = f * (dark ? 1.0 : 1.0);
          this._tone(at, fq, { type: 'sawtooth', dur: d * BEAT * 0.96, vol: 0.085, attack: 0.014, release: 0.12, filt: dark ? 1500 : 1250, filtEnd: dark ? 700 : 850 });
          this._tone(at, fq, { type: 'sawtooth', dur: d * BEAT * 0.96, vol: 0.05, attack: 0.014, release: 0.12, filt: 1100, detune: dark ? 9 : 6 });
          if (dark) this._tone(at, fq * 2, { type: 'square', dur: d * BEAT * 0.9, vol: 0.022, attack: 0.02, release: 0.1, filt: 2400 });
          if (b % 4 === 0) this._timpani(at, 77.78, dark ? 0.5 : 0.4); // Eb2 timpani on downbeats
        }
        if (at >= now - 0.1) scheduled = true;
      }
      // march percussion across the loop
      for (let b = 0; b < LOOP; b++) {
        const at = t0 + b * BEAT;
        if (at >= ahead) continue;
        if (at > now - 0.1) {
          if (b % 2 === 0) this._timpani(at + 0.001, 51.91, 0.26); // low pulse
          if (b % 4 === 2) this._noiseAt(at, 0.09, { band: 2400, Q: 1.4, vol: dark ? 0.075 : 0.05 }); // snare
          if (b % 4 === 3.5) this._noiseAt(at + BEAT * 0.5, 0.05, { band: 2600, Q: 1.6, vol: 0.035 });
        }
      }
      this._stepAt += LOOP * BEAT;
      if (!scheduled && t0 > now) break;
    }
  }

  _musTick() {
    const ctx = this.ctx;
    if (!ctx || this.mood === 'none') return;
    const now = ctx.currentTime;
    const ahead = now + 0.45;
    if (this.mood === 'requiem') { this._requiemTick(ahead, now); return; }
    if (this.mood === 'imperial') { this._imperialTick(ahead, now, false); return; }
    if (this.mood === 'imperial2') { this._imperialTick(ahead, now, true); return; }
    if (this.mood === 'ending') { this._endingTick(ahead, now); return; }
    const cfg = {
      title:  { bpm: 0,  pulse: 0,   bellEvery: 7,  bellScale: [220, 261.6, 311.1, 392] },
      duel:   { bpm: 52, pulse: 0.5, bellEvery: 9,  bellScale: [196, 233, 277.2, 311] },
      phase2: { bpm: 74, pulse: 0.85, bellEvery: 12, bellScale: [196, 220, 261.6, 311] },
      mind:   { bpm: 38, pulse: 0.25, bellEvery: 6,  bellScale: [174.6, 207.7, 233, 311] },
      victory:{ bpm: 0,  pulse: 0,   bellEvery: 4,  bellScale: [261.6, 311, 392, 523] },
    }[this.mood];
    if (!cfg) return;
    // heartbeat: lub-dub
    if (cfg.bpm > 0) {
      const period = 60 / cfg.bpm;
      while (this._beatAt < ahead) {
        if (this._beatAt > now - 0.1) {
          this._thump(this._beatAt, 0.5 + cfg.pulse * 0.4);
          this._thump(this._beatAt + period * 0.32, 0.3 + cfg.pulse * 0.3);
        }
        this._beatAt += period;
      }
    }
    // sparse dark bells
    while (this._bellAt < ahead) {
      if (this._bellAt > now - 0.1) {
        const f = cfg.bellScale[Math.floor(Math.random() * cfg.bellScale.length)];
        this.bellAt(f, this._bellAt, 0.05 + Math.random() * 0.035);
      }
      this._bellAt += cfg.bellEvery * (0.75 + Math.random() * 0.6);
    }
  }

  // bedroom ending — fragile piano-ish arpeggio + warm room tone
  _endingTick(ahead, now) {
    const STEP = 0.62;
    const ARP = [220.0, 261.63, 329.63, 440.0, 329.63, 261.63];
    while (this._stepAt < ahead) {
      const at = this._stepAt;
      const i = this._stepIdx % 6;
      if (at > now - 0.1) {
        this._tone(at, ARP[i], { type: 'triangle', dur: 1.4, vol: 0.032, attack: 0.006, release: 0.9, filt: 2600 });
        if (i === 0) this._tone(at, 110, { type: 'sine', dur: 3.6, vol: 0.05, attack: 0.4, release: 1.6, filt: 500 });
      }
      this._stepIdx++;
      this._stepAt += STEP;
    }
  }

  _thump(at, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(62, at);
    o.frequency.exponentialRampToValueAtTime(34, at + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol * 0.16, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    o.connect(g); g.connect(this.musGain);
    o.start(at); o.stop(at + 0.2);
  }

  bellAt(freq, at, vol = 0.06) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * 1.503; // inharmonic partial -> bell
    const modG = ctx.createGain();
    modG.gain.value = freq * 0.4;
    mod.connect(modG);
    modG.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
    o.connect(g); g.connect(this.musGain);
    o.start(at); mod.start(at);
    o.stop(at + 3.4); mod.stop(at + 3.4);
  }
  bell(freq = 520, vol = 0.06) {
    if (!this.ctx) return;
    this.bellAt(freq, this.ctx.currentTime + 0.03, vol);
  }

  // =========================================================================
  // CINEMATIC one-shots
  // =========================================================================
  tinnitus(dur = 8, vol = 0.045) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, v] of [[7840, vol], [9320, vol * 0.55]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 1.2);
      g.gain.setValueAtTime(v, t + dur * 0.55);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      // shimmer
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.7;
      const lg = ctx.createGain();
      lg.gain.value = v * 0.3;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(this.master);
      o.start(t); lfo.start(t);
      o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    }
  }

  headache() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // pressure thud
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(88, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 220;
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.35);
    // pressure hiss
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.4);
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass'; bf.frequency.value = 2600; bf.Q.value = 0.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.06, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(bf); bf.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 0.4);
  }

  heartThump(vol = 0.4) {
    if (!this.ctx) return;
    this._thump(this.ctx.currentTime + 0.02, vol);
  }

  chainRattle(intensity = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const n = Math.round(4 + intensity * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + Math.random() * 0.28;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 2400 + Math.random() * 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * intensity, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1800;
      o.connect(f); f.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.07);
    }
    // dull iron drag
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.35);
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass'; bf.frequency.value = 700; bf.Q.value = 2.2;
    const dg = ctx.createGain();
    dg.gain.setValueAtTime(0.0001, t0);
    dg.gain.exponentialRampToValueAtTime(0.1 * intensity, t0 + 0.06);
    dg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    src.connect(bf); bf.connect(dg); dg.connect(this.master);
    src.start(t0); src.stop(t0 + 0.36);
  }

  chainCreak(intensity = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(420 + Math.random() * 120, t);
    o.frequency.linearRampToValueAtTime(300, t + 0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14 * intensity, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.6);
  }

  chainBreak() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    // big clank
    for (const [f, v, d] of [[186, 0.6, 0.5], [1310, 0.4, 0.32], [2400, 0.3, 0.22], [3800, 0.2, 0.14]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + d + 0.05);
    }
    // snap crack
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.3);
    const hf = ctx.createBiquadFilter();
    hf.type = 'highpass'; hf.frequency.value = 1200;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.7, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(hf); hf.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 0.3);
    // low boom + flying shrapnel pings
    this.shockwave(0.8);
    for (let i = 0; i < 6; i++) {
      const tt = t + 0.15 + Math.random() * 0.5;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2100 + Math.random() * 2400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05, tt);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.25);
      o.connect(g); g.connect(this.master);
      o.start(tt); o.stop(tt + 0.3);
    }
  }

  groan(pitch = 1, dur = 0.9, vol = 0.32) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(98 * pitch, t);
    o.frequency.linearRampToValueAtTime(72 * pitch, t + dur * 0.75);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibG = ctx.createGain();
    vibG.gain.value = 3.5;
    vib.connect(vibG); vibG.connect(o.frequency);
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass'; f1.frequency.value = 480; f1.Q.value = 1.6;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'lowpass'; f2.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.master);
    o.start(t); vib.start(t);
    o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }

  /** Muffled male speech-like murmur (used when no Persian TTS voice exists). */
  murmur(durSec = 2.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    let t = ctx.currentTime + 0.05;
    const end = t + durSec;
    const basePitch = 104 + Math.random() * 16;
    while (t < end) {
      const syll = 0.075 + Math.random() * 0.09;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(basePitch * (0.86 + Math.random() * 0.32), t);
      o.frequency.linearRampToValueAtTime(basePitch * (0.8 + Math.random() * 0.24), t + syll);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + syll * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + syll);
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = 560 + Math.random() * 320;
      f1.Q.value = 1.3;
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = 1500;
      o.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + syll + 0.02);
      t += syll + (Math.random() < 0.22 ? 0.16 : 0.025);
    }
  }

  bossRoar() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    for (const [f, v] of [[64, 0.5], [81, 0.36], [108, 0.22]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.18, t);
      o.frequency.linearRampToValueAtTime(f * 0.8, t + 1.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass'; f2.frequency.value = 640;
      o.connect(f2); f2.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 1.3);
    }
    // breathy noise growl
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(1.3);
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass'; bf.frequency.value = 300; bf.Q.value = 1.1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.28, t + 0.2);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    src.connect(bf); bf.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 1.3);
  }

  shockwave(vol = 0.7) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.85);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.8);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.6);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.6, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(f); f.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 0.8);
  }

  awakenFlash() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    for (const [f, v, d] of [[523.3, 0.14, 2.6], [784, 0.1, 2.2], [1046.5, 0.07, 1.8], [1568, 0.05, 1.2]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + d + 0.1);
    }
    this.shockwave(0.5);
  }

  telegraphCue() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 620;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    g.gain.setValueAtTime(0.05, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1400;
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.35);
  }

  bashShield() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.22);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.15);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.3, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    src.connect(f); f.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 0.16);
  }

  // --- combat one-shots -----------------------------------------------------
  swing(pitch = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.3);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 1.6;
    filt.frequency.setValueAtTime(1400 * pitch, t);
    filt.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.3);
  }
  hit(big = false) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.2);
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = big ? 900 : 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.7 : 0.45, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.2);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(big ? 130 : 170, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.16);
    const og = ctx.createGain();
    og.gain.setValueAtTime(big ? 0.9 : 0.6, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(og); og.connect(this.master);
    o.start(t); o.stop(t + 0.2);
  }
  parry() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, d, a] of [[1980, 0.35, 0.5], [2960, 0.28, 0.3], [5230, 0.16, 0.16]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(a, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + d + 0.05);
    }
    this.hit(false);
  }
  block() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.2);
  }
  dodge() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.4);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(500, t);
    filt.frequency.exponentialRampToValueAtTime(900, t + 0.2);
    filt.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.4);
  }
  hurt() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 700;
    o.connect(filt); filt.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.25);
  }
  death() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.85);
  }
  waveHorn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, a] of [[98, 0.35], [196, 0.18], [147, 0.1]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a, t + 0.25);
      g.gain.setValueAtTime(a, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(filt); filt.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 1.7);
    }
  }
  spawnWhoosh() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.5);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(200, t);
    filt.frequency.exponentialRampToValueAtTime(1600, t + 0.35);
    filt.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.5);
  }
  step() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.08);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.1);
  }

  // =========================================================================
  // CINEMATIC SFX — rifle / bird / bedroom ending
  // =========================================================================
  gunshot() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    // muzzle crack
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.3);
    const hf = ctx.createBiquadFilter();
    hf.type = 'highpass'; hf.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.95, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(hf); hf.connect(ng); ng.connect(this.master);
    src.start(t); src.stop(t + 0.3);
    // body boom
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.45);
    // tail slap-back
    this._noiseAt(t + 0.18, 0.5, { band: 500, Q: 0.8, vol: 0.18 });
  }

  gunDraw() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    for (const [dt, f, v] of [[0, 1400, 0.12], [0.09, 900, 0.1], [0.21, 2200, 0.14]]) {
      const t = t0 + dt;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'highpass'; f2.frequency.value = 800;
      o.connect(f2); f2.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.07);
    }
    this._noiseAt(t0, 0.22, { band: 900, Q: 1.6, vol: 0.1 });
  }

  glassShatter() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    // crash burst
    this._noiseAt(t0, 0.3, { band: 3400, Q: 0.7, vol: 0.5 });
    this._noiseAt(t0, 0.18, { band: 800, Q: 0.9, vol: 0.3 });
    // falling shards — random bright pings
    for (let i = 0; i < 9; i++) {
      const tt = t0 + 0.05 + Math.random() * 0.7;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2400 + Math.random() * 3800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06 + Math.random() * 0.05, tt);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.14 + Math.random() * 0.2);
      o.connect(g); g.connect(this.master);
      o.start(tt); o.stop(tt + 0.4);
    }
  }

  wingFlap(vol = 0.3) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < 5; i++) {
      const t = t0 + i * 0.13;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.1);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * (1 - i * 0.14), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t); src.stop(t + 0.12);
    }
  }

  gasp() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    // sharp intake — rising filtered noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.28);
    f.Q.value = 1.3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.5);
    // shaky exhale
    this._noiseAt(t + 0.5, 0.5, { band: 1100, Q: 1.1, vol: 0.16 });
  }

  doorCreak() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(320, t);
    o.frequency.linearRampToValueAtTime(520, t + 0.7);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 1.0);
  }

  bedCreak() {
    if (!this.ctx) return;
    this.chainCreak(0.5);
  }

  topSpin() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    // spinning hum with a slow wobble
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(620, t);
    const wob = ctx.createOscillator();
    wob.frequency.value = 5.3;
    const wobG = ctx.createGain();
    wobG.gain.value = 26;
    wob.connect(wobG); wobG.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.4);
    g.gain.setValueAtTime(0.05, t + 6.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 11.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 2400;
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); wob.start(t);
    o.stop(t + 12); wob.stop(t + 12);
  }

  transformSting() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.02;
    for (const [f, v, d] of [[110, 0.4, 1.4], [220, 0.25, 1.2], [58, 0.5, 1.6]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(f, t + d * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass'; f2.frequency.value = 900;
      o.connect(f2); f2.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + d + 0.1);
    }
    this.shockwave(0.45);
  }
}

// ---------------------------------------------------------------------------
// VoiceBank — pre-rendered Persian narrator lines (Piper neural male voice,
// velvet-processed in build). Falls back to browser TTS / murmur if missing.
// ---------------------------------------------------------------------------
export class VoiceBank {
  constructor(audio) {
    this.audio = audio;
    this.buffers = new Map();
    this.loaded = false;
  }
  async load() {
    if (this.loaded || this._loading) return;
    this._loading = true;
    try {
      const res = await fetch(VOICE_MANIFEST);
      if (!res.ok) throw new Error('no manifest');
      const manifest = await res.json();
      const keys = Object.keys(manifest);
      await Promise.all(keys.map(async (key) => {
        try {
          const r = await fetch(VOICE_DIR + key + '.mp3');
          if (!r.ok) return;
          const ab = await r.arrayBuffer();
          const buf = await this.audio.ctx.decodeAudioData(ab);
          this.buffers.set(key, buf);
        } catch (e) { /* skip missing line */ }
      }));
      this.loaded = this.buffers.size > 0;
    } catch (e) {
      this.loaded = false;
    } finally {
      this._loading = false;
    }
  }
  has(key) { return this.buffers.has(key); }
  /** play a line through the velvet voice chain; returns duration in seconds */
  play(key, { vol = 1.0, rate = 1.0 } = {}) {
    const buf = this.buffers.get(key);
    if (!buf || !this.audio.ctx) return 0;
    const ctx = this.audio.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(this.audio.voiceIn);
    src.start();
    return buf.duration / rate;
  }
}

// ---------------------------------------------------------------------------
// Narrator — soft, deep male voice reading the dialogue (fa-IR).
// Priority: bundled voice files (real Persian neural voice, NOT the robotic
// browser voice) -> browser speechSynthesis fa voice -> muffled murmur.
// ---------------------------------------------------------------------------
export class Narrator {
  constructor(audio) {
    this.audio = audio;
    this.enabled = true;
    this.bank = new VoiceBank(audio);
    this.hasTTS = 'speechSynthesis' in window;
    this.faVoice = null;
    this.voiceName = '';
    if (this.hasTTS) {
      const pick = () => {
        try {
          const vs = speechSynthesis.getVoices();
          const fa = vs.filter((v) => /^fa|^pes/i.test(v.lang));
          this.faVoice = fa[0] || null;
          this.voiceName = this.faVoice ? this.faVoice.name : '';
        } catch (e) { /* noop */ }
      };
      pick();
      speechSynthesis.onvoiceschanged = pick;
    }
  }
  /** returns 'file' | 'tts' | 'murmur' | 'off' */
  speak(text, { pitch = 0.72, rate = 0.84 } = {}) {
    if (!this.enabled) return 'off';
    if (this.hasTTS && this.faVoice) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.voice = this.faVoice;
        u.lang = 'fa-IR';
        u.pitch = pitch; // deep, velvety
        u.rate = rate;
        u.volume = 1.0;
        speechSynthesis.speak(u);
        return 'tts';
      } catch (e) { /* fall through */ }
    }
    // fallback: muffled male murmur matching roughly the line length
    if (this.audio) {
      const dur = Math.min(6.5, 0.5 + text.length * 0.052);
      this.audio.murmur(dur);
    }
    return 'murmur';
  }
  /** preferred entry: play the bundled voice line by key; returns duration (s) or 0 */
  speakKey(key, { vol = 1.0, rate = 1.0 } = {}) {
    if (!this.enabled) return 0;
    if (this.bank.loaded && this.bank.has(key)) {
      return this.bank.play(key, { vol, rate });
    }
    return 0;
  }
  setMuted(m) { this.enabled = !m; if (m && this.hasTTS) speechSynthesis.cancel(); }
  stop() { if (this.hasTTS) speechSynthesis.cancel(); }
}

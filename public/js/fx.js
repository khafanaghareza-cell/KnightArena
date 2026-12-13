// fx.js — combat effects: sparks, sword trail, hit flash light, damage numbers, camera shake, hitstop.
import * as THREE from 'three';

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW_TEX = makeGlowTexture();

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
export function toFa(n) {
  return String(n).replace(/\d/g, (d) => FA_DIGITS[+d]);
}

// ------------------------------------------------------------- sparks
class SparkPool {
  constructor(scene, count = 170) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this._wasIdle = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xffc060, size: 0.09, map: GLOW_TEX, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < count; i++) { this.life[i] = 0; this.pos[i * 3 + 1] = -50; }
  }
  burst(p, n = 14, speed = 3.4, color = 0xffc060) {
    this.mat.color.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.9);
      this.vel[i * 3] = Math.cos(a) * Math.sin(e) * s;
      this.vel[i * 3 + 1] = Math.cos(e) * s * 0.8 + 1.2;
      this.vel[i * 3 + 2] = Math.sin(a) * Math.sin(e) * s;
      this.life[i] = this.maxLife[i] = 0.25 + Math.random() * 0.35;
    }
  }
  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] > 0) {
        alive++;
        this.life[i] -= dt;
        this.vel[i * 3 + 1] -= 9.5 * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt;
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        if (this.pos[i * 3 + 1] < 0.02) { this.pos[i * 3 + 1] = 0.02; this.vel[i * 3 + 1] *= -0.4; this.vel[i * 3] *= 0.7; this.vel[i * 3 + 2] *= 0.7; }
        if (this.life[i] <= 0) this.pos[i * 3 + 1] = -50;
      }
    }
    this.points.visible = alive > 0;
    if (alive === 0 && this._wasIdle) return; // skip attribute upload while idle
    this._wasIdle = alive === 0;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.mat.opacity = alive > 0 ? 0.95 : 0;
  }
}

// ------------------------------------------------------------- dust puff
class DustPool {
  constructor(scene, count = 60) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this._wasIdle = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0x6a6455, size: 0.18, map: GLOW_TEX, transparent: true, opacity: 0.4, depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < count; i++) { this.life[i] = 0; this.pos[i * 3 + 1] = -50; }
  }
  puff(p, n = 10) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.pos[i * 3] = p.x + (Math.random() - 0.5) * 0.4;
      this.pos[i * 3 + 1] = 0.06 + Math.random() * 0.25;
      this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.4;
      const a = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 1.4;
      this.vel[i * 3] = Math.cos(a) * s;
      this.vel[i * 3 + 1] = 0.5 + Math.random() * 0.8;
      this.vel[i * 3 + 2] = Math.sin(a) * s;
      this.life[i] = 0.5 + Math.random() * 0.5;
    }
  }
  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] > 0) {
        alive++;
        this.life[i] -= dt;
        this.vel[i * 3] *= 1 - 2.4 * dt;
        this.vel[i * 3 + 2] *= 1 - 2.4 * dt;
        this.vel[i * 3 + 1] -= 1.1 * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt;
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        if (this.life[i] <= 0) this.pos[i * 3 + 1] = -50;
      }
    }
    this.points.visible = alive > 0;
    if (alive === 0 && this._wasIdle) return; // skip attribute upload while idle
    this._wasIdle = alive === 0;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// ------------------------------------------------------------- sword trail
class Trail {
  constructor(scene, maxSegs = 26) {
    this.maxSegs = maxSegs;
    this.count = 0;
    // ribbon: 2 verts per sample, triangles between consecutive samples
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(maxSegs * 2 * 3);
    this.alphas = new Float32Array(maxSegs * 2);
    const idx = [];
    for (let i = 0; i < maxSegs - 1; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      idx.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0x9fd4ff) } },
      vertexShader: `
        attribute float aAlpha;
        varying float vAlpha;
        void main(){ vAlpha = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
      `,
      fragmentShader: `
        varying float vAlpha;
        uniform vec3 uColor;
        void main(){ gl_FragColor = vec4(uColor, vAlpha * 0.85); }
      `,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.tipPts = [];
    this.midPts = [];
    this.active = false;
  }
  begin() { this.active = true; this.tipPts = []; this.midPts = []; }
  end() { this.active = false; }
  sample(tip, mid) {
    if (!this.active) return;
    this.tipPts.push(tip.clone());
    this.midPts.push(mid.clone());
    if (this.tipPts.length > this.maxSegs) { this.tipPts.shift(); this.midPts.shift(); }
    this.rebuild();
  }
  fade(dt) {
    if (this.tipPts.length && !this.active) {
      if (this.tipPts.length > 1) { this.tipPts.shift(); this.midPts.shift(); this.rebuild(); }
      else { this.mesh.visible = false; }
    }
  }
  rebuild() {
    const n = this.tipPts.length;
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const t = this.tipPts[i], m = this.midPts[i];
      this.positions[i * 6 + 0] = t.x; this.positions[i * 6 + 1] = t.y; this.positions[i * 6 + 2] = t.z;
      this.positions[i * 6 + 3] = m.x; this.positions[i * 6 + 4] = m.y; this.positions[i * 6 + 5] = m.z;
      const a = (i / (n - 1));
      this.alphas[i * 2] = a; this.alphas[i * 2 + 1] = a;
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

// ------------------------------------------------------------- floating damage numbers (HTML)
class DamageNumbers {
  constructor(layer) {
    this.layer = layer;
    this.pool = [];
    this.cam = null;
  }
  setCamera(cam) { this.cam = cam; }
  spawn(worldPos, text, cls = '') {
    if (!this.cam) return;
    const v = worldPos.clone().project(this.cam);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    let el = this.pool.pop();
    if (!el) {
      el = document.createElement('div');
      this.layer.appendChild(el);
    }
    el.className = 'dmg-num ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.animation = 'none';
    void el.offsetWidth; // restart animation
    el.style.animation = '';
    const kill = () => {
      el.style.display = 'none';
      this.pool.push(el);
    };
    el.addEventListener('animationend', kill, { once: true });
  }
}

// ------------------------------------------------------------- camera shake
class CameraShake {
  constructor() {
    this.trauma = 0;
  }
  add(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    return this.trauma * this.trauma;
  }
  get offset() {
    const t = this.trauma * this.trauma;
    const s = 0.30;
    return {
      x: (Math.random() - 0.5) * 2 * s * t,
      y: (Math.random() - 0.5) * 2 * s * t,
      z: (Math.random() - 0.5) * 2 * s * t,
    };
  }
}

// ------------------------------------------------------------- manager
export class FX {
  constructor(scene, dmgLayer) {
    this.sparks = new SparkPool(scene);
    this.dust = new DustPool(scene);
    this.trail = new Trail(scene);
    this.dmg = new DamageNumbers(dmgLayer);
    this.shake = new CameraShake();
    this.flash = new THREE.PointLight(0xffb060, 0, 6, 2);
    scene.add(this.flash);
    this.flashLife = 0;
    // global time control
    this.timeScale = 1;
    this.hitstopTime = 0;
    this.slowmoTime = 0;
  }
  hitstop(dur = 0.055) { this.hitstopTime = Math.max(this.hitstopTime, dur); }
  slowmo(dur = 0.35) { this.slowmoTime = Math.max(this.slowmoTime, dur); }
  flashAt(pos, color = 0xffb060, intensity = 30) {
    this.flash.position.copy(pos);
    this.flash.color.set(color);
    this.flash.intensity = intensity;
    this.flashLife = 0.12;
  }
  hitSparks(pos, big = false) {
    this.sparks.burst(pos, big ? 22 : 12, big ? 4.5 : 3.2);
    this.flashAt(pos);
    this.shake.add(big ? 0.5 : 0.3);
    this.hitstop(big ? 0.07 : 0.045);
  }
  parryFx(pos) {
    this.sparks.burst(pos, 26, 5, 0xbfe8ff);
    this.flashAt(pos, 0xbfe8ff, 44);
    this.shake.add(0.45);
    this.slowmo(0.4);
    this.hitstop(0.08);
  }
  deathFx(pos) {
    this.sparks.burst(pos, 30, 3.2, 0xff5030);
    this.dust.puff(pos, 14);
  }
  /** expanding crimson ring on the ground (boss phase-2 shockwave) */
  shockwaveRing(pos, color = 0xff2a18) {
    this.sparks.burst(pos, 26, 6.5, color);
    this.flashAt(pos, color, 50);
    this.shake.add(0.9);
    this.hitstop(0.08);
  }
  dodgeFx(pos) { this.dust.puff(pos, 12); }
  spawnFx(pos) { this.dust.puff(pos, 16); }
  update(dt, camera) {
    // time control
    if (this.hitstopTime > 0) {
      this.hitstopTime -= dt;
      this.timeScale = 0.04;
    } else if (this.slowmoTime > 0) {
      this.slowmoTime -= dt;
      this.timeScale = 0.35;
    } else {
      this.timeScale = 1;
    }
    const fdt = dt;
    this.sparks.update(fdt);
    this.dust.update(fdt);
    this.trail.fade(fdt);
    if (this.flashLife > 0) {
      this.flashLife -= fdt;
      this.flash.intensity = Math.max(0, this.flash.intensity - fdt * 260);
    }
  }
}

// arena.js — dark-fantasy colosseum environment, fully procedural (no external assets).
import * as THREE from 'three';

export const ARENA_RADIUS = 12.0;      // playable clamp radius
export const WALL_RADIUS = 13.4;
export const GATE_ANGLES = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];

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
  const t = new THREE.CanvasTexture(c);
  return t;
}
const GLOW_TEX = makeGlowTexture();

function mulberry(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- floor texture
function makeFloorTexture() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = mulberry(1337);

  g.fillStyle = '#23242a';
  g.fillRect(0, 0, S, S);

  // large stone slabs: concentric arcs with radial joints
  const cx = S / 2, cy = S / 2;
  const rings = 7;
  for (let r = 0; r < rings; r++) {
    const r0 = (r / rings) * (S / 2);
    const r1 = ((r + 1) / rings) * (S / 2);
    const segs = 10 + r * 2;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const shade = 30 + rand() * 26;
      g.fillStyle = `rgb(${shade},${shade + 2},${shade + 7})`;
      g.beginPath();
      g.arc(cx, cy, r1 + 1, a0, a1);
      g.arc(cx, cy, r0, a1, a0, true);
      g.closePath();
      g.fill();
      // slab noise
      for (let i = 0; i < 90; i++) {
        const ang = a0 + rand() * (a1 - a0);
        const rr = r0 + rand() * (r1 - r0);
        const x = cx + Math.cos(ang) * rr;
        const y = cy + Math.sin(ang) * rr;
        const v = rand() * 26 - 13;
        g.fillStyle = `rgba(${90 + v},${90 + v},${100 + v},${0.10 + rand() * 0.12})`;
        const size = 2 + rand() * 5;
        g.fillRect(x, y, size, size);
      }
      // dark joints
      g.strokeStyle = 'rgba(8,8,10,0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, r0, a0, a1);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
      g.lineTo(cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1);
      g.stroke();
    }
  }

  // cracks
  g.strokeStyle = 'rgba(10,10,12,0.8)';
  for (let i = 0; i < 26; i++) {
    g.lineWidth = 1 + rand() * 1.5;
    g.beginPath();
    let x = rand() * S, y = rand() * S;
    g.moveTo(x, y);
    const steps = 5 + rand() * 8;
    for (let s = 0; s < steps; s++) {
      x += (rand() - 0.5) * 70;
      y += (rand() - 0.5) * 70;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // vignette darkening toward rim
  const grad = g.createRadialGradient(cx, cy, S * 0.30, cx, cy, S * 0.52);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------- sky dome
function makeSky() {
  const geo = new THREE.SphereGeometry(110, 24, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x030509) },
      mid: { value: new THREE.Color(0x0a101d) },
      horizon: { value: new THREE.Color(0x33220f) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      void main(){
        float h = normalize(vPos).y;
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.25, h));
        col = mix(col, top, smoothstep(0.2, 0.75, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function makeStars(particleScale) {
  const N = Math.max(300, Math.round(650 * particleScale));
  const pos = new Float32Array(N * 3);
  const rand = mulberry(777);
  for (let i = 0; i < N; i++) {
    // random direction on upper hemisphere
    const az = rand() * Math.PI * 2;
    const el = Math.asin(rand() * 0.95 + 0.05);
    const r = 100;
    pos[i * 3] = Math.cos(az) * Math.cos(el) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xbfc8e8, size: 0.7, sizeAttenuation: true,
    transparent: true, opacity: 0.85, fog: false,
  });
  return new THREE.Points(geo, mat);
}

// ---------------------------------------------------------------- flames (torch fire particles)
class Flame {
  constructor(count = 26) {
    this.count = count;
    const pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    for (let i = 0; i < count; i++) this.reset(i, pos, true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xff9a3c, size: 0.2, map: GLOW_TEX, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.time = 0;
  }
  reset(i, pos, randomPhase) {
    pos[i * 3] = (Math.random() - 0.5) * 0.12;
    pos[i * 3 + 1] = randomPhase ? Math.random() * 0.5 : Math.random() * 0.1;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
    this.vel[i * 3] = (Math.random() - 0.5) * 0.22;
    this.vel[i * 3 + 1] = 0.75 + Math.random() * 0.6;
    this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    this.life[i] = 0.35 + Math.random() * 0.4;
  }
  update(dt) {
    this.time += dt;
    const posAttr = this.points.geometry.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.reset(i, arr, false); continue; }
      arr[i * 3] += this.vel[i * 3] * dt;
      arr[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] -= 0.4 * dt;
    }
    posAttr.needsUpdate = true;
    const s = 0.15 + Math.sin(this.time * 11) * 0.02 + Math.sin(this.time * 23) * 0.012;
    this.points.material.size = Math.max(0.1, s);
  }
}

// ---------------------------------------------------------------- torch assembly
function makeTorch(withLight) {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1f1c18, metalness: 0.6, roughness: 0.7 });
  const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), ironMat);
  bracket.rotation.x = Math.PI / 2.6;
  bracket.position.set(0, 0.22, 0.18);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.07, 0.16, 10), ironMat);
  bowl.position.set(0, 0.5, 0.34);
  g.add(bracket, bowl);
  const flame = new Flame(18);
  flame.points.position.set(0, 0.56, 0.34);
  g.add(flame.points);
  g.userData.flame = flame;
  if (withLight) {
    const light = new THREE.PointLight(0xff8c3a, 22, 9, 2.0);
    light.position.set(0, 0.85, 0.34);
    g.add(light);
    g.userData.light = light;
    g.userData.baseIntensity = 22;
  }
  return g;
}

// ---------------------------------------------------------------- environment map (PMREM) for metal reflections
export function buildEnvironment(renderer, scene) {
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(0x060a14) },
      mid: { value: new THREE.Color(0x11141f) },
      horizon: { value: new THREE.Color(0x2b1d10) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      void main(){
        float h = normalize(vP).y;
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.3, h));
        col = mix(col, top, smoothstep(0.25, 0.8, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geo, mat));
  // warm torch glows around horizon
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff8c3a });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const g = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 12), glowMat);
    g.position.set(Math.cos(a) * 38, 3 + Math.sin(i * 2.3) * 2, Math.sin(a) * 38);
    envScene.add(g);
  }
  // cool moon
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xaec2ee });
  const mg = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 16), moonMat);
  mg.position.set(-30, 26, -20);
  envScene.add(mg);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.02).texture;
  pmrem.dispose();
  scene.environment = envTex;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.5;
  return envTex;
}

// ---------------------------------------------------------------- build everything
export function buildArena(scene, particleScale = 1) {
  const rand = mulberry(4242);
  const group = new THREE.Group();
  scene.add(group);
  const _pv = new THREE.Vector3();
  const _ps = new THREE.Vector3(1, 1, 1);
  const _pe = new THREE.Euler();

  // --- floor
  const floorTex = makeFloorTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex, color: 0xffffff, roughness: 0.94, metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(WALL_RADIUS - 0.4, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // --- glowing rune ring at center
  const runeMat = new THREE.MeshBasicMaterial({
    color: 0xff7a28, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const runeRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.55, 64, 1), runeMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.02;
  group.add(runeRing);
  const runeRing2 = new THREE.Mesh(new THREE.RingGeometry(4.1, 4.16, 64, 1), runeMat);
  runeRing2.rotation.x = -Math.PI / 2;
  runeRing2.position.y = 0.02;
  group.add(runeRing2);
  const runeRing3 = new THREE.Mesh(new THREE.RingGeometry(2.9, 2.94, 48, 1), runeMat);
  runeRing3.rotation.x = -Math.PI / 2;
  runeRing3.position.y = 0.02;
  group.add(runeRing3);

  // --- outer ground disc (dark, fades into fog)
  const outerGround = new THREE.Mesh(
    new THREE.CircleGeometry(60, 48),
    new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 1, metalness: 0 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.02;
  group.add(outerGround);

  // --- arena wall: two rows of stone blocks with 4 gates
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.92, metalness: 0.08 });
  const isGateAngle = (a) => GATE_ANGLES.some((g) => {
    let d = Math.abs(((a - g) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    return d > Math.PI - 0.16;
  });
  const nBlocks = 108;
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const row1 = new THREE.InstancedMesh(blockGeo, stoneMat, nBlocks * 2);
  const row2 = new THREE.InstancedMesh(blockGeo, stoneMat, nBlocks * 2);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  let i1 = 0, i2 = 0;
  for (let i = 0; i < nBlocks; i++) {
    const a = (i / nBlocks) * Math.PI * 2;
    if (isGateAngle(a)) continue;
    for (const side of [-1, 1]) {
      const aa = a + side * 0.004;
      // lower row
      const s1 = 0.80 + rand() * 0.10;
      m.compose(
        new THREE.Vector3(Math.cos(aa) * WALL_RADIUS, 0.62, Math.sin(aa) * WALL_RADIUS),
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -aa),
        new THREE.Vector3(s1 * 0.9, 1.2, 0.52)
      );
      row1.setMatrixAt(i1, m);
      col.setHSL(0.08 + rand() * 0.02, 0.05, 0.24 + rand() * 0.05);
      row1.setColorAt(i1, col);
      i1++;
      // upper row (crenellation)
      const s2 = 0.80 + rand() * 0.10;
      m.compose(
        new THREE.Vector3(Math.cos(aa) * (WALL_RADIUS + 0.28), 1.85, Math.sin(aa) * (WALL_RADIUS + 0.28)),
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -aa),
        new THREE.Vector3(s2 * 0.62, 0.9, 0.5)
      );
      row2.setMatrixAt(i2, m);
      col.setHSL(0.08, 0.05, 0.20 + rand() * 0.05);
      row2.setColorAt(i2, col);
      i2++;
    }
  }
  row1.count = i1; row2.count = i2;
  row1.castShadow = true; row1.receiveShadow = true;
  row2.castShadow = true;
  group.add(row1, row2);

  // inner wall liner (smooth dark ring behind blocks)
  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(WALL_RADIUS + 0.7, WALL_RADIUS + 0.7, 3.1, 72, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 1, metalness: 0, side: THREE.BackSide })
  );
  liner.position.y = 1.55;
  group.add(liner);

  // --- pillars + torches (8 pillars, 4 of them carry real lights — perf)
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x454850, roughness: 0.85, metalness: 0.1 });
  const torches = [];
  const pillarTorches = [];
  const shaftGeo = new THREE.CylinderGeometry(0.34, 0.42, 3.0, 10);
  const capGeo = new THREE.BoxGeometry(1.0, 0.22, 1.0);
  const baseGeo = new THREE.BoxGeometry(1.1, 0.26, 1.1);
  const shafts = new THREE.InstancedMesh(shaftGeo, pillarMat, 8);
  const caps = new THREE.InstancedMesh(capGeo, pillarMat, 8);
  const bases = new THREE.InstancedMesh(baseGeo, pillarMat, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (WALL_RADIUS - 1.1);
    const pz = Math.sin(a) * (WALL_RADIUS - 1.1);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m.compose(_pv.set(px, 1.5, pz), q, _ps); shafts.setMatrixAt(i, m);
    m.compose(_pv.set(px, 3.1, pz), q, _ps); caps.setMatrixAt(i, m);
    m.compose(_pv.set(px, 0.13, pz), q, _ps); bases.setMatrixAt(i, m);

    const torch = makeTorch(i % 2 === 0);
    // face the torch inward: place on pillar's inner side
    torch.position.set(px * 0.94, 1.55, pz * 0.94);
    torch.lookAt(0, 1.55, 0);
    group.add(torch);
    torches.push(torch);
    pillarTorches.push(torch);
  }
  shafts.castShadow = true;
  shafts.receiveShadow = true;
  group.add(shafts, caps, bases);

  // --- gates: dark portal planes with frames
  const gateMat = new THREE.MeshBasicMaterial({ color: 0x05060a });
  const postGeo = new THREE.BoxGeometry(0.34, 3.2, 0.34);
  const posts = new THREE.InstancedMesh(postGeo, stoneMat, 8);
  let pi2 = 0;
  GATE_ANGLES.forEach((a) => {
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0), gateMat);
    const r = WALL_RADIUS + 0.65;
    gate.position.set(Math.cos(a) * r, 1.5, Math.sin(a) * r);
    gate.lookAt(0, 1.5, 0);
    group.add(gate);
    // gate posts
    for (const s of [-1, 1]) {
      const px = Math.cos(a) * r - Math.sin(a) * s * 1.45;
      const pz = Math.sin(a) * r + Math.cos(a) * s * 1.45;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      m.compose(_pv.set(px, 1.6, pz), q, _ps);
      posts.setMatrixAt(pi2++, m);
    }
  });
  posts.castShadow = true;
  group.add(posts);

  // --- distant ruins silhouette (fog-faded, single instanced mesh)
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: 1, metalness: 0 });
  const ruinGeo = new THREE.CylinderGeometry(0.55, 0.8, 1, 7);
  const ruins = new THREE.InstancedMesh(ruinGeo, ruinMat, 26);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.1;
    const r = 26 + rand() * 10;
    const h = 2.5 + rand() * 7;
    const sx = 0.8 + rand() * 0.9;
    _pe.set(0, rand() * Math.PI, (rand() - 0.5) * 0.16);
    q.setFromEuler(_pe);
    m.compose(_pv.set(Math.cos(a) * r, h / 2 - rand() * 1.2, Math.sin(a) * r), q, _ps.set(sx, h, sx));
    ruins.setMatrixAt(i, m);
  }
  group.add(ruins);

  // --- sky, stars, moon
  const sky = makeSky();
  group.add(sky);
  group.add(makeStars(particleScale));
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xd8e2f5, fog: false })
  );
  moon.position.set(-42, 34, -62);
  group.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g2 = c.getContext('2d');
      const gr = g2.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(190,205,240,0.55)');
      gr.addColorStop(0.4, 'rgba(160,175,220,0.18)');
      gr.addColorStop(1, 'rgba(150,165,210,0)');
      g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c);
      return t;
    })(),
    transparent: true, depthWrite: false, fog: false,
  }));
  moonGlow.scale.set(30, 30, 1);
  moonGlow.position.copy(moon.position);
  group.add(moonGlow);

  // --- floating embers across arena
  const emberCount = Math.max(50, Math.round(120 * particleScale));
  const epos = new Float32Array(emberCount * 3);
  const evel = [];
  for (let i = 0; i < emberCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * (ARENA_RADIUS + 2);
    epos[i * 3] = Math.cos(a) * r;
    epos[i * 3 + 1] = rand() * 7;
    epos[i * 3 + 2] = Math.sin(a) * r;
    evel.push({ sway: rand() * Math.PI * 2, spd: 0.25 + rand() * 0.5 });
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  const emberMat = new THREE.PointsMaterial({
    color: 0xff8a3c, size: 0.075, map: GLOW_TEX, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  group.add(embers);

  // --- dust motes (near ground)
  const dustCount = Math.max(40, Math.round(80 * particleScale));
  const dpos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * ARENA_RADIUS;
    dpos[i * 3] = Math.cos(a) * r;
    dpos[i * 3 + 1] = 0.1 + rand() * 2.2;
    dpos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0x8a8fa8, size: 0.05, map: GLOW_TEX, transparent: true, opacity: 0.4, depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  group.add(dust);

  // --- lights
  const hemi = new THREE.HemisphereLight(0x3d4f78, 0x241609, 1.4);
  scene.add(hemi);
  const moonDir = new THREE.DirectionalLight(0x9ab0e0, 2.1);
  moonDir.position.set(-24, 30, -18);
  moonDir.castShadow = true;
  moonDir.shadow.mapSize.set(1024, 1024);
  moonDir.shadow.camera.left = -15; moonDir.shadow.camera.right = 15;
  moonDir.shadow.camera.top = 15; moonDir.shadow.camera.bottom = -15;
  moonDir.shadow.camera.far = 80;
  moonDir.shadow.bias = -0.0002;
  moonDir.shadow.normalBias = 0.03;
  scene.add(moonDir);

  // hanging brazier over the arena center (chains + bowl + fire)
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x181512, metalness: 0.6, roughness: 0.7 });
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), chainMat);
  chain.position.set(0, 7.6, 0);
  const bowlC = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 0.4, 10), chainMat);
  bowlC.position.set(0, 6.2, 0);
  bowlC.castShadow = true;
  group.add(chain, bowlC);
  const centerLight = new THREE.PointLight(0xff9a4a, 46, 20, 1.8);
  centerLight.position.set(0, 6.4, 0);
  group.add(centerLight);
  const centerFlame = new Flame(14);
  centerFlame.points.position.set(0, 6.35, 0);
  group.add(centerFlame.points);
  torches.push({
    userData: {
      flame: centerFlame,
      light: centerLight,
      baseIntensity: 55,
    },
    position: new THREE.Vector3(0, 0, 0),
  });

  // freeze static transforms: arena never moves, saves per-frame matrix math
  group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.updateMatrixWorld(true);

  return {
    group,
    torches,
    pillarTorches,
    moonDir,
    update(dt, elapsed) {
      for (const t of torches) {
        t.userData.flame.update(dt);
        const lt = t.userData.light;
        if (!lt || !lt.visible) continue;
        const flick = 0.82 + Math.sin(elapsed * 9.7 + t.position.x * 3.1) * 0.09
          + Math.sin(elapsed * 17.3 + t.position.z) * 0.07
          + (Math.random() - 0.5) * 0.06;
        lt.intensity = (t.userData.baseIntensity || 46) * flick;
      }
      // embers rise
      const ea = embers.geometry.attributes.position;
      for (let i = 0; i < emberCount; i++) {
        let y = ea.getY(i) + evel[i].spd * dt;
        let x = ea.getX(i) + Math.sin(elapsed * 0.8 + evel[i].sway) * 0.06 * dt * 10;
        if (y > 8) { y = 0.1; }
        ea.setY(i, y);
        ea.setX(i, x);
      }
      ea.needsUpdate = true;
      embers.material.opacity = 0.6 + Math.sin(elapsed * 2.1) * 0.15;
      // dust drift
      const da = dust.geometry.attributes.position;
      for (let i = 0; i < dustCount; i++) {
        let y = da.getY(i) + Math.sin(elapsed * 0.5 + i) * 0.0012;
        let x = da.getX(i) + Math.cos(elapsed * 0.3 + i * 0.7) * 0.0035;
        da.setY(i, y); da.setX(i, x);
      }
      da.needsUpdate = true;
      // rune pulse
      const pulse = 0.26 + Math.sin(elapsed * 1.6) * 0.10;
      runeMat.opacity = pulse;
    },
  };
}

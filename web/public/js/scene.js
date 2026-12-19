// Three.js world: arena, characters, effects, camera.
//
// Art direction: warm sand arena at dusk, stone tiers, a crowd behind the wall,
// lit by a low sun and torches. Everything is procedural geometry with smooth
// (non flat-shaded) PBR materials — no external models or textures, so it runs
// from a static folder with no build step.
import * as THREE from 'three';
import { HEROES, CREEPS, BOSSES, ARENA } from '/shared/config.js';

const TAU = Math.PI * 2;
const SAND = 0xcfae78;
const SAND_DARK = 0x9d7d50;
const STONE = 0x847a6c;
const STONE_DARK = 0x5c554a;
const SKY_TOP = 0x1b2540;
const SKY_HORIZON = 0x8a5a3a;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// deterministic value noise so the arena looks the same every session
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
};

export class World {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY_HORIZON);
    this.scene.fog = new THREE.Fog(new THREE.Color(0x6a4b3a), 95, 230);

    this.camera = new THREE.PerspectiveCamera(45, (container.clientWidth || 1280) / (container.clientHeight || 720), 0.5, 800);
    this.camDist = 19.5;
    this.camHeight = 14;
    this.camTarget = new THREE.Vector3(0, 0, 34);
    this.camPos = new THREE.Vector3(0, 24, 58);
    this.camLook = new THREE.Vector3(0, 1.2, 34);

    this.units = new Map();
    this.projectiles = new Map();
    this.fxList = [];
    this.localHeroId = null;
    this.focusId = null;
    this.time = 0;
    this.prediction = null;

    this._mats = new Map();
    this.scene.add(this.camera);
    this.camLight = new THREE.PointLight(0xffeed6, 12, 46, 2);
    this.camLight.position.set(0, 2, -4);
    this.camera.add(this.camLight);
    this._buildLights();
    this._buildSky();
    this._buildArena();
    this._buildFountain();
    this._buildGates();
    this._buildShops();
    this._buildProps();

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.container.clientWidth || 1280, h = this.container.clientHeight || 720;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ------------------------------------------------------------------ lights
  _buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xbccfe8, 0x7a6242, 1.05));
    const sun = new THREE.DirectionalLight(0xffe0b4, 2.5);
    sun.position.set(46, 62, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 62;
    Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 10, far: 220 });
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    this.sun = sun;

    const rim = new THREE.DirectionalLight(0x8fa8e0, 0.75);
    rim.position.set(-50, 26, -46);
    this.scene.add(rim);
    // warm bounce from the arena floor keeps walls and gates out of pure black
    const bounce = new THREE.DirectionalLight(0xc09060, 0.65);
    bounce.position.set(10, -20, 55);
    this.scene.add(bounce);
    this.scene.add(new THREE.AmbientLight(0x4a4234, 0.75));
  }

  _buildSky() {
    const geo = new THREE.SphereGeometry(420, 32, 20);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color(SKY_TOP), mid = new THREE.Color(0x5a4560), hor = new THREE.Color(SKY_HORIZON);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 420;
      if (y > 0) c.copy(mid).lerp(top, clamp01(y * 1.5));
      else c.copy(hor).lerp(mid, clamp01(-y * 3));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
    this.scene.add(sky);

    // distant mountains, purely decorative
    const mtn = new THREE.Group();
    const mm = new THREE.MeshBasicMaterial({ color: 0x40354a, fog: false });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + 0.1;
      const r = 300 + hash(i, 3) * 60;
      const h = 22 + hash(i, 7) * 46;
      const m = new THREE.Mesh(new THREE.ConeGeometry(34 + hash(i, 5) * 30, h, 4), mm);
      m.position.set(Math.cos(a) * r, h / 2 - 16, Math.sin(a) * r);
      m.rotation.y = hash(i, 9) * TAU;
      mtn.add(m);
    }
    this.scene.add(mtn);
  }

  // ------------------------------------------------------------------- arena
  // polar grid disc with per-vertex colours (sand, dust and worn patches)
  _disc(radius, rings, sectors, colorFn, material) {
    const positions = [], colors = [], indices = [];
    const c = new THREE.Color();
    for (let r = 0; r <= rings; r++) {
      const rr = radius * (r / rings);
      for (let s = 0; s <= sectors; s++) {
        const a = (s / sectors) * TAU;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        positions.push(x, 0, z);
        colorFn(x, z, rr / radius, c);
        colors.push(c.r, c.g, c.b);
      }
    }
    const row = sectors + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const a = r * row + s, b = a + 1, d = a + row, e = d + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, material);
  }

  _buildArena() {
    const sand = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    const base = new THREE.Color(SAND), dark = new THREE.Color(SAND_DARK);
    const glow = new THREE.Color(0xc9ab7a);
    const floor = this._disc(ARENA.half + 3, 46, 132, (x, z, t, c) => {
      const n = noise(x * 0.11, z * 0.11) * 0.5 + noise(x * 0.37, z * 0.37) * 0.32 + noise(x * 1.1, z * 1.1) * 0.18;
      c.copy(dark).lerp(base, 0.3 + n * 0.7);
      // sun-bleached middle, trodden and darker toward the wall
      c.lerp(glow, clamp01(0.34 - t * 0.6) * 0.55);
      c.multiplyScalar(0.9 + n * 0.22);
    }, sand);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // stone apron between the sand and the wall
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x736a5c, roughness: 0.92, metalness: 0.02 });
    const apron = new THREE.Mesh(new THREE.RingGeometry(ARENA.half + 2.4, ARENA.half + 46, 72, 1), apronMat);
    apron.geometry.rotateX(-Math.PI / 2);
    apron.position.y = -0.06;
    apron.receiveShadow = true;
    this.scene.add(apron);

    // painted rings on the sand
    const paintMat = new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 1, transparent: true, opacity: 0.16 });
    for (const [inner, outer] of [[15.6, 16.2], [31.8, 32.3]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72), paintMat);
      ring.geometry.rotateX(-Math.PI / 2);
      ring.position.y = 0.05;
      this.scene.add(ring);
    }
    // centre emblem
    const emblem = new THREE.Mesh(new THREE.RingGeometry(0.6, 7.4, 8), new THREE.MeshStandardMaterial({
      color: 0x8a6a3a, roughness: 1, transparent: true, opacity: 0.3,
    }));
    emblem.geometry.rotateX(-Math.PI / 2);
    emblem.position.y = 0.04;
    this.scene.add(emblem);

    this._buildStands();
    this._buildWalls();
  }

  _buildStands() {
    // three stepped stone tiers with an instanced crowd
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x7b7364, roughness: 0.94 });
    const tiers = [{ r: ARENA.half + 4, h: 2.4 }, { r: ARENA.half + 8.4, h: 4.4 }, { r: ARENA.half + 12.8, h: 6.4 }];
    for (const t of tiers) {
      const geo = new THREE.CylinderGeometry(t.r + 3.4, t.r + 3.4, t.h, 72, 1, true);
      const m = new THREE.Mesh(geo, tierMat);
      m.position.y = t.h / 2;
      m.receiveShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      // tread (top surface)
      const tread = new THREE.Mesh(new THREE.RingGeometry(t.r, t.r + 3.4, 72, 1), tierMat);
      tread.geometry.rotateX(-Math.PI / 2);
      tread.position.y = t.h;
      tread.receiveShadow = true;
      this.scene.add(tread);
    }

    // crowd: 3 instanced blobs per tier, random cloth colours
    const count = 320;
    const bodyGeo = new THREE.CapsuleGeometry(0.34, 0.7, 3, 7);
    const heads = new THREE.SphereGeometry(0.24, 7, 6);
    const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), count);
    const headsMesh = new THREE.InstancedMesh(heads, new THREE.MeshStandardMaterial({ roughness: 0.85 }), count);
    const palette = [0x8a3a2a, 0x2f5a7a, 0x6a5a2a, 0x4a6a3a, 0x6a3a5a, 0x8a6a3a, 0x3a4a5a, 0x7a4a2a];
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const tier = tiers[Math.floor(hash(i, 1) * tiers.length)];
      const a = hash(i, 2) * TAU;
      const rr = tier.r + 0.9 + hash(i, 4) * 1.9;
      const y = tier.h + 0.85;
      const bob = hash(i, 6) * 0.18;
      m4.makeTranslation(Math.cos(a) * rr, y + bob, Math.sin(a) * rr);
      bodies.setMatrixAt(i, m4);
      m4.makeTranslation(Math.cos(a) * rr, y + 0.95 + bob, Math.sin(a) * rr);
      headsMesh.setMatrixAt(i, m4);
      col.setHex(palette[Math.floor(hash(i, 8) * palette.length)]).multiplyScalar(0.72 + hash(i, 9) * 0.3);
      bodies.setColorAt(i, col);
      col.setHex(0xa8805e).multiplyScalar(0.6 + hash(i, 11) * 0.35);
      headsMesh.setColorAt(i, col);
    }
    bodies.instanceMatrix.needsUpdate = true;
    headsMesh.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (headsMesh.instanceColor) headsMesh.instanceColor.needsUpdate = true;
    this.scene.add(bodies, headsMesh);
  }

  _buildWalls() {
    const half = ARENA.half;
    const stoneA = new THREE.MeshStandardMaterial({ color: 0x8d8375, roughness: 0.9, metalness: 0.03 });
    const stoneB = new THREE.MeshStandardMaterial({ color: 0x6f675b, roughness: 0.92 });
    const blockGeo = new THREE.BoxGeometry(5.6, 2.2, 1.8);
    const capGeo = new THREE.BoxGeometry(5.9, 0.42, 2.3);

    const sides = [
      { rot: 0, place: (i) => [i, -half] },
      { rot: 0, place: (i) => [i, half] },
      { rot: Math.PI / 2, place: (i) => [-half, i] },
      { rot: Math.PI / 2, place: (i) => [half, i] },
    ];
    for (const side of sides) {
      for (let i = -half + 2.8; i <= half - 2.8; i += 5.6) {
        const [x, z] = side.place(i);
        const b = new THREE.Mesh(blockGeo, Math.round(i / 5.6) % 2 ? stoneA : stoneB);
        b.position.set(x, 1.1, z);
        b.rotation.y = side.rot;
        b.castShadow = true; b.receiveShadow = true;
        this.scene.add(b);
        const cap = new THREE.Mesh(capGeo, stoneA);
        cap.position.set(x, 2.4, z);
        cap.rotation.y = side.rot;
        this.scene.add(cap);
        // battlements every other block
        if (Math.round(i / 5.6) % 2 === 0) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.7), stoneB);
          merlon.position.set(x, 3.1, z);
          merlon.rotation.y = side.rot;
          merlon.castShadow = true;
          this.scene.add(merlon);
        }
      }
    }

    // corner towers
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.7, 12, 12), stoneA);
      shaft.position.y = 6; shaft.castShadow = true; shaft.receiveShadow = true;
      g.add(shaft);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 1.2, 12), stoneB);
      crown.position.y = 12.4; crown.castShadow = true;
      g.add(crown);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 1.1), stoneA);
        m.position.set(Math.cos(a) * 3.6, 13.6, Math.sin(a) * 3.6);
        m.rotation.y = -a;
        g.add(m);
      }
      // banner
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4),
        new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.9, side: THREE.DoubleSide }));
      banner.position.set(0, 8.6, 3.2);
      g.add(banner);
      const emblemB = new THREE.Mesh(new THREE.CircleGeometry(0.9, 12),
        new THREE.MeshStandardMaterial({ color: 0xd8b060, roughness: 0.6, metalness: 0.4 }));
      emblemB.position.set(0, 8.9, 3.25);
      g.add(emblemB);
      g.position.set(sx * half, 0, sz * half);
      this.scene.add(g);
    }

    // wall torches + light pools
    this.torches = [];
    const brazierMat = new THREE.MeshStandardMaterial({ color: 0x3a332a, roughness: 0.8, metalness: 0.35 });
    const spots = [[-half + 9, -half + 1.6], [half - 9, -half + 1.6], [-half + 1.6, -half + 12], [-half + 1.6, half - 12],
      [half - 1.6, -half + 12], [half - 1.6, half - 12], [-9, half - 1.6], [9, half - 1.6]];
    for (const [x, z] of spots) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.5, 0.8, 10), brazierMat);
      bowl.position.set(x, 3.4, z);
      this.scene.add(bowl);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.6, 6), brazierMat);
      post.position.set(x, 1.9, z);
      this.scene.add(post);
      const flame = new THREE.Group();
      const flameLayers = [
        { r: 0.78, h: 2.1, color: 0xff5a18, op: 0.5 },
        { r: 0.5, h: 1.7, color: 0xff9a30, op: 0.75 },
        { r: 0.26, h: 1.1, color: 0xffe08a, op: 0.95 },
      ];
      for (const L of flameLayers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(L.r, L.h, 8),
          new THREE.MeshBasicMaterial({ color: L.color, transparent: true, opacity: L.op, blending: THREE.AdditiveBlending, depthWrite: false }));
        cone.position.y = L.h / 2 - 0.4;
        flame.add(cone);
      }
      flame.position.set(x, 3.7, z);
      this.scene.add(flame);
      const light = new THREE.PointLight(0xff9a40, 9, 26, 2);
      light.position.set(x, 4.9, z);
      this.scene.add(light);
      this.torches.push({ flame, light, phase: hash(x, z) * TAU });
    }
  }

  _buildGates() {
    const stone = new THREE.MeshStandardMaterial({ color: 0x544c42, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.4, metalness: 0.2 });
    this.gates = [];
    for (const s of ARENA.spawnZones) {
      const g = new THREE.Group();
      const pillarGeo = new THREE.CylinderGeometry(1.1, 1.4, 7.4, 8);
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, stone);
        p.position.set(sx * 4.4, 3.7, 0);
        p.castShadow = true;
        g.add(p);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(1.35, 10, 8), stone);
        knob.position.set(sx * 4.4, 7.6, 0);
        g.add(knob);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.5, 2.6), stone);
      lintel.position.y = 8.2;
      lintel.castShadow = true;
      g.add(lintel);
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4),
        new THREE.MeshBasicMaterial({ color: 0x1b2a3c, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      portal.position.y = 4.2;
      g.add(portal);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 20),
        new THREE.MeshBasicMaterial({ color: 0x6ab0d8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.y = 4.2;
      g.add(glow);
      this.gates.push(glow);
      g.position.set(s.x, 0, s.z);
      g.lookAt(0, 2, 0);
      this.scene.add(g);
    }
  }

  _buildFountain() {
    const f = ARENA.fountain;
    const pale = new THREE.MeshStandardMaterial({ color: 0xc4b8a2, roughness: 0.8 });
    const paleDark = new THREE.MeshStandardMaterial({ color: 0x9c9280, roughness: 0.88 });
    const g = new THREE.Group();

    // stepped basin: a wide rim, a lower step, then the water
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(f.r + 2.6, f.r + 3.1, 0.7, 40), paleDark);
    rim.position.y = 0.35;
    rim.castShadow = true; rim.receiveShadow = true;
    g.add(rim);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(f.r + 1.2, f.r + 1.6, 0.55, 36), pale);
    step.position.y = 0.85;
    step.castShadow = true; step.receiveShadow = true;
    g.add(step);
    // inner wall of the pool, so the water sits inside a lip
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(f.r + 0.2, f.r + 0.2, 0.85, 36, 1, true), pale);
    lip.position.y = 0.95;
    g.add(lip);
    const floorIn = new THREE.Mesh(new THREE.CircleGeometry(f.r + 0.2, 36), paleDark);
    floorIn.geometry.rotateX(-Math.PI / 2);
    floorIn.position.y = 0.6;
    g.add(floorIn);

    const waterGeo = new THREE.CircleGeometry(f.r, 48, 0, TAU);
    {
      const wp = waterGeo.attributes.position;
      const wc = new Float32Array(wp.count * 3);
      const deep = new THREE.Color(0x1d6a86), shallow = new THREE.Color(0x6fc6dc);
      const tmpc = new THREE.Color();
      for (let i = 0; i < wp.count; i++) {
        const d = Math.min(1, Math.hypot(wp.getX(i), wp.getY(i)) / f.r);
        tmpc.copy(shallow).lerp(deep, d * 0.85);
        wc[i * 3] = tmpc.r; wc[i * 3 + 1] = tmpc.g; wc[i * 3 + 2] = tmpc.b;
      }
      waterGeo.setAttribute('color', new THREE.BufferAttribute(wc, 3));
    }
    this.water = new THREE.Mesh(waterGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.85,
        emissive: 0x123c4c, emissiveIntensity: 0.6,
      }));
    this.water.geometry.rotateX(-Math.PI / 2);
    this.water.position.y = 1.16;
    g.add(this.water);

    // statue: winged herald on a plinth
    const bronze = new THREE.MeshStandardMaterial({ color: 0xc8a35c, roughness: 0.34, metalness: 0.8 });
    const bronzeDark = new THREE.MeshStandardMaterial({ color: 0x8e6f38, roughness: 0.42, metalness: 0.75 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 1.9, 14), pale);
    plinth.position.y = 2.1;
    plinth.castShadow = true;
    g.add(plinth);
    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.25, 0.3, 14), paleDark);
    plinthTop.position.y = 3.15;
    g.add(plinthTop);

    const bodyS = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.3, 4, 12), bronze);
    bodyS.position.y = 4.2;
    bodyS.castShadow = true;
    g.add(bodyS);
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.3, 10, 1, true), bronzeDark);
    robe.position.y = 3.75;
    g.add(robe);
    const headS = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), bronze);
    headS.position.y = 5.18;
    g.add(headS);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 14), bronzeDark);
    crown.position.y = 5.5;
    crown.rotation.x = Math.PI / 2;
    g.add(crown);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 1.0, 3, 8), bronze);
      arm.position.set(sx * 0.55, 4.4, 0.15);
      arm.rotation.z = sx * -0.9;
      arm.rotation.x = -0.5;
      g.add(arm);
      // wing: two overlapping tapered planes
      for (let k = 0; k < 2; k++) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.9 - k * 0.4, 4), bronzeDark);
        wing.position.set(sx * (0.75 + k * 0.35), 4.5 - k * 0.1, -0.35 - k * 0.1);
        wing.rotation.z = sx * (0.5 + k * 0.25);
        wing.rotation.y = sx * 0.3;
        wing.scale.set(0.35, 1, 0.12);
        g.add(wing);
      }
    }
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1),
      new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc85e, emissiveIntensity: 2.8, roughness: 0.25 }));
    orb.position.y = 5.95;
    g.add(orb);
    this.fountainOrb = orb;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = 5.95;
    g.add(halo);

    // water pours from the plinth into the basin
    this.jets = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 1.5, 6),
        new THREE.MeshBasicMaterial({ color: 0xbfe8f8, transparent: true, opacity: 0.55 }));
      jet.position.set(Math.cos(a) * 1.9, 1.75, Math.sin(a) * 1.9);
      jet.rotation.z = Math.cos(a) * 0.25;
      jet.rotation.x = -Math.sin(a) * 0.25;
      g.add(jet);
      this.jets.push(jet);
    }

    const warm = new THREE.PointLight(0xffb464, 22, 40, 2);
    warm.position.set(f.x, 6, f.z);
    g.add(warm);

    g.position.set(f.x, 0, f.z);
    this.scene.add(g);
  }

  _buildShops() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4c2c, roughness: 0.85 });
    const clothA = new THREE.MeshStandardMaterial({ color: 0x8a2f28, roughness: 0.95, side: THREE.DoubleSide });
    const clothB = new THREE.MeshStandardMaterial({ color: 0xa8762f, roughness: 0.95, side: THREE.DoubleSide });
    const spots = [[-14, 36, -0.4], [14, 36, 0.4], [0, 27, Math.PI]];
    for (const [x, z, rot] of spots) {
      const g = new THREE.Group();
      // counter
      const counter = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.0, 1.8), wood);
      counter.position.y = 0.95;
      counter.castShadow = true; counter.receiveShadow = true;
      g.add(counter);
      const front = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 0.3), new THREE.MeshStandardMaterial({ color: 0x7a3a24, roughness: 0.9 }));
      front.position.set(0, 0.6, 0.95);
      g.add(front);
      // posts + sloped canopy
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 7), wood);
        post.position.set(sx * 3.0, 2.1, -0.6);
        g.add(post);
      }
      const canopy = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.4), clothA);
      canopy.rotation.x = -Math.PI / 2 + 0.42;
      canopy.position.set(0, 4.3, 0.35);
      canopy.castShadow = true;
      g.add(canopy);
      for (let i = 0; i < 4; i++) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.4), clothB);
        stripe.rotation.x = -Math.PI / 2 + 0.42;
        stripe.position.set(-2.7 + i * 1.8, 4.3 + 0.02, 0.35);
        g.add(stripe);
      }
      // wares on the counter
      const wares = [0xc08a2a, 0x8a3a2a, 0x2f6a7a, 0xb8b0a0];
      for (let i = 0; i < 5; i++) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.22 + hash(i, x) * 0.12, 8, 6),
          new THREE.MeshStandardMaterial({ color: wares[i % wares.length], roughness: 0.5, metalness: 0.3 }));
        w.position.set(-2.2 + i * 1.1, 1.55, 0.1 + (hash(i, z) - 0.5) * 0.6);
        g.add(w);
      }
      // lantern
      const lantern = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xffae40, emissiveIntensity: 2.2 }));
      lantern.position.set(0, 3.4, 1.1);
      g.add(lantern);
      g.position.set(x, 0, z);
      g.rotation.y = rot;
      this.scene.add(g);
    }
  }

  _buildProps() {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6e6556, roughness: 0.95 });
    const n = 46;
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = hash(i, 21) * TAU;
      const r = 30 + hash(i, 22) * 16;
      const sz = 0.35 + hash(i, 23) * 0.75;
      v.set(Math.cos(a) * r, sz * 0.35, Math.sin(a) * r);
      if (Math.abs(v.z + 42) < 12 && Math.abs(v.x) < 22) v.z += 26;   // keep the fountain court clear
      q.setFromEuler(new THREE.Euler(hash(i, 24) * TAU, hash(i, 25) * TAU, hash(i, 26) * TAU));
      s.set(sz, sz * 0.8, sz);
      m4.compose(v, q, s);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    this.scene.add(rocks);

    // scattered bones and weapon racks near the walls
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.45, metalness: 0.75 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.8 });
    for (const [x, z, rot] of [[-40, -20, 0.4], [40, -20, -0.4], [-40, 20, 2.4], [40, 20, -2.4]]) {
      const rack = new THREE.Group();
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 6), woodMat);
        post.position.set(sx * 1.5, 1.3, 0);
        rack.add(post);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6), woodMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = 2.3;
      rack.add(bar);
      for (let i = 0; i < 3; i++) {
        const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), ironMat);
        sword.position.set(-0.9 + i * 0.9, 1.5, 0);
        sword.rotation.z = (hash(i, x) - 0.5) * 0.2;
        rack.add(sword);
      }
      rack.position.set(x, 0, z);
      rack.rotation.y = rot;
      this.scene.add(rack);
    }
    for (let i = 0; i < 12; i++) {
      const a = hash(i, 31) * TAU;
      const r = 22 + hash(i, 32) * 20;
      const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 2, 5), boneMat);
      bone.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
      bone.rotation.set(Math.PI / 2, hash(i, 33) * TAU, 0);
      this.scene.add(bone);
    }
  }

  // ------------------------------------------------------------- materials
  _mat(color, opts = {}) {
    const key = `${color}|${JSON.stringify(opts)}`;
    if (opts.cache !== false) {
      const hit = this._mats.get(key);
      if (hit) return hit;
    }
    const { cache, ...rest } = opts;
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05, ...rest });
    if (opts.cache !== false) this._mats.set(key, m);
    return m;
  }

  _metal(color, roughness = 0.38) {
    return this._mat(color, { roughness, metalness: 0.85 });
  }

  _glow(color, intensity = 1.6) {
    return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.35 });
  }

  // ---------------------------------------------------------------- models
  _shade(hex, k) { return new THREE.Color(hex).multiplyScalar(k).getHex(); }

  _limb(len, r1, r2, mat, seg = 8) {
    const geo = new THREE.CapsuleGeometry(Math.min(r1, r2), Math.max(0.01, len - Math.min(r1, r2) * 2), 3, seg);
    const m = new THREE.Mesh(geo, mat);
    if (r1 !== r2) m.scale.set(1, 1, 1);
    return m;
  }

  // A humanoid built from smooth volumes: tapered legs, rounded torso, pauldrons,
  // a helmet with a crest and a weapon. Options keep the twelve heroes distinct.
  _humanoid({
    skin = 0xd8b090, cloth = 0x804020, trim = null, height = 1, weapon = 'sword',
    hood = false, helm = false, crest = false, cape = false, big = false, horns = false,
  }) {
    const g = new THREE.Group();
    const s = height;
    const skinMat = this._mat(skin, { roughness: 0.72 });
    const clothMat = this._mat(cloth, { roughness: 0.88 });
    const darkCloth = this._mat(this._shade(cloth, 0.8), { roughness: 0.9 });
    const leather = this._mat(0x3a2a1c, { roughness: 0.85 });
    const metal = this._metal(trim === null ? 0x9aa0aa : trim);
    const gold = this._metal(0xc8a24a, 0.32);

    const legLen = 0.95 * s;
    const legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.19 * s, legLen, 3, 9), darkCloth);
      leg.position.set(sx * 0.24 * s, legLen * 0.5 + 0.14 * s, 0);
      leg.castShadow = true;
      g.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34 * s, 0.26 * s, 0.5 * s), leather);
      boot.position.set(sx * 0.24 * s, 0.15 * s, 0.06 * s);
      g.add(boot);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s, 9, 7, 0, TAU, 0, Math.PI * 0.6), metal);
      knee.position.set(sx * 0.24 * s, 0.66 * s, 0.08 * s);
      g.add(knee);
      legs.push(leg);
    }
    g.userData.legs = legs;

    // hips + belt
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.34 * s, 0.14 * s, 3, 10), darkCloth);
    hips.rotation.z = Math.PI / 2;
    hips.position.y = 1.12 * s;
    g.add(hips);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37 * s, 0.37 * s, 0.16 * s, 12), leather);
    belt.position.y = 1.2 * s;
    g.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.13 * s, 0.06 * s), gold);
    buckle.position.set(0, 1.2 * s, 0.36 * s);
    g.add(buckle);

    // torso: tapered chest — broad shoulders, narrow waist
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36 * s, 0.46 * s, 4, 12), clothMat);
    torso.scale.set(1.12, 1, 0.78);
    torso.position.y = 1.62 * s;
    torso.castShadow = true;
    g.add(torso);
    // chest plate / harness
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.41 * s, 12, 10, 0, TAU, 0, Math.PI * 0.55), metal);
    plate.scale.set(1.06, 1.1, 0.76);
    plate.position.y = 1.66 * s;
    g.add(plate);
    const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.62 * s, 0.04 * s),
      this._mat(this._shade(cloth, 1.15), { roughness: 0.9 }));
    tabard.position.set(0, 1.42 * s, 0.34 * s);
    g.add(tabard);
    if (big) {
      const gut = new THREE.Mesh(new THREE.SphereGeometry(0.46 * s, 12, 10), clothMat);
      gut.scale.set(1, 0.85, 0.9);
      gut.position.y = 1.42 * s;
      g.add(gut);
    }

    // pauldrons
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.26 * s, 10, 8, 0, TAU, 0, Math.PI * 0.62), metal);
      pauldron.scale.set(1.1, 0.95, 1.1);
      pauldron.position.set(sx * 0.5 * s, 1.92 * s, 0);
      pauldron.rotation.z = sx * 0.35;
      g.add(pauldron);
    }

    // arms
    const arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * s, 0.72 * s, 3, 8), skinMat);
      arm.position.set(sx * 0.55 * s, 1.55 * s, 0.02 * s);
      arm.rotation.z = sx * 0.13;
      g.add(arm);
      arms.push(arm);
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.14 * s, 0.22 * s, 8), metal);
      bracer.position.set(sx * 0.58 * s, 1.24 * s, 0.02 * s);
      g.add(bracer);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 8, 6), skinMat);
      hand.position.set(sx * 0.6 * s, 1.12 * s, 0.02 * s);
      g.add(hand);
    }
    g.userData.arms = arms;

    // neck + head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.16 * s, 0.16 * s, 8), skinMat);
    neck.position.y = 2.05 * s;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34 * s, 16, 14), skinMat);
    head.scale.set(0.94, 1.04, 0.94);
    head.position.y = 2.3 * s;
    head.castShadow = true;
    g.add(head);
    // eyes
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 6, 5), new THREE.MeshBasicMaterial({ color: 0xf8f0e0 }));
      eye.position.set(sx * 0.12 * s, 2.34 * s, 0.3 * s);
      g.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.027 * s, 5, 4), new THREE.MeshBasicMaterial({ color: 0x241810 }));
      pupil.position.set(sx * 0.12 * s, 2.34 * s, 0.335 * s);
      g.add(pupil);
    }

    if (helm) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.37 * s, 16, 12, 0, TAU, 0, Math.PI * 0.62), metal);
      cap.position.y = 2.34 * s;
      g.add(cap);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39 * s, 0.39 * s, 0.08 * s, 12), metal);
      brim.position.y = 2.14 * s;
      g.add(brim);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.22 * s, 0.06 * s), metal);
      nose.position.set(0, 2.24 * s, 0.3 * s);
      g.add(nose);
      if (crest) {
        for (let i = 0; i < 4; i++) {
          const plume = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 7, 6),
            this._mat(i % 2 ? 0xb03028 : 0xd8543a, { roughness: 0.9 }));
          plume.position.set(0, 2.6 * s + i * 0.1 * s, -0.12 * s + i * 0.06 * s);
          plume.scale.set(0.7, 1, 1.5);
          g.add(plume);
        }
      }
    }
    if (hood) {
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.36 * s, 12, 10, 0, TAU, 0, Math.PI * 0.72), darkCloth);
      hd.position.y = 2.32 * s;
      hd.scale.set(1, 1.15, 1.05);
      g.add(hd);
      const drape = new THREE.Mesh(new THREE.ConeGeometry(0.34 * s, 0.5 * s, 10, 1, true), darkCloth);
      drape.position.y = 2.05 * s;
      g.add(drape);
    }
    if (horns) {
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08 * s, 0.5 * s, 6), this._mat(0xd8ccb0, { roughness: 0.6 }));
        horn.position.set(sx * 0.22 * s, 2.55 * s, 0.02 * s);
        horn.rotation.z = sx * 0.7;
        horn.rotation.x = -0.3;
        g.add(horn);
      }
    }
    if (cape) {
      // open shell that hangs behind the shoulders (theta 0 faces +z in three.js,
      // so a panel over the back starts around PI)
      const capeGeo = new THREE.CylinderGeometry(0.46 * s, 0.66 * s, 1.45 * s, 12, 2, true, Math.PI * 0.6, Math.PI * 0.8);
      const cp = new THREE.Mesh(capeGeo, this._mat(this._shade(cloth, 0.78), { side: THREE.DoubleSide, roughness: 0.95 }));
      cp.position.set(0, 1.42 * s, -0.1 * s);
      g.add(cp);
      g.userData.cape = cp;
    }

    // weapon
    const w = new THREE.Group();
    switch (weapon) {
      case 'axe': {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.06 * s, 1.7 * s, 7), this._mat(0x6a4a2a));
        handle.position.y = 0.1 * s;
        w.add(handle);
        const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.07 * s, 3), this._metal(0xc0c4cc, 0.3));
        blade.rotation.z = Math.PI / 2;
        blade.scale.set(1, 1, 1.5);
        blade.position.set(0.24 * s, 0.72 * s, 0);
        w.add(blade);
        const blade2 = blade.clone();
        blade2.position.set(-0.24 * s, 0.72 * s, 0);
        w.add(blade2);
        break;
      }
      case 'sword': {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.05 * s, 0.32 * s, 6), leather);
        grip.position.y = -0.2 * s;
        w.add(grip);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.07 * s, 0.1 * s), gold);
        guard.position.y = 0.02 * s;
        w.add(guard);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 1.3 * s, 0.035 * s), this._metal(0xd4d8e0, 0.25));
        blade.position.y = 0.72 * s;
        w.add(blade);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085 * s, 0.2 * s, 4), this._metal(0xd4d8e0, 0.25));
        tip.position.y = 1.45 * s;
        tip.rotation.y = Math.PI / 4;
        w.add(tip);
        break;
      }
      case 'hammer': {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 1.5 * s, 7), this._mat(0x5a4028));
        handle.position.y = 0.15 * s;
        w.add(handle);
        const headM = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.4 * s, 0.34 * s), gold);
        headM.position.y = 0.95 * s;
        w.add(headM);
        const glowH = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.1 * s, 0.38 * s), this._glow(0xffd27a, 1.1));
        glowH.position.y = 0.95 * s;
        w.add(glowH);
        break;
      }
      case 'staff': {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.065 * s, 2.1 * s, 7), this._mat(0x5a3f24));
        shaft.position.y = 0.25 * s;
        w.add(shaft);
        const claw = new THREE.Mesh(new THREE.TorusGeometry(0.2 * s, 0.045 * s, 6, 10, Math.PI * 1.4), gold);
        claw.position.y = 1.32 * s;
        claw.rotation.z = Math.PI * 0.2;
        w.add(claw);
        const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 * s, 0), this._glow(0x6fd8ff, 2.6));
        gem.position.y = 1.34 * s;
        w.add(gem);
        g.userData.gem = gem;
        break;
      }
      case 'bow': {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.55 * s, 0.045 * s, 6, 16, Math.PI * 1.15), this._mat(0x6a4a22));
        arc.rotation.y = Math.PI / 2;
        arc.rotation.z = -Math.PI * 0.08;
        w.add(arc);
        const string = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 1.05 * s, 3), this._mat(0xe8e0c8));
        string.position.z = 0.05 * s;
        w.add(string);
        break;
      }
      case 'glaive': {
        const disc = new THREE.Mesh(new THREE.TorusGeometry(0.42 * s, 0.06 * s, 6, 14), this._metal(0xcfd8e4, 0.25));
        disc.rotation.y = Math.PI / 2;
        w.add(disc);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09 * s, 0.4 * s, 5), this._metal(0xcfd8e4, 0.25));
        spike.position.y = 0.42 * s;
        w.add(spike);
        break;
      }
      case 'pistol': {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.08 * s, 0.6 * s, 8), this._metal(0x54545c, 0.3));
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.12 * s, 0.25 * s);
        w.add(barrel);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.3 * s, 0.14 * s), this._mat(0x5a2f22));
        grip.position.set(0, -0.08 * s, 0.02 * s);
        w.add(grip);
        break;
      }
      case 'totem': {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.16 * s, 1.7 * s, 8), this._mat(0x7a5230));
        post.position.y = 0.3 * s;
        w.add(post);
        const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 10, 8), this._mat(0xd8d0b8, { roughness: 0.75 }));
        skull.position.y = 1.2 * s;
        w.add(skull);
        for (const sx of [-1, 1]) {
          const feather = new THREE.Mesh(new THREE.ConeGeometry(0.06 * s, 0.4 * s, 5), this._mat(sx > 0 ? 0x8a3a2a : 0x2f5a8a));
          feather.position.set(sx * 0.2 * s, 1.4 * s, 0);
          feather.rotation.z = sx * 0.4;
          w.add(feather);
        }
        break;
      }
      default: {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 1.1 * s, 0.04 * s), this._metal(0xb8bec8, 0.3));
        w.add(blade);
      }
    }
    w.position.set(0.62 * s, 1.18 * s, 0.16 * s);
    w.rotation.z = -0.12;
    g.add(w);
    g.userData.weapon = w;
    g.userData.height = 2.9 * s;
    return g;
  }

  // quadruped: wolf / centaur body with a defined chest, neck and head
  _beast({ body = 0x8a6a4a, mane = null, len = 1.7, height = 0.95, horns = false, tail = true, fangs = false }) {
    const g = new THREE.Group();
    const furMat = this._mat(body, { roughness: 0.92 });
    const darkFur = this._mat(this._shade(body, 0.72), { roughness: 0.95 });
    const maneMat = this._mat(mane === null ? this._shade(body, 0.8) : mane, { roughness: 0.95 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(height * 0.42, len * 0.72, 4, 12), furMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = height + 0.32;
    torso.scale.set(1.05, 1, 0.95);
    torso.castShadow = true;
    g.add(torso);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(height * 0.46, 12, 10), maneMat);
    chest.position.set(0, height + 0.36, len * 0.28);
    chest.scale.set(0.95, 0.95, 1.1);
    g.add(chest);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(height * 0.24, height * 0.5, 3, 9), furMat);
    neck.position.set(0, height + 0.62, len * 0.5);
    neck.rotation.x = 0.5;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(height * 0.24, height * 0.34, 4, 10), furMat);
    head.position.set(0, height + 0.88, len * 0.68);
    head.rotation.x = Math.PI / 2.1;
    head.castShadow = true;
    g.add(head);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(height * 0.17, height * 0.36, 8), darkFur);
    snout.position.set(0, height + 0.84, len * 0.86);
    snout.rotation.x = Math.PI / 2;
    g.add(snout);
    // ears
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(height * 0.1, height * 0.24, 5), darkFur);
      ear.position.set(sx * height * 0.16, height + 1.12, len * 0.6);
      ear.rotation.z = sx * 0.24;
      g.add(ear);
    }
    // eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc860 });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(height * 0.045, 6, 5), eyeMat);
      e.position.set(sx * height * 0.11, height + 0.95, len * 0.78);
      g.add(e);
    }
    if (fangs) {
      for (const sx of [-1, 1]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(height * 0.035, height * 0.12, 4), this._mat(0xf0ead8));
        f.position.set(sx * height * 0.06, height + 0.74, len * 0.88);
        f.rotation.x = Math.PI;
        g.add(f);
      }
    }
    if (horns) {
      for (const sx of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(height * 0.07, height * 0.4, 6), this._mat(0xd8ccb0, { roughness: 0.6 }));
        h.position.set(sx * height * 0.2, height + 1.14, len * 0.52);
        h.rotation.z = sx * 0.5;
        h.rotation.x = -0.5;
        g.add(h);
      }
    }
    if (tail) {
      const t = new THREE.Mesh(new THREE.CapsuleGeometry(height * 0.09, height * 0.7, 3, 7), maneMat);
      t.position.set(0, height + 0.7, -len * 0.62);
      t.rotation.x = -0.7;
      g.add(t);
    }

    const legs = [];
    const legGeo = new THREE.CapsuleGeometry(height * 0.12, height * 0.62, 3, 8);
    for (const [sx, sz] of [[-1, 0.28], [1, 0.28], [-1, -0.3], [1, -0.3]]) {
      const leg = new THREE.Mesh(legGeo, darkFur);
      leg.position.set(sx * height * 0.42, height * 0.42, len * sz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }
    g.userData.legs = legs;
    g.userData.height = height + 1.6;
    return g;
  }

  _spider(color, scale = 1) {
    const g = new THREE.Group();
    const s = scale;
    const shell = this._mat(color, { roughness: 0.5, metalness: 0.15 });
    const dark = this._mat(this._shade(color, 0.55), { roughness: 0.7 });
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.62 * s, 14, 12), shell);
    abdomen.scale.set(1, 0.86, 1.32);
    abdomen.position.set(0, 0.8 * s, -0.34 * s);
    abdomen.castShadow = true;
    g.add(abdomen);
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.38 * s, 12, 10), shell);
    thorax.scale.set(1, 0.8, 1);
    thorax.position.set(0, 0.66 * s, 0.52 * s);
    g.add(thorax);
    // markings
    for (let i = 0; i < 3; i++) {
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 7, 6), this._mat(0xd8a52a, { roughness: 0.5 }));
      mark.scale.set(1, 0.4, 1.2);
      mark.position.set(0, 1.32 * s - i * 0.05 * s, -0.1 * s - i * 0.28 * s);
      g.add(mark);
    }
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff4a2a });
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 5, 4), eyeMat);
        e.position.set(sx * (0.08 + i * 0.06) * s, 0.74 * s, 0.86 * s - i * 0.05 * s);
        g.add(e);
      }
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.05 * s, 0.2 * s, 4), dark);
      fang.position.set(sx * 0.12 * s, 0.5 * s, 0.86 * s);
      fang.rotation.x = Math.PI;
      g.add(fang);
    }
    const legs = [];
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * s, 0.6 * s, 2, 6), dark);
        upper.position.set(sx * 0.5 * s, 0.62 * s, (i - 1.5) * 0.36 * s);
        upper.rotation.z = sx * 1.15;
        upper.rotation.y = sx * (0.25 + i * 0.1);
        g.add(upper);
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.045 * s, 0.55 * s, 2, 6), dark);
        lower.position.set(sx * 0.92 * s, 0.34 * s, (i - 1.5) * 0.36 * s);
        lower.rotation.z = sx * 0.35;
        g.add(lower);
        legs.push(upper);
      }
    }
    g.userData.legs = legs;
    g.userData.height = 1.7 * s;
    return g;
  }

  _crab(color) {
    const g = new THREE.Group();
    const shell = this._mat(color, { roughness: 0.42, metalness: 0.25 });
    const dark = this._mat(this._shade(color, 0.66), { roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12, 0, TAU, 0, Math.PI * 0.62), shell);
    body.scale.set(1.35, 0.66, 1.1);
    body.position.y = 0.95;
    body.castShadow = true;
    g.add(body);
    const under = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), dark);
    under.scale.set(1.25, 0.4, 1);
    under.position.y = 0.62;
    g.add(under);
    for (const sx of [-1, 1]) {
      // claw arm
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.55, 3, 7), dark);
      arm.position.set(sx * 0.95, 0.82, 0.5);
      arm.rotation.z = sx * 1.1;
      g.add(arm);
      const clawA = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.66, 6), shell);
      clawA.position.set(sx * 1.35, 0.9, 0.72);
      clawA.rotation.set(0.4, 0, sx * 0.9);
      g.add(clawA);
      const clawB = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), shell);
      clawB.position.set(sx * 1.28, 0.66, 0.74);
      clawB.rotation.set(0.5, 0, sx * 1.2);
      g.add(clawB);
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.62, 2, 6), dark);
        leg.position.set(sx * 0.88, 0.48, -0.35 - i * 0.34);
        leg.rotation.z = sx * 1.0;
        leg.rotation.y = sx * (0.3 + i * 0.2);
        g.add(leg);
      }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), new THREE.MeshBasicMaterial({ color: 0xffe070 }));
      eye.position.set(sx * 0.28, 1.28, 0.62);
      g.add(eye);
    }
    g.userData.height = 1.9;
    return g;
  }

  _golem(color) {
    const g = new THREE.Group();
    const rock = this._mat(color, { roughness: 0.95, metalness: 0.05 });
    const darkRock = this._mat(this._shade(color, 0.68), { roughness: 0.98 });
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rock);
    torso.scale.set(1.15, 1.25, 0.9);
    torso.position.y = 1.9;
    torso.castShadow = true;
    g.add(torso);
    const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), rock);
    chest.scale.set(1.2, 0.9, 0.8);
    chest.position.set(0, 2.25, 0.3);
    g.add(chest);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44, 0), darkRock);
    head.position.y = 2.95;
    head.castShadow = true;
    g.add(head);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), this._glow(0x64e0ff, 2.6));
    core.position.set(0, 2.05, 0.6);
    g.add(core);
    g.userData.core = core;
    const arms = [];
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), rock);
      shoulder.position.set(sx * 1.0, 2.3, 0);
      g.add(shoulder);
      const arm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), darkRock);
      arm.scale.set(0.8, 1.5, 0.8);
      arm.position.set(sx * 1.1, 1.5, 0);
      arm.castShadow = true;
      g.add(arm);
      g.userData['arm' + (sx < 0 ? 'L' : 'R')] = arm;
      arms.push(arm);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), rock);
      fist.position.set(sx * 1.14, 0.72, 0);
      g.add(fist);
    }
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), darkRock);
      leg.scale.set(0.85, 1.3, 0.85);
      leg.position.set(sx * 0.44, 0.6, 0);
      g.add(leg);
    }
    g.userData.height = 3.5;
    return g;
  }

  _blob(color) {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.94 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 14), m);
    body.position.y = 1.25;
    body.scale.set(1, 1.25, 1);
    body.castShadow = true;
    g.add(body);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), this._glow(0xff5566, 2.2));
    core.position.set(0, 1.55, 0.86);
    g.add(core);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 5), this._mat(this._shade(color, 0.7)));
      spike.position.set(Math.cos(a) * 0.8, 1.1 + Math.sin(a * 2) * 0.3, Math.sin(a) * 0.8);
      spike.rotation.z = -Math.cos(a) * 0.7;
      spike.rotation.x = Math.sin(a) * 0.7;
      g.add(spike);
    }
    g.userData.body = body;
    g.userData.height = 2.5;
    return g;
  }

  _snake(color) {
    const g = new THREE.Group();
    const scaleMat = this._mat(color, { roughness: 0.45, metalness: 0.25 });
    const lightMat = this._mat(this._shade(color, 1.35), { roughness: 0.5 });
    const segs = [];
    for (let i = 0; i < 6; i++) {
      const r = 0.7 - i * 0.075;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), scaleMat);
      seg.position.set(Math.sin(i * 0.7) * 0.35, 0.62 + Math.sin(i) * 0.06, -i * 0.6);
      seg.castShadow = i < 2;
      g.add(seg);
      segs.push(seg);
    }
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 3, 9), scaleMat);
    neck.position.set(0, 1.35, 0.55);
    neck.rotation.x = 0.25;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.4, 4, 10), scaleMat);
    head.position.set(0, 2.0, 0.9);
    head.rotation.x = Math.PI / 2.2;
    head.castShadow = true;
    g.add(head);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10, 0, TAU, 0, Math.PI * 0.6), lightMat);
    hood.scale.set(1.25, 0.7, 1);
    hood.position.set(0, 1.95, 0.72);
    g.add(hood);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd8ff70 }));
      eye.position.set(sx * 0.17, 2.12, 1.2);
      g.add(eye);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 4), this._mat(0xf8f0d8));
      fang.position.set(sx * 0.1, 1.92, 1.28);
      fang.rotation.x = 0.3;
      g.add(fang);
    }
    g.userData.segs = segs;
    g.userData.height = 2.8;
    return g;
  }

  _dragon(color) {
    const g = new THREE.Group();
    const scaleMat = this._mat(color, { roughness: 0.55, metalness: 0.2 });
    const belly = this._mat(this._shade(color, 1.4), { roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.0, 4, 12), scaleMat);
    body.rotation.x = Math.PI / 2.6;
    body.position.y = 1.5;
    body.castShadow = true;
    g.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), belly);
    chest.scale.set(0.95, 1, 1.1);
    chest.position.set(0, 1.18, 0.5);
    g.add(chest);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.6, 3, 9), scaleMat);
    neck.position.set(0, 2.05, 0.62);
    neck.rotation.x = 0.4;
    g.add(neck);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.3, 3, 9), scaleMat);
    head.position.set(0, 2.42, 0.9);
    head.rotation.x = Math.PI / 2.4;
    head.castShadow = true;
    g.add(head);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 6), belly);
    jaw.position.set(0, 2.34, 1.16);
    jaw.rotation.x = Math.PI / 2;
    g.add(jaw);
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 5), this._mat(0xd8ccb0));
      horn.position.set(sx * 0.14, 2.62, 0.78);
      horn.rotation.z = sx * 0.4;
      horn.rotation.x = -0.6;
      g.add(horn);
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 1, 1), this._mat(this._shade(color, 0.75), { side: THREE.DoubleSide, roughness: 0.9 }));
      wing.position.set(sx * 0.9, 1.75, -0.1);
      wing.rotation.y = sx * 0.7;
      wing.rotation.z = sx * 0.25;
      g.add(wing);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.6, 3, 7), scaleMat);
      leg.position.set(sx * 0.34, 0.55, 0.1);
      g.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 1.1, 3, 7), scaleMat);
    tail.position.set(0, 0.95, -1.0);
    tail.rotation.x = -0.9;
    g.add(tail);
    g.userData.height = 3.0;
    return g;
  }

  buildUnitModel(kind, defId, shapeIn) {
    if (kind === 'h' && HEROES[defId]) {
      const bodyOpts = {
        minotaur: { skin: 0x9a7a5a, cloth: 0x7a4a2a, height: 1.3, weapon: 'totem', horns: true, big: true, trim: 0x8a6a34 },
        paladin: { skin: 0xe2c4a2, cloth: 0xd8c070, height: 1.1, weapon: 'hammer', helm: true, crest: true, cape: true, trim: 0xe0c878 },
        knight: { skin: 0xe2c4a2, cloth: 0x9aa8b8, height: 1.12, weapon: 'sword', helm: true, crest: true, cape: true, trim: 0xb8c0cc },
        berserker: { skin: 0xd8a080, cloth: 0x8a3a22, height: 1.14, weapon: 'axe', horns: true },
        archer: { skin: 0xd6a884, cloth: 0x3a6a3a, height: 1.02, weapon: 'bow', hood: true },
        huntress: { skin: 0xc8a0d0, cloth: 0x4a3a6a, height: 1.02, weapon: 'glaive', cape: true, trim: 0x9aa0b8 },
        shadow: { skin: 0x6a4a7a, cloth: 0x241a30, height: 1.05, weapon: 'dagger', hood: true, cape: true },
        pirate: { skin: 0xc89a72, cloth: 0x7a3a2a, height: 1.04, weapon: 'pistol', trim: 0xa8862a },
        firelord: { skin: 0xd06a3a, cloth: 0x8a2a1a, height: 1.12, weapon: 'staff', horns: true, trim: 0xe09040 },
        stormlord: { skin: 0xa8b8d8, cloth: 0x2a4a7a, height: 1.14, weapon: 'staff', cape: true, trim: 0x9ac0e0 },
        timekeeper: { skin: 0xd8c8a8, cloth: 0x4a4a6a, height: 1.06, weapon: 'staff', helm: true, trim: 0xc8b060 },
        priestess: { skin: 0xe0c0b0, cloth: 0x6a5a9a, height: 1.0, weapon: 'bow', cape: true, trim: 0xd8c070 },
      };
      return this._humanoid(bodyOpts[defId] || { height: 1.05 });
    }

    const shape = shapeIn || (BOSSES[defId] && BOSSES[defId].shape) || (CREEPS[defId] && CREEPS[defId].shape);
    const def = CREEPS[defId] || BOSSES[defId] || {};
    const color = parseInt(String(def.color || '#888888').replace('#', ''), 16);
    const boss = kind === 'b';

    let model;
    switch (shape) {
      case 'spider': model = this._spider(color, boss ? 1.9 : def.hp > 400 ? 1.3 : 1); break;
      case 'boar': model = this._beast({ body: color, len: 1.5, height: 0.8, fangs: true }); break;
      case 'centaur':
        model = new THREE.Group();
        model.add(this._beast({ body: color, len: 1.6, height: 0.9, mane: this._shade(color, 0.7) }));
        {
          const torso = this._humanoid({ skin: color, cloth: this._shade(color, 0.6), height: 0.78, weapon: 'axe' });
          torso.position.set(0, 1.1, 0.3);
          torso.scale.setScalar(0.95);
          model.add(torso);
        }
        break;
      case 'wolf': model = this._beast({ body: color, len: 2.0, height: 1.02, mane: 0xd8dde4, fangs: true }); break;
      case 'skeleton': model = this._humanoid({ skin: color, cloth: this._shade(color, 0.55), height: 1.0, weapon: 'sword', trim: 0x8a8a92 }); break;
      case 'troll': model = this._humanoid({ skin: color, cloth: this._shade(color, 0.5), height: 1.1, weapon: 'axe', big: true }); break;
      case 'murloc': model = this._humanoid({ skin: color, cloth: this._shade(color, 0.6), height: 0.82, weapon: 'dagger', big: true }); break;
      case 'satyr': model = this._humanoid({ skin: color, cloth: 0x3a2418, height: 1.12, weapon: 'axe', horns: true, trim: 0x4a3a2a }); break;
      case 'ghoul': model = this._humanoid({ skin: color, cloth: 0x3a3630, height: 1.08, weapon: 'sword', hood: true, big: true }); break;
      case 'dragon': model = this._dragon(color); break;
      case 'golem': model = this._golem(color); break;
      case 'crab': model = this._crab(color); break;
      case 'blood': model = this._blob(color); break;
      case 'snake': model = this._snake(color); break;
      case 'necromancer': model = this._humanoid({ skin: 0xc0b0c8, cloth: 0x4a2a6a, height: 1.3, weapon: 'staff', hood: true, cape: true, trim: 0x6a4a9a }); break;
      case 'brewmaster': model = this._humanoid({ skin: 0xd8b890, cloth: 0x9a7a2a, height: 1.35, weapon: 'totem', big: true, trim: 0xb8862a }); break;
      case 'beastmaster': model = this._humanoid({ skin: 0xc8a878, cloth: 0x6a4a2a, height: 1.35, weapon: 'axe', horns: true }); break;
      case 'doom': {
        model = this._humanoid({ skin: 0x8a3a2a, cloth: 0x4a2418, height: 1.55, weapon: 'sword', helm: true, crest: true, big: true, trim: 0xc04030 });
        // glowing eyes and shoulder spikes for the final boss
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), new THREE.MeshBasicMaterial({ color: 0xffde60 }));
          eye.position.set(sx * 0.17, 3.56, 0.3);
          model.add(eye);
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.6, 6), this._mat(0x2a1410, { roughness: 0.6 }));
          spike.position.set(sx * 0.62, 3.05, 0);
          spike.rotation.z = sx * 0.5;
          model.add(spike);
        }
        break;
      }
      default: model = this._humanoid({ skin: 0xa08060, cloth: color || 0x666666, height: 1.0, weapon: 'sword' });
    }
    if (boss) model.scale.setScalar(1.32);
    return model;
  }

  // --------------------------------------------------------------- lifecycle
  _makeUnit(rec) {
    const group = new THREE.Group();
    const model = this.buildUnitModel(rec.k, rec.def, rec.shape);
    model.scale.multiplyScalar(1.15);
    group.add(model);
    group.position.set(rec.x, 0, rec.z);

    // soft contact shadow under the feet
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(rec.k === 'b' ? 2.6 : rec.k === 'h' ? 1.35 : 1.1, 18),
      new THREE.MeshBasicMaterial({ color: 0x3a2410, transparent: true, opacity: 0.42, depthWrite: false }),
    );
    shadow.geometry.rotateX(-Math.PI / 2);
    shadow.position.y = 0.05;
    group.add(shadow);

    if (rec.k === 'h') {
      const ringColor = [0x63a6f0, 0xef6a52, 0x7ad06a, 0xe0b04a, 0xa877e0, 0x40c8c8, 0xe080c0, 0xcfcfcf][(rec.c || 0) % 8];
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.34, 28),
        new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      ring.geometry.rotateX(-Math.PI / 2);
      ring.position.y = 0.08;
      group.add(ring);
    }
    if (rec.k === 'b') {
      const aura = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.6, 32),
        new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      aura.geometry.rotateX(-Math.PI / 2);
      aura.position.y = 0.07;
      group.add(aura);
    }

    this.scene.add(group);
    return group;
  }

  setLocalHero(id) { this.localHeroId = id; }
  setFocus(id) { this.focusId = id; }

  // ------------------------------------------------------------------- sync
  sync(state, dt) {
    this.time += dt;
    const now = performance.now();
    const body = this.focusId || this.localHeroId;

    // units
    const seen = new Set();
    for (const u of state.units) {
      seen.add(u.i);
      let rec = this.units.get(u.i);
      if (!rec) {
        rec = {
          id: u.i, k: u.k, def: u.def, shape: u.shape, c: u.c,
          x: u.x, z: u.z, dir: u.d || 0, tx: u.x, tz: u.z, tdir: u.d || 0,
          hp: u.hp, mhp: u.mhp, dead: u.dead, attackAnim: 0, walkPhase: Math.random() * TAU,
          moving: false, group: null, bob: 0,
        };
        rec.group = this._makeUnit(rec);
        this.units.set(u.i, rec);
      }
      // prediction for the local hero makes movement feel immediate
      if (u.i === this.localHeroId && this.prediction) {
        rec.tx = this.prediction.x; rec.tz = this.prediction.z;
      } else {
        rec.tx = u.x; rec.tz = u.z;
      }
      rec.tdir = u.d || 0;
      rec.hp = u.hp; rec.mhp = u.mhp; rec.mp = u.mp; rec.mmp = u.mmp;
      rec.dead = !!u.dead;
      rec.moving = !!u.mv;
      if (u.stun > 0) rec.stun = u.stun;
      rec.anim = (rec.anim || 0) + dt * (rec.moving ? 9 : 2.2);
    }
    for (const [id, rec] of this.units) {
      if (seen.has(id)) continue;
      this.scene.remove(rec.group);
      this.units.delete(id);
    }

    // interpolate transforms, drive simple walk / attack animation
    const k = 1 - Math.pow(0.0015, dt);
    for (const rec of this.units.values()) {
      rec.x += (rec.tx - rec.x) * k;
      rec.z += (rec.tz - rec.z) * k;
      let dd = rec.tdir - rec.dir;
      while (dd > Math.PI) dd -= TAU;
      while (dd < -Math.PI) dd += TAU;
      rec.dir += dd * Math.min(1, dt * 12);

      const g = rec.group;
      g.position.set(rec.x, 0, rec.z);
      g.rotation.y = rec.dir;
      if (rec.dead) {
        g.rotation.z = Math.min(g.rotation.z + dt * 3.2, 1.45);
        g.position.y = -0.25;
        continue;
      }
      g.rotation.z = 0;
      g.position.y = 0;

      const model = g.children[0];
      const ud = model.userData;
      const phase = rec.anim || 0;
      if (ud.legs) {
        for (let i = 0; i < ud.legs.length; i++) {
          const l = ud.legs[i];
          l.rotation.x = rec.moving ? Math.sin(phase + (i % 2 ? Math.PI : 0)) * 0.55 : Math.sin(phase * 0.4 + i) * 0.05;
        }
      }
      if (rec.moving && ud.legs) model.position.y = Math.abs(Math.sin(phase)) * 0.06;
      else model.position.y = Math.sin(phase * 0.8) * 0.02;

      if (ud.arms) {
        const sw = rec.attackAnim > 0 ? -1.4 + rec.attackAnim * 2.2 : Math.sin(phase) * 0.16 * (rec.moving ? 1 : 0.4);
        ud.arms[1].rotation.x = sw;
        ud.arms[0].rotation.x = -sw * 0.5;
      }
      if (ud.weapon) ud.weapon.rotation.x = rec.attackAnim > 0 ? -rec.attackAnim * 1.5 : 0;
      if (rec.attackAnim > 0) rec.attackAnim = Math.max(0, rec.attackAnim - dt * 3.2);
      if (ud.gem) ud.gem.rotation.y += dt * 1.6;
      if (ud.core) ud.core.rotation.y += dt * 1.2;
      if (ud.segs) ud.segs.forEach((s, i) => { s.position.y = 0.62 + Math.sin(this.time * 2 + i * 0.7) * 0.07; });
      if (ud.cape) ud.cape.rotation.x = Math.sin(this.time * 1.6 + rec.id) * 0.05 + (rec.moving ? 0.12 : 0);
    }

    // projectiles
    const seenP = new Set();
    for (const p of state.proj || []) {
      seenP.add(p.i);
      let rec = this.projectiles.get(p.i);
      if (!rec) {
        const arrow = p.k === 'arrow';
        const color = p.c || (arrow ? '#ffd080' : '#ff9a40');
        const core = new THREE.Mesh(
          arrow ? new THREE.CapsuleGeometry(0.06, 0.5, 2, 6) : new THREE.SphereGeometry(0.24, 8, 6),
          new THREE.MeshBasicMaterial({ color }),
        );
        if (arrow) core.rotation.x = Math.PI / 2;
        const halo = new THREE.Mesh(new THREE.SphereGeometry(arrow ? 0.18 : 0.45, 8, 6),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
        const g = new THREE.Group();
        g.add(core, halo);
        this.scene.add(g);
        rec = { group: g, x: p.x, z: p.z };
        this.projectiles.set(p.i, rec);
      }
      rec.x += (p.x - rec.x) * 0.5;
      rec.z += (p.z - rec.z) * 0.5;
      rec.group.position.set(rec.x, 1.3, rec.z);
      if (p.x2 !== undefined) rec.group.rotation.y = Math.atan2(p.x2 - p.x, p.z2 - p.z);
    }
    for (const [id, rec] of this.projectiles) {
      if (seenP.has(id)) continue;
      this.scene.remove(rec.group);
      this.projectiles.delete(id);
    }

    // camera
    const target = this.units.get(body);
    if (target) {
      this.camLook.lerp(new THREE.Vector3(target.x, 1.4, target.z), 1 - Math.pow(0.002, dt));
    } else if (!this.camLook.lengthSq || this.camLook.z === 34) {
      this.camLook.lerp(new THREE.Vector3(0, 1.4, 34), 1 - Math.pow(0.002, dt));
    }
    this.camTarget.set(this.camLook.x, 0, this.camLook.z);
    const desired = new THREE.Vector3(
      this.camLook.x,
      this.camDist * 0.78,
      this.camLook.z + this.camDist * 1.15,
    );
    this.camPos.lerp(desired, 1 - Math.pow(0.0009, dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // torches flicker, water shimmers, fountain orb pulses
    for (const t of this.torches || []) {
      const f = 1 + Math.sin(this.time * 9 + t.phase) * 0.12 + Math.sin(this.time * 21 + t.phase * 2) * 0.06;
      t.flame.scale.set(f, 0.86 + f * 0.3, f);
      t.light.intensity = 7.5 * f;
    }
    if (this.fountainOrb) {
      this.fountainOrb.rotation.y += dt * 0.6;
      this.fountainOrb.position.y = 5.1 + Math.sin(this.time * 1.6) * 0.12;
    }
    if (this.water) this.water.position.y = 1.28 + Math.sin(this.time * 1.2) * 0.02;
    for (const j of this.jets || []) j.scale.y = 0.85 + Math.sin(this.time * 6 + j.position.x) * 0.2;
    for (const g of this.gates || []) g.material.opacity = 0.26 + Math.sin(this.time * 1.7 + g.position.x) * 0.08;

    // effects
    this._updateFx(dt, now);

    this.renderer.render(this.scene, this.camera);
  }

  // --------------------------------------------------------------------- fx
  addFx(ev) {
    const now = performance.now();
    const dur = ev.dur || 0.6;
    const base = { born: now, dur, kind: ev.k, meshes: [] };
    const push = (mesh) => {
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      base.meshes.push(mesh);
      return mesh;
    };
    switch (ev.k) {
      case 'ring': {
        const geo = new THREE.RingGeometry(0.55, 0.9, 40);
        geo.rotateX(-Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: ev.color || '#ffb060', transparent: true, opacity: 0.75, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        m.position.set(ev.x, 0.16, ev.z);
        m.scale.setScalar(ev.r || 5);
        base.grow = (ev.r || 5) * 1.35;
        break;
      }
      case 'telegraph': {
        const geo = new THREE.RingGeometry(0.86, 1, 48);
        geo.rotateX(-Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: '#ff5a3a', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
        })));
        m.position.set(ev.x, 0.12, ev.z);
        m.scale.setScalar(ev.r || 5);
        const fill = push(new THREE.Mesh((() => { const g2 = new THREE.CircleGeometry(1, 32); g2.rotateX(-Math.PI / 2); return g2; })(),
          new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
        fill.position.set(ev.x, 0.11, ev.z);
        fill.scale.setScalar((ev.r || 5) * 0.94);
        break;
      }
      case 'line': {
        const dx = ev.x2 - ev.x, dz = ev.z2 - ev.z;
        const len = Math.hypot(dx, dz) || 1;
        const geo = new THREE.PlaneGeometry(ev.w || 3, len, 1, 6);
        geo.rotateX(Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: ev.color || '#ffd080', transparent: true, opacity: 0.7, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        m.position.set((ev.x + ev.x2) / 2, 0.2, (ev.z + ev.z2) / 2);
        m.rotation.y = Math.atan2(dx, dz);
        break;
      }
      case 'cone': {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.absarc(0, 0, ev.len || 10, -Math.PI / 2 - (ev.spread || 0.5), -Math.PI / 2 + (ev.spread || 0.5), false);
        shape.lineTo(0, 0);
        const geo = new THREE.ShapeGeometry(shape, 24);
        geo.rotateX(-Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: ev.color || '#b0ffb0', transparent: true, opacity: 0.55, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        m.position.set(ev.x, 0.18, ev.z);
        m.rotation.y = ev.ang || 0;
        break;
      }
      case 'beam': {
        const dx = (ev.x2 ?? ev.x) - ev.x, dz = (ev.z2 ?? ev.z) - ev.z;
        const len = Math.hypot(dx, dz) || 1;
        const m = push(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 10, 1, true),
          new THREE.MeshBasicMaterial({ color: ev.color || '#a0e0ff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })));
        m.position.set(ev.x + dx / 2, 1.4, ev.z + dz / 2);
        m.rotation.z = Math.PI / 2;
        m.rotation.y = -Math.atan2(dz, dx);
        const halo = push(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, len, 10, 1, true),
          new THREE.MeshBasicMaterial({ color: ev.color || '#a0e0ff', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));
        halo.position.copy(m.position);
        halo.rotation.copy(m.rotation);
        break;
      }
      case 'dash': {
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          const m = push(new THREE.Mesh(new THREE.SphereGeometry(0.3 - t * 0.12, 8, 6),
            new THREE.MeshBasicMaterial({ color: ev.color || '#c0e0ff', transparent: true, opacity: 0.5 * (1 - t), blending: THREE.AdditiveBlending, depthWrite: false })));
          m.position.set(ev.x + ((ev.x2 ?? ev.x) - ev.x) * t, 1.1, ev.z + ((ev.z2 ?? ev.z) - ev.z) * t);
          base.fade = true;
        }
        break;
      }
      case 'heal':
      case 'aura': {
        const geo = new THREE.RingGeometry(0.7, 1, 32);
        geo.rotateX(-Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: ev.color || '#9dffb0', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
        })));
        m.position.set(ev.x, 0.14, ev.z);
        m.scale.setScalar(ev.r || 4);
        base.grow = (ev.r || 4) * 1.3;
        break;
      }
      case 'spawn': {
        const m = push(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.5, 3.2, 14, 1, true),
          new THREE.MeshBasicMaterial({ color: ev.color || '#7ad0ff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
        m.position.set(ev.x, 1.6, ev.z);
        break;
      }
      case 'death': {
        const geo = new THREE.RingGeometry(0.4, 0.8, 32);
        geo.rotateX(-Math.PI / 2);
        const m = push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: ev.color || '#ffcc40', transparent: true, opacity: 0.7, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        m.position.set(ev.x, 0.16, ev.z);
        m.scale.setScalar(1.6);
        base.grow = 3.6;
        break;
      }
      case 'levelup': {
        const m = push(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.1, 8, 28),
          new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
        m.position.set(ev.x, 0.5, ev.z);
        m.rotation.x = Math.PI / 2;
        base.rise = 3.2;
        break;
      }
      default: {
        const m = push(new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8),
          new THREE.MeshBasicMaterial({ color: ev.color || '#ffffff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
        m.position.set(ev.x, 1.2, ev.z);
      }
    }
    this.fxList.push(base);
    if (this.fxList.length > 70) {
      const old = this.fxList.shift();
      for (const m of old.meshes) this.scene.remove(m);
    }
  }

  _updateFx(dt, now) {
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      const t = (now - fx.born) / 1000 / fx.dur;
      if (t >= 1) {
        for (const m of fx.meshes) this.scene.remove(m);
        this.fxList.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      for (const m of fx.meshes) {
        if (m.material) m.material.opacity = Math.max(0, (m.userData.baseOpacity ?? 0.7) * fade);
        if (fx.grow) m.scale.setScalar(fx.grow * (0.35 + t * 0.9));
        if (fx.rise) m.position.y = 0.5 + t * fx.rise;
      }
      if (fx.kind === 'telegraph') {
        const m = fx.meshes[0];
        if (m) m.material.opacity = 0.35 + Math.sin(now / 90) * 0.2;
      }
    }
  }

  triggerAttack(unitId) {
    const rec = this.units.get(unitId);
    if (rec) rec.attackAnim = 1;
  }

  // --------------------------------------------------------------- helpers
  screenToGround(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    ray.ray.intersectPlane(plane, hit);
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  projectToScreen(x, z, y = 3.2) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const px = (v.x * 0.5 + 0.5) * (rect.width || 1280);
    const py = (-v.y * 0.5 + 0.5) * (rect.height || 720);
    const onScreen = v.z < 1 && px > -40 && px < (rect.width || 1280) + 40 && py > -40 && py < (rect.height || 720) + 40;
    return { x: px, y: py, visible: onScreen };
  }

  zoom(delta) {
    this.camDist = Math.max(11, Math.min(38, this.camDist + delta));
  }
}

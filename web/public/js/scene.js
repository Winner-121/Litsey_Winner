// Three.js world: arena, procedural units, effects, camera.
import * as THREE from 'three';
import { HEROES, CREEPS, BOSSES, ARENA } from '/shared/config.js';

const TAU = Math.PI * 2;

export class World {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0a09);
    this.scene.fog = new THREE.Fog(0x0b0a09, 90, 165);

    this.camera = new THREE.PerspectiveCamera(46, container.clientWidth / container.clientHeight, 0.5, 400);
    this.camDist = 30;
    this.camHeight = 24;
    this.camTarget = new THREE.Vector3(0, 0, 34);
    this.camPos = new THREE.Vector3(0, 30, 60);

    this.units = new Map();       // id -> { group, kind, defId, shape, x, z, dir, hpFrac, ... }
    this.labels = new Map();
    this.projectiles = new Map();
    this.fxList = [];
    this.localHeroId = null;
    this.focusId = null;
    this.time = 0;
    this.aim = new THREE.Vector3();

    this._buildLights();
    this._buildArena();
    this._buildFountain();
    this._buildGates();
    this._buildShops();
    this._buildDecor();

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ------------------------------------------------------------------ build
  _buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x9fb4d0, 0x4a3a28, 1.15));
    const dir = new THREE.DirectionalLight(0xffe2b8, 1.35);
    dir.position.set(40, 70, 30);
    this.scene.add(dir);
    const back = new THREE.DirectionalLight(0x5a6a9a, 0.55);
    back.position.set(-40, 30, -50);
    this.scene.add(back);
    this.ambient = new THREE.AmbientLight(0x332a20, 1.0);
    this.scene.add(this.ambient);
  }

  _groundTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 512, 512);
    grd.addColorStop(0, '#6b5a3e');
    grd.addColorStop(0.5, '#7b6746');
    grd.addColorStop(1, '#5e4e34');
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const r = Math.random() * 2.6 + 0.3;
      const sh = Math.random();
      g.fillStyle = sh > 0.55 ? `rgba(150,130,95,${0.10 + Math.random() * 0.16})`
        : `rgba(45,35,22,${0.08 + Math.random() * 0.18})`;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // faint stone tiles
    g.strokeStyle = 'rgba(30,24,16,0.18)';
    g.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
    tex.anisotropy = 4;
    return tex;
  }

  _buildArena() {
    const size = ARENA.half * 2;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size, 1, 1),
      new THREE.MeshLambertMaterial({ map: this._groundTexture() }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // darker outer ground beyond the walls
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), new THREE.MeshLambertMaterial({ color: 0x1a1610 }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.3;
    this.scene.add(outer);

    // arena ring markings
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(20, 20.5, 64),
      new THREE.MeshBasicMaterial({ color: 0x8a6a2a, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    ring.geometry.rotateX(-Math.PI / 2);
    ring.position.y = 0.02;
    this.scene.add(ring);

    // walls
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x4a4237 });
    const h = 3.2;
    const blockGeo = new THREE.BoxGeometry(6.4, h, 1.6);
    const half = ARENA.half;
    for (let i = -half; i < half; i += 6.4) {
      for (const [x, z, rot] of [
        [i + 3.2, -half, 0], [i + 3.2, half, 0],
        [-half, i + 3.2, Math.PI / 2], [half, i + 3.2, Math.PI / 2],
      ]) {
        const b = new THREE.Mesh(blockGeo, wallMat);
        b.position.set(x, h / 2, z);
        b.rotation.y = rot;
        this.scene.add(b);
      }
    }
    // corner pylons
    const pylonMat = new THREE.MeshLambertMaterial({ color: 0x5a4a34 });
    for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 7, 8), pylonMat);
      p.position.set(x, 3.5, z);
      this.scene.add(p);
    }
  }

  _buildFountain() {
    const f = ARENA.fountain;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(f.r + 1.6, f.r + 2.2, 0.9, 32),
      new THREE.MeshLambertMaterial({ color: 0x5b5348 }));
    base.position.set(f.x, 0.45, f.z);
    this.scene.add(base);
    this.water = new THREE.Mesh(new THREE.CircleGeometry(f.r, 40),
      new THREE.MeshStandardMaterial({ color: 0x2f7fc0, emissive: 0x1a4a80, emissiveIntensity: 0.7, transparent: true, opacity: 0.85, roughness: 0.2 }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(f.x, 0.92, f.z);
    this.scene.add(this.water);
    // statue
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 4.4, 8), new THREE.MeshLambertMaterial({ color: 0x8a8175 }));
    st.position.set(f.x, 3.1, f.z);
    this.scene.add(st);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe090, emissive: 0xffc050, emissiveIntensity: 1.5 }));
    orb.position.set(f.x, 5.6, f.z);
    this.scene.add(orb);
    this.fountainOrb = orb;
    const light = new THREE.PointLight(0xffcc66, 2.2, 34);
    light.position.set(f.x, 6, f.z);
    this.scene.add(light);
  }

  _buildGates() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x2a2420 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x8b2fd0, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    for (const s of ARENA.spawnZones) {
      const g = new THREE.Group();
      const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.7, 8, 18, Math.PI), mat);
      arch.position.y = 4.2;
      g.add(arch);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(3.6, 24, 0, Math.PI), glow);
      inner.position.y = 4.2;
      g.add(inner);
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 4.4, 6), mat);
      p1.position.set(-4.2, 2.2, 0); g.add(p1);
      const p2 = p1.clone(); p2.position.x = 4.2; g.add(p2);
      g.position.set(s.x, 0, s.z);
      g.lookAt(0, 0, 0);
      this.scene.add(g);
      this.gates = this.gates || [];
      this.gates.push(inner);
    }
  }

  _buildShops() {
    const spots = [[-13, 36], [13, 36], [0, 30]];
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const counter = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 1.6), new THREE.MeshLambertMaterial({ color: 0x6b4f2c }));
      counter.position.y = 0.6; g.add(counter);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.4, 4), new THREE.MeshLambertMaterial({ color: 0x8a3a2a }));
      roof.position.y = 4.2; roof.rotation.y = Math.PI / 4; g.add(roof);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.6, 6), new THREE.MeshLambertMaterial({ color: 0x4a3a24 }));
      pole.position.set(-2.2, 1.8, 0); g.add(pole);
      const pole2 = pole.clone(); pole2.position.x = 2.2; g.add(pole2);
      g.position.set(x, 0, z);
      g.lookAt(0, 0, 44);
      this.scene.add(g);
    }
  }

  _buildDecor() {
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x4b463c });
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const r = 26 + Math.random() * 22;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 26) continue;
      const s = 0.6 + Math.random() * 1.5;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, s * 0.4, z);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      this.scene.add(rock);
    }
    // braziers
    this.braziers = [];
    const brazierMat = new THREE.MeshLambertMaterial({ color: 0x3a3228 });
    for (const [x, z] of [[-24, 24], [24, 24], [-30, -6], [30, -6], [-16, -26], [16, -26]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 1.6, 8), brazierMat);
      b.position.set(x, 0.8, z); this.scene.add(b);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 7),
        new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: 0.9 }));
      fire.position.set(x, 2.6, z); this.scene.add(fire);
      const l = new THREE.PointLight(0xff8a30, 1.5, 22);
      l.position.set(x, 3.2, z);
      this.scene.add(l);
      this.braziers.push({ fire, light: l, phase: Math.random() * TAU });
    }
  }

  // ------------------------------------------------------------------ units
  _mat(color, opts = {}) {
    return new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });
  }

  _humanoid({ skin = 0xd8b090, cloth = 0x804020, height = 1, weapon = 'sword', hood = false, helm = false, cape = false, extra = null }) {
    const g = new THREE.Group();
    const s = height;
    const legMat = this._mat(new THREE.Color(cloth).multiplyScalar(0.7).getHex());
    const bodyMat = this._mat(cloth);
    const skinMat = this._mat(skin);
    const legGeo = new THREE.BoxGeometry(0.42 * s, 1.0 * s, 0.42 * s);
    const l1 = new THREE.Mesh(legGeo, legMat); l1.position.set(-0.26 * s, 0.5 * s, 0); g.add(l1);
    const l2 = new THREE.Mesh(legGeo, legMat); l2.position.set(0.26 * s, 0.5 * s, 0); g.add(l2);
    g.userData.legs = [l1, l2];
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95 * s, 1.1 * s, 0.62 * s), bodyMat);
    torso.position.y = 1.6 * s; g.add(torso);
    if (cape) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.9 * s, 1.3 * s), this._mat(new THREE.Color(cloth).multiplyScalar(0.55).getHex(), { side: THREE.DoubleSide }));
      c.position.set(0, 1.6 * s, -0.36 * s); g.add(c);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34 * s, 10, 8), skinMat);
    head.position.y = 2.42 * s; g.add(head);
    if (helm) {
      const hm = new THREE.Mesh(new THREE.ConeGeometry(0.38 * s, 0.5 * s, 8), this._mat(0x9a9aa4));
      hm.position.y = 2.66 * s; g.add(hm);
    }
    if (hood) {
      const hd = new THREE.Mesh(new THREE.ConeGeometry(0.44 * s, 0.66 * s, 8), this._mat(new THREE.Color(cloth).multiplyScalar(0.85).getHex()));
      hd.position.y = 2.55 * s; g.add(hd);
    }
    // arms
    const armGeo = new THREE.BoxGeometry(0.24 * s, 0.95 * s, 0.24 * s);
    const a1 = new THREE.Mesh(armGeo, skinMat); a1.position.set(-0.62 * s, 1.62 * s, 0); g.add(a1);
    const a2 = new THREE.Mesh(armGeo, skinMat); a2.position.set(0.62 * s, 1.62 * s, 0); g.add(a2);
    g.userData.arms = [a1, a2];
    // weapon in right hand
    const w = new THREE.Group();
    let wm;
    switch (weapon) {
      case 'axe':
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 1.5 * s, 0.12 * s), this._mat(0x6a4a2a));
        w.add(wm);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55 * s, 0.5 * s, 0.1 * s), this._mat(0xb8b8c0));
        blade.position.set(0.2 * s, 0.66 * s, 0); w.add(blade);
        break;
      case 'sword':
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 1.35 * s, 0.1 * s), this._mat(0xc8ccd4));
        wm.position.y = 0.3 * s; w.add(wm);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.1 * s, 0.14 * s), this._mat(0x8a6a30));
        guard.position.y = -0.35 * s; w.add(guard);
        break;
      case 'hammer':
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 1.4 * s, 0.14 * s), this._mat(0x6a4a2a));
        wm.position.y = 0.2 * s; w.add(wm);
        const headH = new THREE.Mesh(new THREE.BoxGeometry(0.6 * s, 0.45 * s, 0.45 * s), this._mat(0xd8c070));
        headH.position.y = 0.95 * s; w.add(headH);
        break;
      case 'bow':
        wm = new THREE.Mesh(new THREE.TorusGeometry(0.62 * s, 0.07 * s, 6, 14, Math.PI * 1.2), this._mat(0x7a5a2a));
        wm.rotation.z = Math.PI / 2; w.add(wm);
        break;
      case 'staff':
        wm = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.1 * s, 2.1 * s, 6), this._mat(0x5a3f24));
        wm.position.y = 0.4 * s; w.add(wm);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * s), new THREE.MeshStandardMaterial({ color: 0x60d0ff, emissive: 0x2080c0, emissiveIntensity: 1.2 }));
        gem.position.y = 1.5 * s; w.add(gem);
        g.userData.gem = gem;
        break;
      case 'dagger':
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.7 * s, 0.08 * s), this._mat(0xd0d4dc));
        wm.position.y = 0.2 * s; w.add(wm);
        break;
      case 'glaive':
        wm = new THREE.Mesh(new THREE.TorusGeometry(0.45 * s, 0.07 * s, 5, 12, Math.PI * 1.6), this._mat(0xc0d0e0));
        w.add(wm);
        break;
      case 'pistol':
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.2 * s, 0.62 * s), this._mat(0x4a4a52));
        wm.position.set(0, 0.1 * s, 0.3 * s); w.add(wm);
        break;
      case 'totem':
        wm = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 1.9 * s, 6), this._mat(0x7a5230));
        wm.position.y = 0.4 * s; w.add(wm);
        const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24 * s, 8, 6), this._mat(0xd8d0b8));
        skull.position.y = 1.45 * s; w.add(skull);
        break;
      default:
        wm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), this._mat(0xaaaaaa));
        w.add(wm);
    }
    w.position.set(0.72 * s, 1.5 * s, 0.18 * s);
    w.rotation.z = -0.22;
    g.add(w);
    g.userData.weapon = w;
    if (extra) extra(g, s);
    g.userData.height = 2.9 * s;
    return g;
  }

  _quadruped({ body = 0x8a6a4a, head = 0x8a6a4a, len = 1.6, height = 0.9, horns = false, wings = false, legs = 4 }) {
    const g = new THREE.Group();
    const bm = this._mat(body);
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, height, len), bm);
    bodyMesh.position.y = height + 0.35;
    g.add(bodyMesh);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.66, 0.9), this._mat(head));
    hd.position.set(0, height + 0.6, len / 2 + 0.4);
    g.add(hd);
    const legGeo = new THREE.BoxGeometry(0.26, height, 0.26);
    const legMat = this._mat(new THREE.Color(body).multiplyScalar(0.8).getHex());
    const legMeshes = [];
    for (const [x, z] of [[-0.45, len / 2 - 0.25], [0.45, len / 2 - 0.25], [-0.45, -len / 2 + 0.25], [0.45, -len / 2 + 0.25]]) {
      const l = new THREE.Mesh(legGeo, legMat);
      l.position.set(x, height / 2, z);
      g.add(l); legMeshes.push(l);
    }
    if (horns) {
      for (const sx of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 6), this._mat(0xd8d0b0));
        h.position.set(sx * 0.25, height + 1.0, len / 2 + 0.5);
        h.rotation.z = sx * 0.4;
        g.add(h);
      }
    }
    if (wings) {
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), this._mat(0x4a3a2a, { side: THREE.DoubleSide }));
        wing.position.set(sx * 1.15, height + 0.9, -0.1);
        wing.rotation.y = sx * 0.45;
        wing.rotation.z = sx * 0.2;
        g.add(wing);
      }
    }
    g.userData.legs = legMeshes;
    g.userData.height = height + 1.4;
    return g;
  }

  _spider(color, scale = 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62 * scale, 10, 8), this._mat(color));
    body.scale.set(1, 0.75, 1.25);
    body.position.y = 0.75 * scale;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3 * scale, 8, 6), this._mat(color));
    head.position.set(0, 0.66 * scale, 0.72 * scale);
    g.add(head);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 6, 5), eyeMat);
      e.position.set(sx * 0.14 * scale, 0.76 * scale, 0.92 * scale);
      g.add(e);
    }
    const legGeo = new THREE.BoxGeometry(0.08 * scale, 0.08 * scale, 1.1 * scale);
    const legMat = this._mat(new THREE.Color(color).multiplyScalar(0.6).getHex());
    const legs = [];
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const l = new THREE.Mesh(legGeo, legMat);
        l.position.set(sx * 0.45 * scale, 0.62 * scale, (i - 1.5) * 0.32 * scale);
        l.rotation.z = sx * 0.55;
        l.rotation.y = sx * (0.5 + i * 0.12);
        g.add(l); legs.push(l);
      }
    }
    g.userData.legs = legs;
    g.userData.height = 1.8 * scale;
    return g;
  }

  _crab(color) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), this._mat(color));
    body.scale.set(1.35, 0.6, 1);
    body.position.y = 0.85;
    g.add(body);
    for (const sx of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.9), this._mat(new THREE.Color(color).multiplyScalar(1.15).getHex()));
      claw.position.set(sx * 1.1, 0.75, 0.55);
      claw.rotation.y = sx * 0.35;
      g.add(claw);
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.95), this._mat(new THREE.Color(color).multiplyScalar(0.7).getHex()));
        leg.position.set(sx * 0.95, 0.4, -0.3 - i * 0.35);
        leg.rotation.y = sx * (0.4 + i * 0.25);
        g.add(leg);
      }
    }
    g.userData.height = 1.9;
    return g;
  }

  _golem(color) {
    const g = new THREE.Group();
    const m = this._mat(color);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.1), m);
    body.position.y = 1.75; g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), this._mat(new THREE.Color(color).multiplyScalar(1.1).getHex()));
    head.position.y = 2.85; g.add(head);
    const armMat = this._mat(new THREE.Color(color).multiplyScalar(0.9).getHex());
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.5, 0.55), armMat);
      arm.position.set(sx * 1.05, 1.6, 0); g.add(arm);
      g.userData['arm' + (sx < 0 ? 'L' : 'R')] = arm;
    }
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.6), armMat);
      leg.position.set(sx * 0.42, 0.5, 0); g.add(leg);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0x60e0ff }));
    core.position.set(0, 1.9, 0.58); g.add(core);
    g.userData.core = core;
    g.userData.height = 3.4;
    return g;
  }

  _blob(color) {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1, flatShading: true });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), m);
    body.position.y = 1.25;
    body.scale.set(1, 1.25, 1);
    g.add(body);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5060 }));
    inner.position.set(0, 1.55, 0.9);
    g.add(inner);
    g.userData.body = body;
    g.userData.height = 2.4;
    return g;
  }

  _snake(color) {
    const g = new THREE.Group();
    const m = this._mat(color);
    const segs = [];
    for (let i = 0; i < 5; i++) {
      const r = 0.62 - i * 0.06;
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), m);
      s.position.set(0, 0.62, -i * 0.62);
      g.add(s); segs.push(s);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7), this._mat(new THREE.Color(color).multiplyScalar(1.2).getHex()));
    head.position.set(0, 1.5, 0.7);
    g.add(head);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.5, 10), this._mat(new THREE.Color(color).multiplyScalar(0.8).getHex()));
    hood.position.set(0, 1.75, 0.55);
    hood.rotation.x = Math.PI;
    g.add(hood);
    g.userData.segs = segs;
    g.userData.height = 2.6;
    return g;
  }

  buildUnitModel(kind, defId, shapeIn) {
    const H = HEROES[defId];
    if (kind === 'h' && H) {
      const bodyOpts = {
        minotaur: { skin: 0x9a7a5a, cloth: 0x7a4a2a, height: 1.25, weapon: 'totem', helm: false },
        paladin: { skin: 0xe0c0a0, cloth: 0xd8c070, height: 1.05, weapon: 'hammer', helm: true },
        knight: { skin: 0xe0c0a0, cloth: 0x9aa8b8, height: 1.1, weapon: 'sword', helm: true, cape: true },
        berserker: { skin: 0xd8a080, cloth: 0x8a3a22, height: 1.12, weapon: 'axe' },
        archer: { skin: 0xd8b898, cloth: 0x3f6a3a, height: 1.0, weapon: 'bow', hood: true },
        huntress: { skin: 0xc8a8c8, cloth: 0x5a4a9a, height: 1.0, weapon: 'glaive', hood: true },
        shadow: { skin: 0x9a8ab0, cloth: 0x2a2040, height: 1.05, weapon: 'dagger', hood: true, cape: true },
        pirate: { skin: 0xd8b090, cloth: 0x8a6a3a, height: 1.03, weapon: 'pistol' },
        firelord: { skin: 0xe0a080, cloth: 0xa03a1a, height: 1.05, weapon: 'staff', hood: true },
        stormlord: { skin: 0xc8d8e8, cloth: 0x2a5a8a, height: 1.05, weapon: 'staff', hood: true },
        timekeeper: { skin: 0xd0c090, cloth: 0x7a6a2a, height: 1.05, weapon: 'staff', hood: true },
        priestess: { skin: 0xc8d0e0, cloth: 0x7a9ac8, height: 1.02, weapon: 'staff', hood: true, cape: true },
      }[defId] || { skin: 0xd8b090, cloth: 0x804020, height: 1.05, weapon: 'sword' };
      return this._humanoid(bodyOpts);
    }
    const shape = shapeIn || (kind === 'b' ? BOSSES[defId]?.shape : CREEPS[defId]?.shape) || 'troll';
    const col = (kind === 'b' ? BOSSES[defId]?.color : CREEPS[defId]?.color) || '#888888';
    const color = new THREE.Color(col).getHex();
    switch (shape) {
      case 'spider': return this._spider(color, kind === 'b' ? 1.8 : 1);
      case 'crab': return this._crab(color);
      case 'golem': return this._golem(color);
      case 'wolf': return this._quadruped({ body: color, head: color, len: 1.8, height: 0.95 });
      case 'boar': return this._quadruped({ body: color, head: color, len: 1.5, height: 0.8, horns: true });
      case 'centaur': {
        const g = this._quadruped({ body: color, head: 0xc8a878, len: 1.9, height: 1.0 });
        const torso = this._humanoid({ skin: 0xc8a878, cloth: color, height: 0.8, weapon: 'axe' });
        torso.position.set(0, 0.6, 0.2);
        g.add(torso);
        g.userData.height = 3.2;
        return g;
      }
      case 'dragon': return this._quadruped({ body: color, head: color, len: 2.1, height: 1.1, wings: true, horns: true });
      case 'snake': return this._snake(color);
      case 'blood': return this._blob(color);
      case 'skeleton': {
        const g = this._humanoid({ skin: 0xd8d0b8, cloth: 0x555048, height: 1.0, weapon: 'sword' });
        return g;
      }
      case 'murloc': {
        return this._humanoid({ skin: 0x6aa890, cloth: 0x3a6a5a, height: 0.8, weapon: 'dagger' });
      }
      case 'troll': return this._humanoid({ skin: 0x5a8a5a, cloth: 0x3a4a2a, height: 1.12, weapon: 'axe' });
      case 'satyr': return this._humanoid({ skin: 0x9a4a3a, cloth: 0x4a2a1a, height: 1.05, weapon: 'axe' });
      case 'necromancer': return this._humanoid({ skin: 0xc0b0c8, cloth: 0x4a2a6a, height: 1.25, weapon: 'staff', hood: true, cape: true });
      case 'brewmaster': return this._humanoid({ skin: 0xd8b890, cloth: 0x9a7a2a, height: 1.3, weapon: 'totem' });
      case 'beastmaster': return this._humanoid({ skin: 0xc8a878, cloth: 0x6a4a2a, height: 1.3, weapon: 'axe' });
      case 'doom': return this._humanoid({ skin: 0x8a3a2a, cloth: 0x3a1a12, height: 1.45, weapon: 'sword', helm: true });
      case 'ghoul': return this._humanoid({ skin: 0xb0a890, cloth: 0x4a4438, height: 1.05, weapon: 'dagger' });
      default: return this._humanoid({ skin: 0xc0a080, cloth: color || 0x666666, height: 1.0, weapon: 'sword' });
    }
  }

  // --------------------------------------------------------------- lifecycle
  _makeUnit(rec) {
    const group = this.buildUnitModel(rec.k, rec.def, rec.shape);
    group.position.set(rec.x, 0, rec.z);
    // blob shadow
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(rec.k === 'b' ? 1.9 : rec.k === 'h' ? 1.05 : 0.85, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.position.x = 0;
    group.add(shadow);
    // team ring for heroes
    if (rec.k === 'h') {
      const ringColor = [0x4a8fe0, 0xe05a4a, 0x7ad06a, 0xd0a04a, 0xa06ad0, 0x40c0c0, 0xe080c0, 0xc8c8c8][(rec.c || 0) % 8];
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.35, 22),
        new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);
    }
    this.scene.add(group);
    return group;
  }

  setLocalHero(id) { this.localHeroId = id; }
  setFocus(id) { this.focusId = id; }

  sync(state, dt) {
    this.time += dt;
    const now = performance.now();

    // ---- units
    const seen = new Set();
    for (const u of state.units) {
      seen.add(u.i);
      let rec = this.units.get(u.i);
      if (!rec) {
        rec = {
          id: u.i, k: u.k, def: u.def, shape: u.shape, c: u.c,
          x: u.x, z: u.z, dir: u.d, tx: u.x, tz: u.z, tdir: u.d,
          hp: u.hp, mhp: u.mhp, dead: u.dead, attackAnim: 0, walkPhase: Math.random() * TAU,
          group: null, moving: false,
        };
        rec.group = this._makeUnit(rec);
        this.units.set(u.i, rec);
      }
      rec.tx = u.x; rec.tz = u.z; rec.tdir = u.d;
      rec.hp = u.hp; rec.mhp = u.mhp;
      rec.dead = !!u.dead;
      rec.moving = !!u.mv;
      rec.mp = u.mp; rec.mmp = u.mmp;
      rec.level = u.lvl;
      rec.rs = u.rs;
      rec.o = u.o;
      // local hero prediction overrides
      if (u.i === this.localHeroId && this.prediction) {
        rec.x = this.prediction.x; rec.z = this.prediction.z; rec.tx = this.prediction.x; rec.tz = this.prediction.z;
      }
    }
    for (const [id, rec] of this.units) {
      if (!seen.has(id)) {
        this.scene.remove(rec.group);
        rec.group.traverse((o) => { if (o.geometry) o.geometry.dispose?.(); });
        this.units.delete(id);
      }
    }

    // ---- interpolate + animate
    const smooth = 1 - Math.exp(-dt * 16);
    for (const rec of this.units.values()) {
      const isLocal = rec.id === this.localHeroId;
      if (!isLocal) {
        rec.x += (rec.tx - rec.x) * smooth;
        rec.z += (rec.tz - rec.z) * smooth;
      } else {
        rec.x = rec.tx; rec.z = rec.tz;
      }
      let dd = rec.tdir - rec.dir;
      while (dd > Math.PI) dd -= TAU;
      while (dd < -Math.PI) dd += TAU;
      rec.dir += dd * Math.min(1, dt * 12);
      const g = rec.group;
      g.position.x = rec.x;
      g.position.z = rec.z;
      g.rotation.y = rec.dir;
      g.visible = !(rec.dead && rec.k === 'h');
      if (rec.dead && rec.k === 'h') {
        g.rotation.z = Math.PI / 2;
        g.position.y = 0.4;
      } else {
        g.rotation.z = 0;
      }
      // walking bob
      if (rec.moving) {
        rec.walkPhase += dt * 9;
        const bob = Math.abs(Math.sin(rec.walkPhase)) * 0.12;
        g.position.y = bob;
        const legs = g.userData.legs;
        if (legs) legs.forEach((l, i) => { l.rotation.x = Math.sin(rec.walkPhase + i * Math.PI) * 0.5; });
        const arms = g.userData.arms;
        if (arms) arms.forEach((a, i) => { a.rotation.x = Math.sin(rec.walkPhase + i * Math.PI + Math.PI) * 0.35; });
      } else {
        g.position.y += (0 - g.position.y) * Math.min(1, dt * 8);
        const legs = g.userData.legs;
        if (legs) legs.forEach((l) => { l.rotation.x *= 0.85; });
        const arms = g.userData.arms;
        if (arms) arms.forEach((a) => { a.rotation.x *= 0.85; });
      }
      // attack swing
      if (rec.attackAnim > 0) {
        rec.attackAnim -= dt;
        const w = g.userData.weapon;
        if (w) w.rotation.x = -Math.sin((1 - rec.attackAnim / 0.22) * Math.PI) * 1.6;
      } else {
        const w = g.userData.weapon;
        if (w) w.rotation.x *= 0.85;
      }
      const gem = g.userData.gem;
      if (gem) gem.rotation.y += dt * 2;
      const core = g.userData.core;
      if (core) core.scale.setScalar(1 + Math.sin(this.time * 4) * 0.12);
    }

    // ---- projectiles
    const pseen = new Set();
    for (const p of state.proj) {
      pseen.add(p.i);
      let rec = this.projectiles.get(p.i);
      if (!rec) {
        const mesh = p.k === 'arrow'
          ? new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.9), new THREE.MeshBasicMaterial({ color: p.c || '#ffd080' }))
          : new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: p.c || '#ff9040' }));
        if (p.k !== 'arrow') {
          const light = new THREE.PointLight(new THREE.Color(p.c || '#ff9040').getHex(), 0.6, 7);
          mesh.add(light);
        }
        this.scene.add(mesh);
        rec = { mesh, x: p.x, z: p.z, tx: p.x, tz: p.z, k: p.k };
        this.projectiles.set(p.i, rec);
      }
      rec.tx = p.x; rec.tz = p.z;
    }
    for (const [id, rec] of this.projectiles) {
      if (!pseen.has(id)) { this.scene.remove(rec.mesh); this.projectiles.delete(id); continue; }
      rec.x += (rec.tx - rec.x) * Math.min(1, dt * 30);
      rec.z += (rec.tz - rec.z) * Math.min(1, dt * 30);
      rec.mesh.position.set(rec.x, rec.k === 'arrow' ? 1.4 : 1.2, rec.z);
      rec.mesh.lookAt(rec.tx, 1.4, rec.tz);
    }

    // ---- fx
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const f = this.fxList[i];
      f.t += dt;
      const k = f.t / f.ttl;
      if (k >= 1) {
        this.scene.remove(f.mesh);
        f.mesh.geometry?.dispose?.();
        f.mesh.material?.dispose?.();
        this.fxList.splice(i, 1);
        continue;
      }
      f.update(k, f.mesh);
    }

    // ---- camera (follow the focused hero, or a living ally while you are dead)
    const hero = this.units.get(this.focusId || this.localHeroId);
    if (hero) {
      const tgt = new THREE.Vector3(hero.x, 1, hero.z + 2.5);
      this.camTarget.lerp(tgt, Math.min(1, dt * 5));
    }
    const dist = this.camDist;
    const desired = new THREE.Vector3(
      this.camTarget.x,
      this.camTarget.y + dist * 0.82,
      this.camTarget.z + dist * 0.92,
    );
    this.camPos.lerp(desired, Math.min(1, dt * 4));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, this.camTarget.z + 1);

    // braziers flicker
    for (const b of this.braziers || []) {
      const f = 0.75 + Math.sin(this.time * 9 + b.phase) * 0.25;
      b.fire.scale.set(1, 0.85 + f * 0.3, 1);
      b.light.intensity = 1.2 + f * 0.7;
    }
    if (this.fountainOrb) {
      this.fountainOrb.position.y = 5.6 + Math.sin(this.time * 2) * 0.15;
      this.water.material.opacity = 0.8 + Math.sin(this.time * 1.6) * 0.06;
    }

    this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------------- fx
  addFx(ev) {
    const mk = (mesh, ttl, update) => {
      this.scene.add(mesh);
      this.fxList.push({ mesh, t: 0, ttl, update });
    };
    switch (ev.k) {
      case 'ring': {
        const geo = new THREE.RingGeometry(0.4, 0.62, 40);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ffa060', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ev.x, 0.12, ev.z);
        mk(m, ev.dur || 0.5, (k) => {
          const s = 0.3 + k * (ev.r || 4);
          m.scale.set(s, s, s);
          mat.opacity = 0.85 * (1 - k);
        });
        break;
      }
      case 'telegraph': {
        const geo = new THREE.RingGeometry(0.9, 1, 40);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ff6020', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ev.x, 0.1, ev.z);
        m.scale.setScalar(ev.r || 5);
        mk(m, ev.dur || 0.8, (k) => { mat.opacity = 0.25 + 0.4 * Math.abs(Math.sin(k * 14)); });
        break;
      }
      case 'line': {
        const dx = ev.x2 - ev.x, dz = ev.z2 - ev.z;
        const len = Math.hypot(dx, dz);
        const geo = new THREE.PlaneGeometry(ev.w || 3, len);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ffd080', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
        geo.rotateX(Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set((ev.x + ev.x2) / 2, 0.15, (ev.z + ev.z2) / 2);
        m.rotation.y = Math.atan2(dx, dz);
        mk(m, ev.dur || 0.4, (k) => { mat.opacity = 0.8 * (1 - k); });
        break;
      }
      case 'cone': {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.absarc(0, 0, ev.len || 10, -Math.PI / 2 - (ev.spread || 0.5), -Math.PI / 2 + (ev.spread || 0.5), false);
        shape.lineTo(0, 0);
        const geo = new THREE.ShapeGeometry(shape, 24);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#b0ffb0', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ev.x, 0.14, ev.z);
        m.rotation.y = ev.ang || 0;
        mk(m, ev.dur || 0.4, (k) => { mat.opacity = 0.5 * (1 - k); });
        break;
      }
      case 'beam': {
        const a = new THREE.Vector3(ev.x, 1.4, ev.z);
        const b = new THREE.Vector3(ev.x2, 1.4, ev.z2);
        const len = a.distanceTo(b);
        const geo = new THREE.CylinderGeometry(0.09, 0.09, len, 5);
        geo.translate(0, len / 2, 0);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#a0e0ff', transparent: true, opacity: 1 });
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(a);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        mk(m, ev.dur || 0.25, (k) => { mat.opacity = 1 - k; });
        break;
      }
      case 'dash': {
        const dx = ev.x2 - ev.x, dz = ev.z2 - ev.z;
        const len = Math.hypot(dx, dz);
        const geo = new THREE.BoxGeometry(1.2, 1.9, len);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ffffff', transparent: true, opacity: 0.5 });
        const m = new THREE.Mesh(geo, mat);
        m.position.set((ev.x + ev.x2) / 2, 1, (ev.z + ev.z2) / 2);
        m.rotation.y = Math.atan2(dx, dz);
        mk(m, ev.dur || 0.3, (k) => { mat.opacity = 0.5 * (1 - k); m.scale.y = 1 - k * 0.6; });
        break;
      }
      case 'heal':
      case 'aura': {
        const geo = new THREE.CylinderGeometry(ev.r || 2, (ev.r || 2) * 0.7, 2.2, 14, 1, true);
        geo.translate(0, 1.1, 0);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ffe070', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ev.x, 0, ev.z);
        mk(m, ev.dur || 0.7, (k) => { mat.opacity = 0.45 * (1 - k); m.scale.setScalar(1 + k * 0.3); });
        break;
      }
      case 'spawn': {
        const geo = new THREE.CylinderGeometry(ev.r || 2, (ev.r || 2) * 0.5, 4, 12, 1, true);
        geo.translate(0, 2, 0);
        const mat = new THREE.MeshBasicMaterial({ color: ev.color || '#ffe080', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ev.x, 0, ev.z);
        mk(m, ev.dur || 1, (k) => { mat.opacity = 0.5 * (1 - k); });
        break;
      }
      case 'death': {
        const n = ev.color === '#ffcc40' ? 26 : 12;
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(n * 3);
        const vel = [];
        for (let i = 0; i < n; i++) {
          pos[i * 3] = ev.x; pos[i * 3 + 1] = 1; pos[i * 3 + 2] = ev.z;
          vel.push(new THREE.Vector3((Math.random() - 0.5) * 7, Math.random() * 6 + 2, (Math.random() - 0.5) * 7));
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: new THREE.Color(ev.color || '#c0c0c0'), size: 0.35, transparent: true, opacity: 1 });
        const m = new THREE.Points(geo, mat);
        let last = 0;
        mk(m, ev.dur || 1, (k) => {
          const dt = 0.016;
          const arr = geo.attributes.position.array;
          for (let i = 0; i < n; i++) {
            vel[i].y -= 18 * dt;
            arr[i * 3] += vel[i].x * dt;
            arr[i * 3 + 1] = Math.max(0.05, arr[i * 3 + 1] + vel[i].y * dt);
            arr[i * 3 + 2] += vel[i].z * dt;
          }
          geo.attributes.position.needsUpdate = true;
          mat.opacity = 1 - k;
        });
        break;
      }
      case 'levelup': {
        for (let i = 0; i < 3; i++) {
          const geo = new THREE.RingGeometry(0.5, 0.75, 28);
          const mat = new THREE.MeshBasicMaterial({ color: 0xffd050, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
          const m = new THREE.Mesh(geo, mat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(ev.x, 0.2 + i * 0.6, ev.z);
          const delay = i * 0.12;
          mk(m, (ev.dur || 1.2) + delay, (k) => {
            const kk = Math.max(0, (k * (1.2 + delay) - delay) / 1.2);
            const s = 1 + kk * 5;
            m.scale.set(s, s, s);
            mat.opacity = 0.8 * (1 - kk);
          });
        }
        break;
      }
      default: break;
    }
  }

  triggerAttack(unitId) {
    const rec = this.units.get(unitId);
    if (rec) rec.attackAnim = 0.22;
  }

  // ----------------------------------------------------------------- aim
  screenToGround(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const out = new THREE.Vector3();
    ray.ray.intersectPlane(plane, out);
    return out || new THREE.Vector3(0, 0, 0);
  }

  projectToScreen(x, z, y = 2.6) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const px = (v.x * 0.5 + 0.5) * rect.width;
    const py = (-v.y * 0.5 + 0.5) * rect.height;
    const onScreen = v.z < 1 && px > -40 && px < rect.width + 40 && py > -40 && py < rect.height + 40;
    return { x: px, y: py, visible: onScreen };
  }

  zoom(delta) {
    this.camDist = Math.min(52, Math.max(16, this.camDist + delta));
  }
}

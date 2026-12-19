// Offline preview renderer.
//
// There is no browser (and no GPU) in this environment, so this tool rasterises
// the real three.js scene in software and writes a PNG. It is how the art gets
// reviewed: geometry, materials, lighting and camera framing exactly as the
// client builds them, minus shaders.
//
//   node tools/render-preview.mjs [outDir]
//
// Writes overview.png (arena), heroes.png (tavern lineup) and creeps.png.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = process.argv[2] || path.join(os.tmpdir(), 'lia-preview');
fs.mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------- browser stubs
const ctx2d = {
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {}, beginPath() {}, arc() {}, ellipse() {}, fill() {}, moveTo() {}, lineTo() {}, stroke() {},
  closePath() {}, quadraticCurveTo() {}, bezierCurveTo() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
  drawImage() {}, createPattern: () => null, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  putImageData() {}, setTransform() {}, clearRect() {},
  set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
  set shadowBlur(v) {}, set shadowColor(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {},
};
const fakeCanvas = () => ({ width: 64, height: 64, style: {}, getContext: () => ctx2d, toDataURL: () => 'data:,' });
global.document = { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720 };
global.performance = globalThis.performance || { now: () => Date.now() };

// three without a WebGL renderer
const threePath = path.join(root, 'node_modules/three/build/three.module.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-prev-'));
fs.writeFileSync(path.join(tmp, 'three-shim.js'), `
export * from ${JSON.stringify(threePath)};
export class WebGLRenderer {
  constructor() {
    const el = globalThis.document.createElement('canvas');
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720 });
    if (!el.addEventListener) el.addEventListener = () => {};
    this.domElement = el; this.shadowMap = { enabled: false };
  }
  setPixelRatio() {} setSize() {} render() {} dispose() {}
}
`);
let scene = fs.readFileSync(path.join(root, 'public/js/scene.js'), 'utf8')
  .replace("from 'three'", "from './three-shim.js'")
  .replace("from '/shared/config.js'", `from ${JSON.stringify(path.join(root, 'shared/config.js'))}`)
  .replace("from './i18n.js'", `from ${JSON.stringify(path.join(root, 'public/js/i18n.js'))}`);
fs.writeFileSync(path.join(tmp, 'scene.js'), scene);
const THREE = await import(threePath);
const { World } = await import(path.join(tmp, 'scene.js'));
const cfg = await import(path.join(root, 'shared/config.js'));

// ------------------------------------------------------------------ rasteriser
const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return (buf) => { let c = -1; for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
})();

function png(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const LIGHT = new THREE.Vector3(0.45, 0.82, 0.36).normalize();
const FOG = new THREE.Color(0x1b1a24);

export function render(world, camera, { width = 900, height = 520, bg = 0x0d0b10, pick = false, samples = 1 } = {}) {
  const img = Buffer.alloc(width * height * 3);
  const bgc = new THREE.Color(bg);
  for (let i = 0; i < width * height; i++) {
    img[i * 3] = bgc.r * 255; img[i * 3 + 1] = bgc.g * 255; img[i * 3 + 2] = bgc.b * 255;
  }
  const zbuf = new Float32Array(width * height).fill(Infinity);
  const view = camera.matrixWorldInverse;
  const projM = camera.projectionMatrix;
  const near = camera.near;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const col = new THREE.Color();
  const camPos = camera.position;
  let tris = 0;

  world.scene.updateMatrixWorld(true);

  // clip a view-space polygon against the near plane (z = -near)
  const clipNear = (poly) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i], nxt = poly[(i + 1) % poly.length];
      const curIn = cur.z <= -near, nxtIn = nxt.z <= -near;
      if (curIn) out.push(cur);
      if (curIn !== nxtIn) {
        const t = (-near - cur.z) / (nxt.z - cur.z);
        out.push(new THREE.Vector3().lerpVectors(cur, nxt, t));
      }
    }
    return out;
  };

  const project = (v) => {
    const w = projM.elements[3] * v.x + projM.elements[7] * v.y + projM.elements[11] * v.z + projM.elements[15];
    const x = projM.elements[0] * v.x + projM.elements[4] * v.y + projM.elements[8] * v.z + projM.elements[12];
    const y = projM.elements[1] * v.x + projM.elements[5] * v.y + projM.elements[9] * v.z + projM.elements[13];
    const z = projM.elements[2] * v.x + projM.elements[6] * v.y + projM.elements[10] * v.z + projM.elements[14];
    const iw = w !== 0 ? 1 / w : 0;
    return { x: x * iw, y: y * iw, z: z * iw };
  };

  const rasterTri = (p0, p1, p2) => {
    const sx0 = (p0.x * 0.5 + 0.5) * width, sy0 = (-p0.y * 0.5 + 0.5) * height;
    const sx1 = (p1.x * 0.5 + 0.5) * width, sy1 = (-p1.y * 0.5 + 0.5) * height;
    const sx2 = (p2.x * 0.5 + 0.5) * width, sy2 = (-p2.y * 0.5 + 0.5) * height;
    const minX = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(sx0, sx1, sx2)));
    const minY = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(sy0, sy1, sy2)));
    if (minX > maxX || minY > maxY) return;
    const area = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
    if (Math.abs(area) < 1e-7) return;
    const inv = 1 / area;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((sx1 - px) * (sy2 - py) - (sx2 - px) * (sy1 - py)) * inv;
        const w1 = ((sx2 - px) * (sy0 - py) - (sx0 - px) * (sy2 - py)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = p0.z * w0 + p1.z * w1 + p2.z * w2;
        const idx = y * width + x;
        if (z >= zbuf[idx]) continue;
        zbuf[idx] = z;
        img[idx * 3] = Math.min(255, col.r * 255);
        img[idx * 3 + 1] = Math.min(255, col.g * 255);
        img[idx * 3 + 2] = Math.min(255, col.b * 255);
      }
    }
  };

  const drawMesh = (obj, xform) => {
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || (mat.transparent && mat.opacity < 0.45)) return;
    const geo = obj.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const vcol = geo.attributes.color;
    const icol = obj.instanceColor;
    const index = geo.index;
    const count = index ? index.count : pos.count;
    const emissive = mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.1
      ? mat.emissive.clone().multiplyScalar(0.9) : null;
    const base = mat.color ? mat.color.clone() : new THREE.Color(0xffffff);
    const sideMode = mat.side;

    for (let i = 0; i < count; i += 3) {
      const i0 = index ? index.getX(i) : i, i1 = index ? index.getX(i + 1) : i + 1, i2 = index ? index.getX(i + 2) : i + 2;
      if (icol && instColor) base.copy(instColor);
      a.fromBufferAttribute(pos, i0).applyMatrix4(xform);
      b.fromBufferAttribute(pos, i1).applyMatrix4(xform);
      c.fromBufferAttribute(pos, i2).applyMatrix4(xform);
      e1.subVectors(b, a); e2.subVectors(c, a);
      nrm.crossVectors(e1, e2);
      if (nrm.lengthSq() < 1e-12) continue;
      nrm.normalize();
      const facing = nrm.x * (camPos.x - a.x) + nrm.y * (camPos.y - a.y) + nrm.z * (camPos.z - a.z);
      if (sideMode === THREE.FrontSide && facing <= 0) continue;
      if (sideMode === THREE.BackSide && facing >= 0) continue;

      // to view space, clip, project
      const va = a.clone().applyMatrix4(view);
      const vb = b.clone().applyMatrix4(view);
      const vc = c.clone().applyMatrix4(view);
      if (va.z > -near && vb.z > -near && vc.z > -near) continue;
      let poly = [va, vb, vc];
      if (va.z > -near || vb.z > -near || vc.z > -near) poly = clipNear(poly);
      if (poly.length < 3) continue;

      // colour
      if (pick) {
        const idx = obj.__pickIdx ?? 0;
        col.setHSL((idx * 0.113) % 1, 0.85, 0.5);
      } else {
        if (vcol) {
          base.setRGB(
            (vcol.getX(i0) + vcol.getX(i1) + vcol.getX(i2)) / 3,
            (vcol.getY(i0) + vcol.getY(i1) + vcol.getY(i2)) / 3,
            (vcol.getZ(i0) + vcol.getZ(i1) + vcol.getZ(i2)) / 3,
          );
        }
        // approximates the browser's hemisphere + sun + ACES curve
        const lam = Math.max(0, nrm.dot(LIGHT));
        const fill = Math.max(0, -nrm.z) * 0.16;
        const amb = 0.56 + 0.16 * (nrm.y * 0.5 + 0.5);
        col.copy(base).multiplyScalar(amb + lam * 0.66 + fill);
        if (emissive) col.add(emissive);
      }

      const pts = poly.map(project);
      for (let k = 1; k < pts.length - 1; k++) rasterTri(pts[0], pts[k], pts[k + 1]);
      tris++;
    }
  };

  const instMat = new THREE.Matrix4();
  let instColor = null;
  world.scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj.isInstancedMesh) {
      const m = new THREE.Matrix4();
      const tmpC = new THREE.Color();
      for (let n = 0; n < obj.count; n++) {
        obj.getMatrixAt(n, instMat);
        m.multiplyMatrices(obj.matrixWorld, instMat);
        if (obj.instanceColor) {
          instColor = tmpC.setRGB(obj.instanceColor.getX(n), obj.instanceColor.getY(n), obj.instanceColor.getZ(n));
        }
        drawMesh(obj, m);
      }
      instColor = null;
      return;
    }
    if (!obj.isMesh) return;
    drawMesh(obj, obj.matrixWorld);
  });
  return { png: png(width, height, img), tris };
}

// ------------------------------------------------------------------- scenarios
const container = { clientWidth: 1280, clientHeight: 720, appendChild() {} };
const world = new World(container);

function makeState(units) {
  return { time: 1, phase: 'wave', round: 1, left: units.length, units, proj: [] };
}

const shot = (name, camPos, target, opts = {}) => {
  if (opts.pre) opts.pre();
  const camera = new THREE.PerspectiveCamera(opts.fov || 42, (opts.width || 900) / (opts.height || 520), 0.1, 4000);
  camera.position.set(camPos[0], camPos[1], camPos[2]);
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  world.camera = camera;
  const { png: buf, tris } = render(world, camera, opts);
  fs.writeFileSync(path.join(outDir, name + '.png'), buf);
  console.log(`${name}.png — ${tris} triangles`);
};

// 1. arena overview (same framing the game camera uses, pulled back a little)
shot('overview', [0, 46, 92], [0, 2, 6], { width: 1000, height: 560 });

// 2. hero lineup close-up, all twelve
shot('heroes', [0, 9.5, 26], [0, 1.6, 0], {
  width: 1100, height: 460, fov: 34,
  pre() {
    const ids = Object.keys(cfg.HEROES);
    const units = ids.map((id, i) => ({
      i: 100 + i, k: 'h', def: id, c: i % 8, o: 'p' + i, lvl: 5,
      x: (i - (ids.length - 1) / 2) * 4.4, z: 0, d: 0, hp: 400, mhp: 400, mp: 100, mmp: 100, dead: 0,
    }));
    world.units.forEach((r) => world.scene.remove(r.group));
    world.units.clear();
    world.sync(makeState(units), 0.016);
    world.units.forEach((r) => { r.x = r.tx; r.z = r.tz; r.group.position.set(r.tx, 0, r.tz); r.group.rotation.y = 0; });
  },
});

// 3. creep roster
shot('creeps', [0, 10, 30], [0, 1.4, 0], {
  width: 1100, height: 460, fov: 36,
  pre() {
    const ids = Object.keys(cfg.CREEPS);
    const units = ids.map((id, i) => ({
      i: 200 + i, k: 'c', def: id, shape: cfg.CREEPS[id].shape, c: 0,
      x: (i - (ids.length - 1) / 2) * 4.0, z: 0, d: 0, hp: 400, mhp: 400,
    }));
    units.push({ i: 400, k: 'b', def: 'doomGuard', shape: cfg.BOSSES.doomGuard.shape, x: 0, z: -9, d: 0, hp: 1, mhp: 1 });
    world.units.forEach((r) => world.scene.remove(r.group));
    world.units.clear();
    world.sync(makeState(units), 0.016);
    world.units.forEach((r) => { r.x = r.tx; r.z = r.tz; r.group.position.set(r.tx, 0, r.tz); r.group.rotation.y = 0; });
  },
});

// 4. in-game camera, hero centred, a few creeps around
shot('ingame', [0, 14.5, 27], [0, 1.4, 8], {
  width: 1000, height: 560, fov: 46,
  pre() {
    const units = [
      { i: 1, k: 'h', def: 'minotaur', c: 0, o: 'p1', lvl: 6, x: 0, z: 8, d: 0.4, hp: 700, mhp: 900 },
      { i: 2, k: 'c', def: 'spider', shape: 'spider', x: -7, z: 2, d: 1 }, { i: 3, k: 'c', def: 'spider', shape: 'spider', x: -9, z: 5, d: 1 },
      { i: 4, k: 'c', def: 'troll', shape: 'troll', x: 8, z: 1, d: 2 }, { i: 5, k: 'c', def: 'archer', shape: 'skeleton', x: 10, z: 6, d: 2 },
      { i: 6, k: 'h', def: 'archer', c: 1, o: 'p2', lvl: 5, x: 6, z: 13, d: 0.2, hp: 500, mhp: 600 },
    ].map((u) => ({ d: 0, hp: 300, mhp: 300, mp: 50, mmp: 100, dead: 0, ...u }));
    world.units.forEach((r) => world.scene.remove(r.group));
    world.units.clear();
    world.sync(makeState(units), 0.016);
    world.units.forEach((r) => { r.x = r.tx; r.z = r.tz; r.group.position.set(r.tx, 0, r.tz); r.group.rotation.y = r.tdir || 0; });
  },
});

// 5. fountain close-up
shot('fountain', [16, 9, 60], [0, 3, 42], { width: 760, height: 520, fov: 42 });

// 6. market stall + gate
shot('stall', [20, 6, 46], [14, 2.2, 36], { width: 660, height: 460, fov: 40 });
shot('gate', [30, 6, -22], [40, 4, 0], { width: 660, height: 460, fov: 40 });

// 7. boss close-up
shot('boss', [0, 7, 20], [0, 2.4, 8], {
  width: 760, height: 520, fov: 38,
  pre() {
    world.units.forEach((r) => world.scene.remove(r.group));
    world.units.clear();
    world.sync(makeState([
      { i: 500, k: 'b', def: 'doomGuard', shape: 'doom', x: 0, z: 8, d: Math.PI, hp: 1, mhp: 1 },
      { i: 501, k: 'c', def: 'spider', shape: 'spider', x: -5, z: 6, d: 0, hp: 1, mhp: 1 },
      { i: 502, k: 'c', def: 'golem', shape: 'golem', x: 6, z: 4, d: 0, hp: 1, mhp: 1 },
    ]), 0.016);
    world.units.forEach((r) => { r.group.position.set(r.tx, 0, r.tz); r.group.rotation.y = r.tdir || 0; });
  },
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log('written to ' + outDir);

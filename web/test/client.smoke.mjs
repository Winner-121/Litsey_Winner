// Headless client smoke test.
//
// Boots the real client (index.html + main/ui/scene/i18n) inside jsdom with a
// stubbed WebGL renderer, then drives it with synthetic server messages:
// lobby → hero select → prep/wave, shop, scoreboard, chat, ability casts,
// death banner, defeat screen and a language switch.
//
//   node test/client.smoke.mjs
//
// It exists because this project has no browser in CI: it catches the usual
// breakage (missing DOM ids, wrong message fields, renderer API misuse, thrown
// exceptions in the frame loop) without a GPU.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(path.join(root, 'package.json'));
const { JSDOM } = require('jsdom');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-client-'));
const fail = (msg) => { console.error('FAIL ' + msg); process.exitCode = 1; };
let checks = 0;
const check = (name, cond, extra = '') => {
  checks++;
  if (!cond) fail(`${name}${extra ? ' — ' + extra : ''}`); else console.log('ok   ' + name + (extra ? ' — ' + extra : ''));
};
const rewrite = (src, dst, map) => {
  let s = fs.readFileSync(path.join(root, src), 'utf8');
  for (const [a, b] of map) s = s.split(a).join(b);
  fs.writeFileSync(path.join(tmp, dst), s);
};

// three.js stand-in: real canvas element (so appendChild works) but no GL
fs.writeFileSync(path.join(tmp, 'three-shim.js'), `
export * from ${JSON.stringify(path.join(root, 'node_modules/three/build/three.module.js'))};
export class WebGLRenderer {
  constructor() {
    let el = null;
    try { el = globalThis.document.createElement('canvas'); } catch { el = null; }
    if (!el || typeof el !== 'object') el = {};
    el.style = el.style || {};
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 });
    try { el.clientWidth = 1280; el.clientHeight = 720; } catch {}
    if (!el.addEventListener) el.addEventListener = () => {};
    this.domElement = el;
    this.shadowMap = { enabled: false };
  }
  setPixelRatio() {} setSize() {} render() { this.rendered = (this.rendered || 0) + 1; }
  dispose() {}
}
`);

const cfg = JSON.stringify(path.join(root, 'shared/config.js'));
rewrite('public/js/i18n.js', 'i18n.js', []);
rewrite('public/js/scene.js', 'scene.js', [["from 'three'", "from './three-shim.js'"], ["from '/shared/config.js'", `from ${cfg}`]]);
rewrite('public/js/ui.js', 'ui.js', [["from '/shared/config.js'", `from ${cfg}`], ["from './i18n.js'", "from './i18n.js'"]]);
rewrite('public/js/main.js', 'main.js', [
  ["from '/shared/config.js'", `from ${cfg}`],
  ["from './scene.js'", "from './scene.js'"],
  ["const world = new World($('scene'));", "const world = new World($('scene'));\nglobalThis.__world = world;"],
]);

const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost:8080/', runScripts: 'outside-only' });
const { window } = dom;

for (const k of ['window', 'document', 'location', 'history', 'KeyboardEvent', 'MouseEvent', 'Event', 'HTMLElement', 'Node']) {
  try { global[k] = window[k]; } catch { /* getter-only in Node 22 */ }
}
global.sessionStorage = window.sessionStorage;
global.localStorage = window.localStorage;
const frames = [];
global.requestAnimationFrame = (cb) => frames.push(cb);
global.cancelAnimationFrame = () => {};
window.requestAnimationFrame = global.requestAnimationFrame;
window.devicePixelRatio = 1;
const ctx2d = {
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect() {}, beginPath() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, stroke() {},
  set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {},
};
window.HTMLCanvasElement.prototype.getContext = function () { return ctx2d; };
window.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';

const sent = [];
class FakeWS {
  constructor(url) { this.url = url; this.readyState = 1; this._h = {}; FakeWS.last = this; setTimeout(() => this._emit('open', {}), 0); }
  addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }
  removeEventListener(t, fn) { this._h[t] = (this._h[t] || []).filter((f) => f !== fn); }
  _emit(t, ev) { for (const fn of this._h[t] || []) fn(ev); const cb = this['on' + t]; if (cb) cb(ev); }
  send(d) { sent.push(JSON.parse(d)); }
  close() { this.readyState = 3; this._emit('close', {}); }
}
window.WebSocket = FakeWS;
global.WebSocket = FakeWS;

const errors = [];
process.on('unhandledRejection', (e) => errors.push('rejection: ' + (e && e.message ? e.message : e)));
window.addEventListener('error', (e) => errors.push('window: ' + e.message));

await import(path.join(tmp, 'main.js'));
const $ = (id) => window.document.getElementById(id);
const tick = (n = 1) => { for (let i = 0; i < n; i++) { const cbs = frames.splice(0); for (const cb of cbs) cb(performance.now() + i * 16.7); } };
const recv = (obj) => FakeWS.last._emit('message', { data: JSON.stringify(obj) });
const key = (type, code, k) => window.dispatchEvent(new window.KeyboardEvent(type, { code, key: k }));
tick(3);

// ---------------------------------------------------------------- lobby → game
$('name-input').value = 'Tester';
$('btn-practice').click();
await new Promise((r) => setTimeout(r, 30));
const qs = sent[0];
check('practice button starts a game', qs && qs.t === 'quickstart', JSON.stringify(qs));

const ME = 'p1', BOT = 'p2';
recv({ t: 'joined', id: ME, code: 'AAAA', token: 'tok', hostId: ME, settings: { difficulty: 'normal' } });
recv({
  t: 'room', code: 'AAAA', hostId: ME, phase: 'select',
  players: [{ id: ME, name: 'Tester' }, { id: BOT, name: 'Bot 1', bot: true }],
  settings: { difficulty: 'normal' },
});
tick(2);
check('select overlay shown', !$('ov-select').classList.contains('hidden'));
const cards = $('taverns').querySelectorAll('.hero-card');
check('taverns render 12 heroes', cards.length === 12, cards.length + ' cards');
check('host can start before picks', $('btn-start2').disabled === false, $('btn-start2').textContent);
cards[0].click();
tick(1);
check('card click sends pick', sent.some((m) => m.t === 'pick'), JSON.stringify(sent.filter((m) => m.t === 'pick').pop()));
$('btn-start2').click();
check('start button sends start', sent.some((m) => m.t === 'start'));

// ------------------------------------------------------------------ live state
const unit = (i, k, def, x, z, extra = {}) => ({ i, k, def, x, z, d: 0, hp: 500, mhp: 500, mp: 50, mmp: 100, dead: 0, ...extra });
const you = {
  heroId: 'archer', gold: 320, lumber: 4, level: 2, xp: 40, xpNext: 120, skillPoints: 1,
  abilityLevels: [1, 0, 0], items: [null, { id: 'claws', charges: 1 }, null, null, null, null], stats: { dmg: 24, armor: 3.2, str: 18, agi: 23, int: 15 },
  cds: [0, 0, 0], kills: 3, deaths: 0, dmgDone: 640, dead: false, respawnIn: 0,
  hero: { hp: 480, maxHp: 520, mp: 70, maxMp: 100, speed: 12 },
};
const state = {
  t: 'state', time: 3, phase: 'prep', phaseEnd: 20, round: 1, waves: 0, left: 0,
  units: [
    unit(1, 'h', 'archer', 0, 40, { o: ME, lvl: 2 }),
    unit(2, 'h', 'knight', 4, 38, { o: BOT, lvl: 2, dead: 0 }),
    unit(3, 'c', 'spider', 10, 10, { hp: 40, mhp: 70 }),
  ],
  proj: [{ i: 5, x: 1, z: 1, c: '#ffd080', k: 'arrow' }],
  you, score: [
    { id: ME, name: 'Tester', heroId: 'archer', k: 3, d: 0, dmg: 640, lvl: 2 },
    { id: BOT, name: 'Bot 1', heroId: 'knight', k: 1, d: 0, dmg: 210, lvl: 2 },
  ],
  events: [], fx: [], isHost: true, code: 'AAAA', settings: { difficulty: 'normal' },
};
recv(state);
tick(4);
check('HUD visible in wave prep', !$('hud').classList.contains('hidden'));
check('round number', $('round-num').textContent === '1');
check('gold from state', $('gold').textContent === '320');
check('hero panel name', $('hero-name').textContent.length > 0, $('hero-name').textContent);
check('floating labels for units', $('labels').children.length >= 2, $('labels').children.length + ' labels');
check('world has meshes', globalThis.__world.units.size === 3, globalThis.__world.units.size + ' meshes');

key('keydown', 'KeyB', 'b');
tick(2);
check('B opens the shop', !$('ov-shop').classList.contains('hidden'));
const shopCards = $('shop-grid').children.length;
check('shop renders items', shopCards > 0, shopCards + ' items');
const buyable = [...$('shop-grid').children].filter((c) => !c.classList.contains('cant'));
buyable[0].click();
tick(1);
check('clicking an item card sends buy', sent.some((m) => m.t === 'buy'), JSON.stringify(sent.filter((m) => m.t === 'buy').pop()));
const locked = [...$('shop-grid').children].filter((c) => c.classList.contains('cant'));
if (locked.length) {
  locked[0].click();
  tick(1);
  check('unaffordable card explains why', $('toast').classList.contains('hidden') === false && $('toast').textContent.length > 0, $('toast').textContent);
check('shop status shows gold/lumber/slots', /320/.test($('shop-status').textContent) && /Slots/.test($('shop-status').textContent), $('shop-status').textContent);
}
key('keydown', 'Escape', 'Escape');
tick(2);

key('keydown', 'KeyQ', 'q');
key('keyup', 'KeyQ', 'q');
tick(2);
check('Q sends a cast', sent.some((m) => m.t === 'cast'), JSON.stringify(sent.filter((m) => m.t === 'cast').pop()));
globalThis.__world.renderer.domElement.dispatchEvent(new window.MouseEvent('mousedown', { button: 0, clientX: 640, clientY: 400, bubbles: true }));
window.dispatchEvent(new window.MouseEvent('mousemove', { clientX: 700, clientY: 420, bubbles: true }));
tick(30);
window.dispatchEvent(new window.MouseEvent('mouseup', { button: 0, bubbles: true }));
check('hold-LMB sends movement', sent.some((m) => m.t === 'input'));

key('keydown', 'Tab', 'Tab');
tick(2);
check('Tab opens the scoreboard', !$('ov-score').classList.contains('hidden'));
check('scoreboard rows', $('score-body').children.length >= 2, $('score-body').children.length + ' rows');
key('keyup', 'Tab', 'Tab');
tick(1);
check('scoreboard closes on keyup', $('ov-score').classList.contains('hidden'));

key('keydown', 'Enter', 'Enter');
recv({ t: 'chat', who: 'Bot 1', text: 'gl hf' });
tick(2);
check('chat message shown', /gl hf/.test($('chat-log').textContent));
key('keydown', 'Escape', 'Escape');
tick(1);

// ------------------------------------------------------------- death / respawn
recv({ ...state, you: { ...you, dead: true, respawnIn: 6 } });
tick(2);
check('respawn banner shown', !$('dead-banner').classList.contains('hidden'), $('dead-banner').textContent.trim());
recv({ ...state, you: { ...you, dead: false } });
tick(2);
check('respawn banner hidden', $('dead-banner').classList.contains('hidden'));

// ---------------------------------------------------------------- wave + end
recv({
  ...state, phase: 'wave', round: 3, left: 6,
  units: [...state.units, unit(4, 'b', 'necromancer', 20, 20, { shape: 'necromancer', hp: 4200, mhp: 6800, o: null })],
  events: [{ e: 'waveStart', args: { round: 3, count: 6 } }, { e: 'levelUp', args: { name: 'Tester', level: 3 } }],
  fx: [{ k: 'ring', x: 0, z: 0, r: 6, color: '#ffa060', dur: 0.5 }, { k: 'hit', x: 1, z: 1, amount: 33, crit: true }],
});
tick(10);
check('boss model spawned', globalThis.__world.units.size === 4, globalThis.__world.units.size + ' meshes');
recv({ ...state, phase: 'defeat', left: 0 });
tick(3);
check('defeat screen', !$('ov-end').classList.contains('hidden') && $('end-title').textContent.length > 0, $('end-title').textContent);
$('btn-restart').click();
check('restart sends restart', sent.some((m) => m.t === 'restart'));

// ------------------------------------------------------------------- language
const before = $('phase-name').textContent;
$('btn-lang').click();
tick(2);
check('language toggle changes text', $('phase-name').textContent !== before, before + ' -> ' + $('phase-name').textContent);

tick(300);
check('frame loop runs clean', (globalThis.__world.renderer.rendered || 0) >= 300 && errors.length === 0, errors.join(' | ').slice(0, 400));

console.log(`\n${checks} checks${process.exitCode ? ' — FAILURES ABOVE' : ', all passed'}`);
fs.rmSync(tmp, { recursive: true, force: true });

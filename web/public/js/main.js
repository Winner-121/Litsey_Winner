// Client bootstrap: networking, input, prediction, render loop.
import { HEROES, ARENA, MAX_ABILITY_LEVEL } from '/shared/config.js';
import { World } from './scene.js';
import { UI } from './ui.js';
import { t, L, setLang, getLang, toggleLang, applyStaticText } from './i18n.js';
import { escapeHtml } from './ui.js';

const $ = (id) => document.getElementById(id);

const S = {
  ws: null,
  id: null,
  token: null,
  code: null,
  room: null,
  state: null,
  you: null,
  isHost: false,
  phase: null,
  aim: { x: 0, z: 40 },
  keys: new Set(),
  lastInputAt: 0,
  lastServerPos: { x: 1e9, z: 1e9 },
  pred: { x: 0, z: 0 },
  hasPred: false,
  lastFrame: performance.now(),
  joinedOnce: false,
  deadSince: 0,
  chatOpen: false,
  reconnectTries: 0,
  lastYouAt: 0,
  mouseDown: false,
};

const world = new World($('scene'));
const ui = new UI();
ui.world = world;

// ------------------------------------------------------------------ helpers
function toast(msg) { ui.toast(msg); }
function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}`;
}

function saveIdentity() {
  try {
    localStorage.setItem('lia_token', S.token || '');
    localStorage.setItem('lia_name', $('name-input').value || '');
  } catch { /* ignore */ }
}

// ------------------------------------------------------------------- socket
function connect() {
  if (S.ws && S.ws.readyState === 1) return Promise.resolve(S.ws);
  if (S.ws && S.ws.readyState === 0) {
    return new Promise((res) => { S.ws.addEventListener('open', () => res(S.ws), { once: true }); });
  }
  const ws = new WebSocket(wsUrl());
  S.ws = ws;
  const opened = new Promise((res) => { ws.addEventListener('open', () => res(ws), { once: true }); });
  ws.onopen = () => {
    S.reconnectTries = 0;
    if (!S.joinedOnce) return;
    // try to resume an interrupted session
    if (S.code && S.id) ws.send(JSON.stringify({ t: 'rejoin', code: S.code, playerId: S.id, token: S.token }));
  };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    handleMessage(m);
  };
  ws.onclose = () => {
    if (S.joinedOnce && S.reconnectTries < 6) {
      S.reconnectTries++;
      setTimeout(connect, 800 * S.reconnectTries);
      if (S.reconnectTries === 2) toast('Соединение потеряно, переподключаемся…');
    }
  };
  ws.onerror = () => { /* handled by onclose */ };
  return opened;
}

function saveSession() {
  try {
    sessionStorage.setItem('lia_session', JSON.stringify({ code: S.code, id: S.id, token: S.token }));
  } catch { /* ignore */ }
}

function send(obj) {
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(obj));
}

function handleMessage(m) {
  switch (m.t) {
    case 'joined':
      S.code = m.code;
      S.id = m.id;
      S.joinedOnce = true;
      S.isHost = m.hostId === m.id;
      S.settings = m.settings;
      saveIdentity();
      saveSession();
      history.replaceState(null, '', `?room=${m.code}`);
      break;
    case 'room':
      S.room = { ...m, youId: S.id };
      S.isHost = m.hostId === S.id;
      if (m.phase === 'lobby') {
        ui.setHudVisible(false);
        ui.showOverlay('ov-lobby');
        ui.renderLobby(S.room);
      } else if (m.phase === 'select') {
        ui.setHudVisible(false);
        ui.showOverlay('ov-select');
        ui.renderHeroSelect(S.room);
      }
      break;
    case 'state':
      onState(m);
      break;
    case 'error': {
      const map = {
        noRoom: t('noRoom'), full: t('full'), rejoinFailed: t('rejoinFailed'),
        buy_gold: t('errGold'), buy_lumber: t('errLumber'), buy_full: t('errFull'),
        buy_dead: t('errDead'), buy_far: t('errFar'), buy_noItem: t('errNoItem'),
        buy_phase: t('errPhase'), sell_empty: t('errNoItem'), sell_dead: t('errDead'), sell_fail: t('errNoItem'),
        cast_mana: t('noMana'), cast_cooldown: t('onCooldown'), cast_locked: t('abilityLocked'),
        cast_dead: t('errDead'), use_fail: t('errNoItem'),
      };
      toast(map[m.reason] || m.reason);
      if (m.reason === 'noRoom' || m.reason === 'rejoinFailed') {
        ui.showOverlay('ov-menu');
        S.joinedOnce = false;
      }
      break;
    }
    case 'chat':
      ui.addChat(m.who, m.text);
      break;
    default: break;
  }
}

// ------------------------------------------------------------------- state
function onState(s) {
  S.state = s;
  S.you = s.you;
  S.isHost = s.isHost;
  S.code = s.code;
  S.settings = s.settings;
  S.lastYouAt = performance.now();
  if (s.you && s.you.heroId) {
    const own = s.units.find((u) => u.k === 'h' && u.o === S.id);
    world.setLocalHero(own ? own.i : null);
    let focus = own;
    if (own && own.dead) {
      // spectate a living ally while waiting for respawn
      focus = s.units.find((u) => u.k === 'h' && !u.dead) || own;
    }
    world.setFocus(focus ? focus.i : null);
  }

  if (s.phase !== S.phase) {
    onPhaseChange(s.phase, s);
    S.phase = s.phase;
  }
  if (s.phase === 'select') {
    ui.renderHeroSelect({ ...S.room, players: s.score, youId: S.id });
  }
  if (s.phase === 'prep' || s.phase === 'wave') {
    ui.setHudVisible(true);
    // close the lobby/selection screens once the fight starts, but never the
    // shop or the scoreboard the player may have open
    for (const id of ['ov-lobby', 'ov-select', 'ov-menu']) $(id).classList.add('hidden');
    ui.updateHud(s, s.you);
  }
  // play fx
  for (const f of s.fx || []) {
    if (f.k === 'hit') {
      ui.damageNumber(world, f.x, f.z, f.amount, f.crit ? 'crit' : f.magic ? 'magic' : '');
    } else {
      world.addFx(f);
    }
  }
  for (const e of s.events || []) handleEvent(e, s);
  if (!$('ov-score').classList.contains('hidden')) ui.renderScore(s, S.id);
}

function findOwnUnitId(s) {
  const u = s.units.find((x) => x.k === 'h' && x.o === S.id);
  return u ? u.i : null;
}

function onPhaseChange(phase, s) {
  if (phase === 'select') {
    ui.setHudVisible(false);
    ui.showOverlay('ov-select');
    ui.renderHeroSelect({ ...S.room, players: s.score, youId: S.id });
  } else if (phase === 'lobby') {
    ui.setHudVisible(false);
    ui.showOverlay('ov-lobby');
  } else if (phase === 'prep' || phase === 'wave') {
    ui.setHudVisible(true);
    ui.hideOverlays();
    S.hasPred = false;
    setTimeout(() => $('hint').style.opacity = '0', 12000);
  } else if (phase === 'victory' || phase === 'defeat') {
    ui.renderEnd(phase === 'victory', s, S.id);
  }
}

function handleEvent(e, s) {
  switch (e.e) {
    case 'msg': {
      const a = e.args || {};
      if (a.hero) a.hero = L(a.hero);
      if (a.item) a.item = L(a.item);
      if (a.ability) a.ability = L(a.ability);
      if (a.name && a.name.ru) a.name = L(a.name);
      if (a.note && a.note.ru) a.note = L(a.note);
      for (const k of Object.keys(a)) if (typeof a[k] === 'string') a[k] = escapeHtml(a[k]);
      const key = e.key;
      let cls = '';
      if (['bossSpawn', 'finalBoss'].includes(key)) cls = 'boss';
      if (['victory', 'waveCleared', 'levelUp'].includes(key)) cls = 'good';
      if (['defeat', 'heroDied'].includes(key)) cls = 'bad';
      ui.addFeed(highlight(t(key, a)), cls);
      if (key === 'waveTitle') ui.waveBanner(a.name, a.note, !!a.boss);
      if (key === 'bossSpawn' && s.waveName) ui.waveBanner(L(s.waveName), '', true);
      break;
    }
    case 'attack':
      world.triggerAttack(e.unitId);
      break;
    case 'cast':
      break;
    case 'death':
      break;
    case 'fx':
      world.addFx(e);
      break;
    case 'phase':
      break;
    default: break;
  }
}

function highlight(text) { return text.replace(/(\d+)/g, '<b style="color:#e8c060">$1</b>'); }

// ---------------------------------------------------------------- UI events
ui.onPick = (heroId) => {
  if (!heroId) { toast(t('pickHint')); return; }
  ui.selectedHero = heroId;
  send({ t: 'pick', heroId });
  if (S.room) {
    const me = (S.room.players || []).find((p) => p.id === S.id);
    if (me) me.heroId = heroId;
    ui.renderHeroSelect({ ...S.room, youId: S.id });
  }
};
ui.onRandom = () => send({ t: 'randomHero' });
ui.onCast = (slot) => send({ t: 'cast', s: slot, x: S.aim.x, z: S.aim.z });
ui.onBuy = (id) => send({ t: 'buy', id });
ui.onSell = (slot) => send({ t: 'sell', slot });
ui.onUse = (slot) => send({ t: 'use', slot });
ui.onUpgrade = (slot) => send({ t: 'up', slot });

// menu wiring
$('btn-create').onclick = async () => {
  S.token = crypto.randomUUID ? crypto.randomUUID() : String(Math.random());
  await connect();
  send({ t: 'create', name: $('name-input').value || 'Гладиатор', token: S.token, settings: {} });
};
$('btn-practice').onclick = async () => {
  S.token = crypto.randomUUID ? crypto.randomUUID() : String(Math.random());
  await connect();
  send({ t: 'quickstart', name: $('name-input').value || 'Гладиатор', token: S.token, bots: 5 });
};
$('btn-join').onclick = () => {
  const code = ($('code-input').value || '').toUpperCase().trim();
  if (!code) { toast(t('noRoom')); return; }
  joinRoom(code);
};
$('code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); });
async function joinRoom(code) {
  S.token = S.token || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()));
  await connect();
  send({ t: 'join', name: $('name-input').value || 'Гладиатор', code, token: S.token });
}
$('btn-start').onclick = () => send({ t: 'start' });
$('btn-start2').onclick = () => send({ t: 'start' });
$('btn-addbot').onclick = () => send({ t: 'addBot' });
$('btn-pick').onclick = () => {
  send({ t: 'openSelect' });
  ui.showOverlay('ov-select');
  ui.renderHeroSelect({ ...(S.room || {}), players: S.room?.players || [], youId: S.id });
};
$('difficulty').onchange = (e) => send({ t: 'settings', difficulty: e.target.value });
$('btn-copy').onclick = async () => {
  const url = ui.onlineUrl();
  try { await navigator.clipboard.writeText(url); toast(t('copyOk')); } catch { toast(url); }
};
$('btn-restart').onclick = () => send({ t: 'restart' });
$('btn-lang').onclick = () => { toggleLang(); $('btn-lang').textContent = getLang() === 'ru' ? 'English' : 'Русский'; };
$('btn-lang2').onclick = () => { toggleLang(); $('btn-lang').textContent = getLang() === 'ru' ? 'English' : 'Русский'; };

// prefill name + code from URL
try {
  const params = new URLSearchParams(location.search);
  const savedName = localStorage.getItem('lia_name');
  if (savedName) $('name-input').value = savedName;
  if (params.get('room')) {
    $('code-input').value = params.get('room').toUpperCase();
    setTimeout(() => $('btn-join').focus(), 200);
  }
} catch { /* ignore */ }

// keyboard / mouse
window.addEventListener('mousemove', (e) => {
  const p = world.screenToGround(e.clientX, e.clientY);
  S.aim.x = p.x; S.aim.z = p.z;
});
window.addEventListener('wheel', (e) => { if (S.phase === 'prep' || S.phase === 'wave') world.zoom(e.deltaY > 0 ? 2.5 : -2.5); }, { passive: true });
window.addEventListener('contextmenu', (e) => { if (!e.target.closest('input,textarea')) e.preventDefault(); });

// hold left mouse button to walk toward the cursor (Warcraft-style move)
const canvasEl = world.renderer.domElement;
canvasEl.addEventListener('mousedown', (e) => {
  if (e.button === 0) { S.mouseDown = true; }
  if (e.button === 2) { send({ t: 'cast', s: 2, x: S.aim.x, z: S.aim.z }); }
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) S.mouseDown = false; });
canvasEl.addEventListener('mouseleave', () => { S.mouseDown = false; });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { S.keys.add(k); e.preventDefault(); }
  if (k === 'q') send({ t: 'cast', s: 0, x: S.aim.x, z: S.aim.z });
  if (k === 'w') send({ t: 'cast', s: 1, x: S.aim.x, z: S.aim.z });
  if (k === 'e') send({ t: 'cast', s: 2, x: S.aim.x, z: S.aim.z });
  if (k === ' ') { send({ t: 'cast', s: 1, x: S.aim.x, z: S.aim.z }); e.preventDefault(); }
  if (k === 'b') ui.toggleShop();
  if (k === 'tab') {
    e.preventDefault();
    if (S.state) { ui.renderScore(S.state, S.id); $('ov-score').classList.remove('hidden'); }
  }
  if (k === 'escape') {
    if (!$('ov-help').classList.contains('hidden')) $('ov-help').classList.add('hidden');
    else if (!$('ov-shop').classList.contains('hidden')) $('ov-shop').classList.add('hidden');
    else if (!$('ov-score').classList.contains('hidden')) $('ov-score').classList.add('hidden');
    else if (S.phase === 'prep' || S.phase === 'wave') $('ov-ingame-menu').classList.toggle('hidden');
  }
  if (k === 'enter' && (S.phase === 'prep' || S.phase === 'wave')) {
    if (!S.chatOpen) openChat();
  }
  if (/^[1-6]$/.test(k)) send({ t: 'use', slot: Number(k) - 1 });
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  S.keys.delete(k);
  if (k === 'tab') $('ov-score').classList.add('hidden');
});
window.addEventListener('blur', () => S.keys.clear());

function openChat() {
  S.chatOpen = true;
  $('chat-wrap').classList.remove('hidden');
  $('chat-input').focus();
}
$('chat-input').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    const v = $('chat-input').value.trim();
    if (v) send({ t: 'chat', text: v });
    $('chat-input').value = '';
    $('chat-wrap').classList.add('hidden');
    S.chatOpen = false;
    $('chat-input').blur();
  } else if (e.key === 'Escape') {
    $('chat-input').value = '';
    $('chat-wrap').classList.add('hidden');
    S.chatOpen = false;
    $('chat-input').blur();
  }
});

// ------------------------------------------------------------------- input
function inputVector() {
  let mx = 0, mz = 0;
  if (S.keys.has('arrowup')) mz -= 1;
  if (S.keys.has('arrowdown')) mz += 1;
  if (S.keys.has('arrowleft')) mx -= 1;
  if (S.keys.has('arrowright')) mx += 1;
  if (mx === 0 && mz === 0 && S.mouseDown) {
    const own = S.pred;
    const dx = S.aim.x - own.x, dz = S.aim.z - own.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.0) { mx = dx / d; mz = dz / d; }
  }
  return { mx, mz };
}

function sendInput() {
  if (!S.ws || S.ws.readyState !== 1) return;
  if (S.phase !== 'prep' && S.phase !== 'wave') return;
  const now = performance.now();
  if (now - S.lastInputAt < 45) return;
  S.lastInputAt = now;
  const { mx, mz } = inputVector();
  send({ t: 'input', mx, mz, aimX: S.aim.x, aimZ: S.aim.z });
}

// --------------------------------------------------------------- prediction
function updatePrediction(dt) {
  const own = S.state ? S.state.units.find((u) => u.k === 'h' && u.o === S.id) : null;
  if (!own) { S.hasPred = false; return; }
  const speed = (S.you && S.you.speed) || 7.2;
  if (!S.hasPred) {
    S.pred.x = own.x; S.pred.z = own.z; S.hasPred = true;
  } else {
    // reconcile against the authoritative position
    const err = Math.hypot(own.x - S.pred.x, own.z - S.pred.z);
    if (err > 3) { S.pred.x = own.x; S.pred.z = own.z; }
    else { S.pred.x += (own.x - S.pred.x) * Math.min(1, dt * 6); S.pred.z += (own.z - S.pred.z) * Math.min(1, dt * 6); }
    if (!own.dead) {
      const { mx, mz } = inputVector();
      const m = Math.hypot(mx, mz);
      if (m > 0.01) {
        S.pred.x += (mx / m) * speed * dt;
        S.pred.z += (mz / m) * speed * dt;
      }
      S.pred.x = Math.max(-ARENA.half + 1.5, Math.min(ARENA.half - 1.5, S.pred.x));
      S.pred.z = Math.max(-ARENA.half + 1.5, Math.min(ARENA.half - 1.5, S.pred.z));
    }
  }
  world.prediction = S.pred;
}

// ---------------------------------------------------------------- main loop
function frame(now) {
  const dt = Math.min(0.05, (now - S.lastFrame) / 1000);
  S.lastFrame = now;
  requestAnimationFrame(frame);
  if (S.state) {
    updatePrediction(dt);
    world.sync(S.state, dt);
    if (S.phase === 'prep' || S.phase === 'wave') {
      ui.syncLabels(world, S.state, S.id, dt);
    } else {
      ui.syncLabels(world, S.state, S.id, dt);
    }
  } else {
    world.sync({ units: [], proj: [], time: 0, phase: 'lobby' }, dt);
  }
  sendInput();
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------- boot
applyStaticText();
$('btn-lang').textContent = getLang() === 'ru' ? 'English' : 'Русский';
ui.showOverlay('ov-menu');

// try to resume a session after an accidental refresh
try {
  const raw = sessionStorage.getItem('lia_session');
  if (raw) {
    const sess = JSON.parse(raw);
    if (sess && sess.code && sess.id && sess.token) {
      S.code = sess.code; S.id = sess.id; S.token = sess.token; S.joinedOnce = true;
      connect();
      setTimeout(() => { if (!S.state) { ui.showOverlay('ov-menu'); S.joinedOnce = false; } }, 2500);
    }
  }
} catch { /* ignore */ }

// expose for debugging
window.__lia = { S, world, ui, send };

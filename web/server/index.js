// Life in Arena — Web Edition server
// Node >= 18. Serves the client and runs authoritative game rooms over WebSocket.
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { TICK, SNAPSHOT_HZ, MAX_PLAYERS, MAX_LEVEL, HEROES, DIFFICULTY } from '../shared/config.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8080;

// ---------------------------------------------------------------- static files
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
};

function ensureVendor() {
  // copy three.js ESM builds next to the client so no bundler is needed
  const dest = path.join(PUBLIC, 'vendor');
  fs.mkdirSync(dest, { recursive: true });
  for (const f of ['three.module.js', 'three.core.js']) {
    const src = path.join(ROOT, 'node_modules', 'three', 'build', f);
    const dst = path.join(dest, f);
    try {
      if (fs.existsSync(src) && (!fs.existsSync(dst) || fs.statSync(src).mtimeMs > fs.statSync(dst).mtimeMs)) {
        fs.copyFileSync(src, dst);
        console.log('[vendor] copied', f);
      }
    } catch (e) { console.warn('[vendor] failed', f, e.message); }
  }
}
ensureVendor();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: process.uptime() }));
    return;
  }
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '') p = '/index.html';
  if (p.includes('..')) { res.writeHead(400); res.end('bad path'); return; }
  // shared game config lives one level above public/ so client and server use the same module
  const file = p.startsWith('/shared/') ? path.join(ROOT, p) : path.join(PUBLIC, p);
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA fallback for /room/CODE deep links
      if (!path.extname(p)) {
        fs.readFile(path.join(PUBLIC, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(404); res.end('not found'); return; }
          res.writeHead(200, { 'content-type': MIME['.html'] });
          res.end(html);
        });
        return;
      }
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(data);
  });
});

// --------------------------------------------------------------------- rooms
const rooms = new Map();
const sockets = new Map(); // ws -> {roomCode, playerId, token}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
  } while (rooms.has(code));
  return code;
}

class Room {
  constructor(code, settings = {}) {
    this.code = code;
    this.hostId = null;
    this.game = new Game(settings);
    this.players = new Map(); // playerId -> { ws, token }
    this.tickTimer = setInterval(() => this.tick(), 1000 * TICK);
    this.snapTimer = setInterval(() => this.broadcast(), 1000 / SNAPSHOT_HZ);
    this.lastTick = Date.now();
    this.createdAt = Date.now();
    this.lastActivity = Date.now();
  }

  tick() {
    const now = Date.now();
    let dt = (now - this.lastTick) / 1000;
    this.lastTick = now;
    if (dt > 0.25) dt = 0.25;
    try {
      this.game.tick(dt);
    } catch (e) {
      console.error('[tick] error in room', this.code, e);
    }
    // idle cleanup: drop the room only when nobody has been connected for a while
    const anySocket = [...this.players.values()].some((r) => r.ws);
    if (!anySocket && now - (this.lastActivity || this.createdAt) > 180_000) this.destroy();
    else if (this.game.players.size === 0 && now - this.createdAt > 120_000) this.destroy();
  }

  addPlayer(ws, name, token) {
    const id = crypto.randomUUID().slice(0, 8);
    const p = this.game.addPlayer(id, name);
    this.players.set(id, { ws, token, name });
    // late joiners drop straight into an ongoing match with a fresh hero
    if (this.game.phase === 'prep' || this.game.phase === 'wave') {
      const taken = new Set([...this.game.players.values()].map((x) => x.heroId));
      const pool = Object.keys(HEROES).filter((h) => !taken.has(h));
      if (pool.length) {
        p.heroId = pool[(Math.random() * pool.length) | 0];
        this.game.spawnHero(p);
        const avg = [...this.game.players.values()].reduce((a, x) => a + x.level, 0) / this.game.players.size;
        while (p.level < Math.max(1, Math.min(MAX_LEVEL, Math.round(avg)))) {
          p.level++;
          p.skillPoints++;
          this.game.checkLevel && null;
        }
        this.game.recalcHero(p, this.game.units.get(p.unitId), true);
        this.game.events.push({ e: 'msg', key: 'playerJoined', args: { name: p.name } });
      }
    }
    if (!this.hostId) this.hostId = id;
    sockets.set(ws, { roomCode: this.code, playerId: id, token });
    this.send(ws, { t: 'joined', code: this.code, id, hostId: this.hostId, settings: this.game.settings });
    this.broadcastRoom();
    return p;
  }

  rejoin(ws, playerId, token) {
    const rec = this.players.get(playerId);
    if (!rec || rec.token !== token) return false;
    const p = this.game.players.get(playerId);
    if (!p) return false;
    rec.ws = ws;
    p.connected = true;
    p.bot = false;
    sockets.set(ws, { roomCode: this.code, playerId, token });
    this.send(ws, { t: 'joined', code: this.code, id: playerId, hostId: this.hostId, settings: this.game.settings });
    this.broadcastRoom();
    return true;
  }

  removeSocket(ws) {
    const info = sockets.get(ws);
    if (!info) return;
    sockets.delete(ws);
    const rec = this.players.get(info.playerId);
    const p = this.game.players.get(info.playerId);
    if (!rec) return;
    rec.ws = null;
    if (p) {
      p.connected = false;
      if (this.game.phase === 'lobby') {
        this.game.removePlayer(info.playerId);
        this.players.delete(info.playerId);
      } else {
        // AI takes over the hero so the team is not crippled; rejoin restores control
        p.bot = true;
        this.game.events.push({ e: 'msg', key: 'playerLeft', args: { name: p.name } });
      }
    }
    if (this.hostId === info.playerId) {
      const next = [...this.players.values()].find((r) => r.ws);
      this.hostId = next ? [...this.players.entries()].find(([, r]) => r === next)[0] : null;
      this.broadcastRoom();
    }
    this.lastActivity = Date.now();
  }

  send(ws, obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch { /* ignore */ }
    }
  }

  broadcastRoom() {
    const info = {
      t: 'room',
      code: this.code,
      hostId: this.hostId,
      phase: this.game.phase,
      settings: this.game.settings,
      players: [...this.players.entries()].map(([id, r]) => {
        const p = this.game.players.get(id);
        return {
          id, name: r.name, host: id === this.hostId, connected: !!(r.ws),
          heroId: p ? p.heroId : null, bot: p ? p.bot : false,
        };
      }),
    };
    for (const [id, r] of this.players) if (r.ws) this.send(r.ws, info);
  }

  broadcast() {
    if (this.game.players.size === 0) return;
    const events = this.game.events.splice(0, this.game.events.length);
    const fx = [];
    for (const f of this.game.fx) {
      if (!f._sent) { f._sent = true; fx.push(f); }
    }
    const base = this.game.publicState();
    base.fx = fx;
    for (const [id, rec] of this.players) {
      if (!rec.ws) continue;
      const p = this.game.players.get(id);
      if (!p) continue;
      this.send(rec.ws, {
        ...base,
        t: 'state',
        you: this.game.playerState(p),
        events,
        score: this.game.scoreboard(),
        isHost: id === this.hostId,
        code: this.code,
        settings: this.game.settings,
      });
    }
  }

  destroy() {
    clearInterval(this.tickTimer);
    clearInterval(this.snapTimer);
    rooms.delete(this.code);
    console.log('[room] closed', this.code);
  }
}

// ------------------------------------------------------------------ websocket
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    handle(ws, msg);
  });

  ws.on('close', () => {
    const info = sockets.get(ws);
    if (info) rooms.get(info.roomCode)?.removeSocket(ws);
  });
});

function handle(ws, m) {
  const info = sockets.get(ws);
  const room = info ? rooms.get(info.roomCode) : null;
  if (room) room.lastActivity = Date.now();

  switch (m.t) {
    case 'create': {
      if (info) return;
      const code = makeCode();
      const r = new Room(code, m.settings || {});
      rooms.set(code, r);
      r.hostId = null;
      const p = r.addPlayer(ws, cleanName(m.name), m.token || crypto.randomUUID());
      r.hostId = [...r.players.keys()][0];
      r.game.phase = 'lobby';
      r.broadcastRoom();
      console.log('[room] created', code, 'by', p.name);
      break;
    }
    case 'join': {
      if (info) return;
      const code = String(m.code || '').toUpperCase().trim();
      const r = rooms.get(code);
      if (!r) return sendErr(ws, 'noRoom');
      if (r.game.players.size >= MAX_PLAYERS) return sendErr(ws, 'full');
      if (m.playerId && m.token && r.rejoin(ws, m.playerId, m.token)) return;
      const p = r.addPlayer(ws, cleanName(m.name), m.token || crypto.randomUUID());
      console.log('[room] join', code, p.name);
      break;
    }
    case 'quickstart': {
      // one-click solo/practice game: create a room filled with bots and start at once
      if (info) return;
      const code = makeCode();
      const r = new Room(code, { difficulty: m.difficulty || 'normal' });
      rooms.set(code, r);
      const p = r.addPlayer(ws, cleanName(m.name), m.token || crypto.randomUUID());
      r.hostId = [...r.players.keys()][0];
      const free = () => Object.keys(HEROES).filter((h) => ![...r.game.players.values()].some((x) => x.heroId === h));
      const botCount = Math.max(0, Math.min(MAX_PLAYERS - 1, Number.isFinite(m.bots) ? m.bots : 5));
      for (let i = 0; i < botCount; i++) {
        const id = 'bot-' + crypto.randomUUID().slice(0, 6);
        const bot = r.game.addPlayer(id, 'Бот ' + (r.game.players.size + 1), true);
        r.players.set(id, { ws: null, token: 'bot', name: bot.name });
        const pool = free();
        if (pool.length) r.game.setHero(id, pool[(Math.random() * pool.length) | 0]);
      }
      const pool = free();
      if (pool.length) r.game.setHero(r.hostId, pool[(Math.random() * pool.length) | 0]);
      r.game.startRun();
      r.broadcastRoom();
      console.log('[room] quickstart', code, 'by', p.name, 'bots', botCount);
      break;
    }
    case 'rejoin': {
      if (info) return;
      const r = rooms.get(String(m.code || '').toUpperCase());
      if (!r) return sendErr(ws, 'noRoom');
      if (!r.rejoin(ws, m.playerId, m.token)) return sendErr(ws, 'rejoinFailed');
      break;
    }
    default: break;
  }
  if (!room) return;
  const playerId = info.playerId;
  const game = room.game;
  const p = game.players.get(playerId);
  if (!p) return;

  switch (m.t) {
    case 'settings':
      if (room.hostId === playerId && (game.phase === 'lobby' || game.phase === 'select')) {
        if (m.difficulty && DIFFICULTY[m.difficulty]) game.settings.difficulty = m.difficulty;
        game.diff = DIFFICULTY[game.settings.difficulty];
        room.broadcastRoom();
      }
      break;
    case 'name':
      if (m.name) {
        p.name = cleanName(m.name);
        const rec = room.players.get(playerId); if (rec) rec.name = p.name;
        room.broadcastRoom();
      }
      break;
    case 'openSelect':
      if (room.hostId === playerId && game.phase === 'lobby') { game.beginSelect(); room.broadcastRoom(); }
      break;
    case 'pick':
      if (game.phase === 'select' || game.phase === 'lobby') {
        game.setHero(playerId, String(m.heroId));
        room.broadcastRoom();
      }
      break;
    case 'randomHero': {
      const taken = new Set([...game.players.values()].map((x) => x.heroId));
      const free = Object.keys(HEROES).filter((h) => !taken.has(h));
      if (free.length) { game.setHero(playerId, free[(Math.random() * free.length) | 0]); room.broadcastRoom(); }
      break;
    }
    case 'addBot':
      if (room.hostId === playerId && game.players.size < MAX_PLAYERS) {
        const id = 'bot-' + crypto.randomUUID().slice(0, 6);
        const bot = game.addPlayer(id, 'Бот ' + (game.players.size + 1), true);
        room.players.set(id, { ws: null, token: 'bot', name: bot.name });
        if (game.phase === 'select' || game.phase === 'lobby') {
          const taken = new Set([...game.players.values()].map((x) => x.heroId));
          const free = Object.keys(HEROES).filter((h) => !taken.has(h));
          if (free.length) game.setHero(id, free[(Math.random() * free.length) | 0]);
        }
        room.broadcastRoom();
      }
      break;
    case 'start':
      if (room.hostId === playerId && (game.phase === 'select' || game.phase === 'lobby')) {
        for (const pl of game.players.values()) {
          if (!pl.heroId) {
            const taken = new Set([...game.players.values()].map((x) => x.heroId));
            const free = Object.keys(HEROES).filter((h) => !taken.has(h));
            pl.heroId = free[(Math.random() * free.length) | 0] || Object.keys(HEROES)[0];
          }
        }
        game.startRun();
        room.broadcastRoom();
      }
      break;
    case 'input':
      game.setInput(playerId, m);
      break;
    case 'cast': {
      const r = game.cast(playerId, m.s | 0, m.x, m.z);
      if (!r.ok) sendErr(ws, 'cast_' + (r.reason || 'fail'));
      break;
    }
    case 'buy': {
      const r = game.buy(playerId, String(m.id));
      if (!r.ok) sendErr(ws, 'buy_' + (r.reason || 'fail'));
      break;
    }
    case 'sell': {
      const r = game.sell(playerId, m.slot | 0);
      if (!r.ok) sendErr(ws, 'sell_' + (r.reason || 'fail'));
      break;
    }
    case 'use': {
      const r = game.useItem(playerId, m.slot | 0);
      if (!r.ok) sendErr(ws, 'use_fail');
      break;
    }
    case 'up':
      game.upgradeAbility(playerId, m.slot | 0);
      break;
    case 'chat':
      if (m.text) {
        const text = String(m.text).slice(0, 160);
        game.log.push({ who: p.name, text });
        for (const [id, rec] of room.players) if (rec.ws) room.send(rec.ws, { t: 'chat', who: p.name, text });
      }
      break;
    case 'restart':
      if (room.hostId === playerId && (game.phase === 'victory' || game.phase === 'defeat')) {
        const settings = game.settings;
        const old = [...game.players.values()];
        game.players.clear();
        game.units.clear();
        game.projectiles = [];
        game.events = [];
        game.phase = 'lobby';
        game.round = 0;
        game.time = 0;
        game.settings = settings;
        for (const pl of old) {
          const np = game.addPlayer(pl.id, pl.name, pl.bot);
          np.colorIndex = pl.colorIndex;
          game.players.set(pl.id, np);
        }
        room.broadcastRoom();
      }
      break;
    default: break;
  }
}

function sendErr(ws, reason) {
  if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'error', reason }));
}

function cleanName(n) {
  return String(n || 'Игрок').replace(/[<>&"]/g, '').trim().slice(0, 16) || 'Игрок';
}

// keepalive
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 30_000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Life in Arena — web server listening on http://0.0.0.0:${PORT}`);
  // print the addresses friends can actually type in
  try {
    const nets = os.networkInterfaces();
    const lan = Object.values(nets).flat()
      .filter((n) => n && n.family === 'IPv4' && !n.internal)
      .map((n) => n.address);
    for (const ip of lan) console.log(`  on your network:  http://${ip}:${PORT}`);
    if (!lan.length) console.log('  (no LAN address found — use a tunnel or deploy it)');
  } catch { /* ignore */ }
  console.log('  share the room code, or send the invite link shown in the lobby');
});

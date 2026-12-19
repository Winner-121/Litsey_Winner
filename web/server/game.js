// Authoritative game simulation (runs on the server).
import {
  ARENA, ROUNDS, PREP_TIME, FIRST_PREP, XP_TABLE, MAX_LEVEL, MAX_ABILITY_LEVEL,
  CREEPS, BOSSES, WAVE_TABLE, waveZones, HEROES, TAVERNS, ITEMS, DIFFICULTY, heroStats, ARMOR_REDUCE,
} from '../shared/config.js';

const TAU = Math.PI * 2;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const dist = (a, b) => Math.sqrt(dist2(a, b));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export class Game {
  constructor(settings = {}) {
    this.settings = {
      difficulty: 'normal',
      ...settings,
    };
    this.diff = DIFFICULTY[this.settings.difficulty] || DIFFICULTY.normal;
    this.players = new Map();
    this.units = new Map();
    this.projectiles = [];
    this.fx = [];
    this.events = [];
    this.nextId = 1;
    this.time = 0;
    this.phase = 'lobby';           // lobby | select | prep | wave | victory | defeat
    this.phaseEnd = 0;
    this.round = 0;
    this.pendingSpawns = [];
    this.waveTotal = 0;
    this.waveKilled = 0;
    this.roundDamage = 0;
    this.roundHp = 0;
    this.started = false;
    this.log = [];
  }

  // ---------------------------------------------------------------- players
  addPlayer(id, name, bot = false) {
    const used = new Set([...this.players.values()].map((p) => p.colorIndex));
    let colorIndex = 0;
    while (used.has(colorIndex)) colorIndex++;
    const p = {
      id, name: name || `Игрок ${this.players.size + 1}`, bot, colorIndex,
      heroId: null, unitId: null, connected: true,
      gold: 250, lumber: 1, items: new Array(6).fill(null),
      stats: { str: 0, agi: 0, int: 0 },
      level: 1, xp: 0, skillPoints: 1, abilityLevels: [1, 0, 0],
      cooldowns: [0, 0, 0], kills: 0, deaths: 0, dmgDone: 0, healed: 0,
      input: { mx: 0, mz: 0, aimX: 0, aimZ: 0 },
      ready: false, lastBuyAt: 0,
    };
    this.players.set(id, p);
    if (this.phase === 'select') this.events.push({ e: 'msg', key: 'playerJoined', args: { name: p.name } });
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.unitId && this.units.has(p.unitId)) this.units.delete(p.unitId);
    this.players.delete(id);
    this.events.push({ e: 'msg', key: 'playerLeft', args: { name: p.name } });
  }

  setHero(id, heroId) {
    const p = this.players.get(id);
    if (!p || !HEROES[heroId]) return;
    if (this.phase !== 'select' && this.phase !== 'lobby') return;
    // heroes are unique across players (tavern stock, like the map)
    for (const [oid, op] of this.players) {
      if (oid !== id && op.heroId === heroId) return;
    }
    p.heroId = heroId;
    p.ready = true;
    this.events.push({ e: 'msg', key: 'heroPicked', args: { name: p.name, hero: HEROES[heroId].name } });
  }

  playersReady() {
    const humans = [...this.players.values()].filter((p) => !p.bot);
    if (humans.length === 0) return false;
    return [...this.players.values()].every((p) => p.heroId);
  }

  // ------------------------------------------------------------------ setup
  beginSelect() {
    this.phase = 'select';
    this.phaseEnd = Infinity;
    this.events.push({ e: 'phase', phase: 'select' });
  }

  startRun() {
    if (this.phase !== 'select' && this.phase !== 'lobby') return;
    for (const p of this.players.values()) {
      if (!p.heroId) p.heroId = pick(Object.keys(HEROES));
      this.spawnHero(p);
    }
    this.phase = 'prep';
    this.round = 1;
    this.started = true;
    this.phaseEnd = this.time + FIRST_PREP;
    this.events.push({ e: 'phase', phase: 'prep' });
    this.events.push({ e: 'msg', key: 'runStarted', args: {} });
    this.spawnHeroesAtFountain();
  }

  spawnHero(p) {
    const H = HEROES[p.heroId];
    const u = {
      id: this.nextId++, kind: 'hero', defId: p.heroId, team: 'players', ownerId: p.id,
      x: ARENA.fountain.x + rnd(-3, 3), z: ARENA.fountain.z - rnd(2, 5), dir: Math.PI,
      hp: 1, maxHp: 1, mp: 0, maxMp: 0, dead: false, respawnAt: 0,
      atkTimer: 0, targetId: 0, buffs: [], dots: [], stunUntil: 0,
      radius: H.radius, color: H.color, level: 1, name: H.name,
    };
    this.units.set(u.id, u);
    p.unitId = u.id;
    this.recalcHero(p, u, true);
    u.hp = u.maxHp;
    u.mp = u.maxMp;
  }

  spawnHeroesAtFountain() {
    for (const p of this.players.values()) {
      const u = this.units.get(p.unitId);
      if (!u) continue;
      u.x = ARENA.fountain.x + rnd(-6, 6);
      u.z = ARENA.fountain.z - rnd(0, 6);
      u.hp = u.maxHp; u.mp = u.maxMp; u.dead = false; u.buffs = []; u.dots = [];
    }
  }

  recalcHero(p, u, init = false) {
    const H = HEROES[p.heroId];
    const st = heroStats(p.heroId, p.level, p.stats, p.items, this.auraBuffs(p, u));
    u.maxHp = Math.round(st.maxHp);
    u.maxMp = Math.round(st.maxMp);
    u.stats = st;
    const prevMaxHp = u.hp === undefined ? u.maxHp : u.hp;
    if (init) { u.hp = u.maxHp; u.mp = u.maxMp; }
    else {
      u.hp = clamp(u.hp + Math.max(0, u.maxHp - (u._lastMaxHp || u.maxHp)), 1, u.maxHp);
      u.mp = clamp(u.mp, 0, u.maxMp);
    }
    u._lastMaxHp = u.maxHp;
    u.speed = H.speed * st.speedMul;
    u.range = H.range + st.rangeBonus;
    u.interval = H.interval / Math.max(0.2, st.atkSpeedMul);
    u.radius = H.radius;
  }

  // aura buffs from allies (paladin regen, minotaur endurance, priestess mana)
  auraBuffs(p, u) {
    const out = [];
    for (const op of this.players.values()) {
      if (op.id === p.id || !op.unitId) continue;
      const ou = this.units.get(op.unitId);
      if (!ou || ou.dead) continue;
      const H = HEROES[op.heroId];
      if (!H) continue;
      const pass = H.abilities.find((a) => a.slot === 'E' && a.passive && a.passive.aura);
      if (!pass) continue;
      const lvl = op.abilityLevels[2];
      if (!lvl) continue;
      if (dist(ou, u) > pass.passive.aura.radius) continue;
      const mods = {};
      for (const [k, v] of Object.entries(pass.passive.aura.mods)) {
        mods[k] = Array.isArray(v) ? v[lvl - 1] : v;
      }
      out.push({ mods, sourceId: op.id, aura: true, until: Infinity });
    }
    return out;
  }

  // ------------------------------------------------------------------ bots
  updateBots() {
    for (const p of this.players.values()) {
      if (!p.bot) continue;
      const u = this.units.get(p.unitId);
      if (!u) continue;
      if (u.dead) continue;
      const enemies = [...this.units.values()].filter((t) => t.team === 'creeps' && !t.dead);
      let target = null, bestD = 1e9;
      // prefer a boss when one is on the field, then anything close to the fountain
      for (const e of enemies) {
        let d = dist(u, e);
        if (e.kind === 'boss') d *= 0.55;
        if (d < bestD) { bestD = d; target = e; }
      }
      if (target && target.kind === 'boss') bestD = dist(u, target);
      const H = HEROES[p.heroId];
      const lowHp = u.hp / u.maxHp < 0.22;
      const nearCreeps = enemies.filter((e) => dist(u, e) < 5).length;
      const swarmed = nearCreeps >= 5 && u.hp / u.maxHp < 0.6;
      const atFountain = dist(u, ARENA.fountain) <= ARENA.shopRadius;
      if ((lowHp || swarmed) && !atFountain) {
        // retreat to the fountain
        const dx = ARENA.fountain.x - u.x, dz = ARENA.fountain.z - u.z;
        const m = Math.hypot(dx, dz) || 1;
        p.input.mx = dx / m; p.input.mz = dz / m;
        p.input.aimX = u.x + dx / m * 5; p.input.aimZ = u.z + dz / m * 5;
      } else if (target) {
        const desired = Math.max(3, H.range * 0.85);
        const dx = target.x - u.x, dz = target.z - u.z;
        const m = Math.hypot(dx, dz) || 1;
        if (bestD > desired) { p.input.mx = dx / m; p.input.mz = dz / m; }
        else { p.input.mx = 0; p.input.mz = 0; }
        p.input.aimX = target.x; p.input.aimZ = target.z;
        // cast when sensible
        const slotPick = [0, 1];
        for (const s of slotPick) {
          const ab = H.abilities[s];
          if (!ab || ab.passive) continue;
          const lvl = p.abilityLevels[s];
          if (!lvl) continue;
          if (p.cooldowns[s] > this.time) continue;
          const manaCost = Array.isArray(ab.mana) ? ab.mana[lvl - 1] : 0;
          if (u.mp < manaCost) continue;
          const kind = ab.fx.kind;
          const range = ab.range || ab.fx.len || 0;
          const wantSelf = kind === 'aoe' || kind === 'buffSelf' || kind === 'buffAlly';
          if (wantSelf && bestD > 12) continue;
          if (!wantSelf && bestD > range) continue;
          if (kind === 'heal' || kind === 'healAlly') {
            const wounded = [...this.units.values()].some((a) => a.team === 'players' && !a.dead && a.hp / a.maxHp < 0.7);
            if (!wounded) continue;
          }
          this.cast(p.id, s, target.x, target.z);
        }
      } else {
        // no enemies: regroup near the fountain
        const dx = ARENA.fountain.x - u.x, dz = ARENA.fountain.z - u.z;
        const m = Math.hypot(dx, dz) || 1;
        p.input.mx = m > 8 ? dx / m : 0;
        p.input.mz = m > 8 ? dz / m : 0;
        p.input.aimX = u.x + dx; p.input.aimZ = u.z + dz;
      }
      // spend skill points / gold
      if (p.skillPoints > 0) {
        const order = [0, 1, 2];
        for (const s of order) {
          const ab = H.abilities[s];
          if (!ab) continue;
          if (p.abilityLevels[s] >= MAX_ABILITY_LEVEL) continue;
          this.upgradeAbility(p.id, s);
          break;
        }
      }
      if ((atFountain || this.phase === 'prep') && p.gold > 260 && this.time - p.lastBuyAt > 2.5) {
        p.lastBuyAt = this.time;
        const wish = ['potionHeal', 'claws', 'leatherArmor', 'axe', 'gloves', 'chainmail', 'steelSword', 'plate', 'hugeAxe', 'runeVamp'];
        for (const id of wish) {
          const it = ITEMS[id];
          if (!it) continue;
          if (it.consumable) {
            const have = p.items.filter((i) => i && i.id === id).length;
            if (have >= 2) continue;
          } else if (p.items.some((i) => i && i.id === id)) continue;
          if (p.gold >= it.price + 120 && (it.lumber || 0) <= p.lumber) {
            this.buy(p.id, id);
            break;
          }
          if (p.gold >= it.price && it.price < 300) { this.buy(p.id, id); break; }
        }
      }
    }
  }

  // ------------------------------------------------------------------ input
  setInput(id, input) {
    const p = this.players.get(id);
    if (!p) return;
    const mx = clamp(Number(input.mx) || 0, -1, 1);
    const mz = clamp(Number(input.mz) || 0, -1, 1);
    p.input.mx = mx; p.input.mz = mz;
    p.input.aimX = clamp(Number(input.aimX) || 0, -200, 200);
    p.input.aimZ = clamp(Number(input.aimZ) || 0, -200, 200);
  }

  // --------------------------------------------------------------- economy
  buy(id, itemId) {
    const p = this.players.get(id);
    const item = ITEMS[itemId];
    if (!p || !item) return { ok: false, reason: 'noItem' };
    if (this.phase !== 'prep' && this.phase !== 'wave') return { ok: false, reason: 'phase' };
    const u = this.units.get(p.unitId);
    if (!u || u.dead) return { ok: false, reason: 'dead' };
    // shopping is no longer tied to the fountain: the shop follows the hero so
    // a purchase can never silently fail because you walked a few steps away
    if (p.gold < item.price) return { ok: false, reason: 'gold' };
    if ((item.lumber || 0) > p.lumber) return { ok: false, reason: 'lumber' };
    let slot = p.items.findIndex((i) => i === null);
    if (item.consumable) {
      const existing = p.items.findIndex((i) => i && i.id === itemId && i.charges < 5);
      if (existing >= 0) slot = existing;
    }
    if (slot < 0) return { ok: false, reason: 'full' };
    p.gold -= item.price;
    if (item.lumber) p.lumber -= item.lumber;
    if (p.items[slot] && p.items[slot].id === itemId && item.consumable) p.items[slot].charges++;
    else p.items[slot] = { id: itemId, charges: item.charges || 1 };
    this.recalcHero(p, u);
    this.events.push({ e: 'msg', key: 'bought', args: { name: p.name, item: item.name } });
    return { ok: true, slot };
  }

  sell(id, slot) {
    const p = this.players.get(id);
    if (!p || !p.items[slot]) return { ok: false, reason: 'empty' };
    const item = ITEMS[p.items[slot].id];
    const u = this.units.get(p.unitId);
    if (!u || u.dead) return { ok: false, reason: 'dead' };
    p.gold += Math.floor(item.price * 0.5);
    p.items[slot] = null;
    this.recalcHero(p, u);
    return { ok: true };
  }

  useItem(id, slot) {
    const p = this.players.get(id);
    if (!p || !p.items[slot]) return { ok: false };
    const item = ITEMS[p.items[slot].id];
    const u = this.units.get(p.unitId);
    if (!u || u.dead || !item.use) return { ok: false };
    if (item.use.heal) { u.hp = Math.min(u.maxHp, u.hp + item.use.heal); this.fx.push({ k: 'heal', x: u.x, z: u.z, r: 2.5, color: '#60ff80', dur: 0.6 }); }
    if (item.use.mana) { u.mp = Math.min(u.maxMp, u.mp + item.use.mana); this.fx.push({ k: 'heal', x: u.x, z: u.z, r: 2.5, color: '#6090ff', dur: 0.6 }); }
    p.items[slot].charges--;
    if (p.items[slot].charges <= 0) p.items[slot] = null;
    return { ok: true };
  }

  upgradeAbility(id, slot) {
    const p = this.players.get(id);
    if (!p) return;
    const H = HEROES[p.heroId];
    if (!H) return;
    const ab = H.abilities[slot];
    if (!ab || ab.passive) return;
    if (p.skillPoints <= 0) return;
    if (p.abilityLevels[slot] >= MAX_ABILITY_LEVEL) return;
    p.abilityLevels[slot]++;
    p.skillPoints--;
    const u = this.units.get(p.unitId);
    if (u) this.recalcHero(p, u);
    this.events.push({ e: 'msg', key: 'abilityUp', args: { name: p.name, ability: ab.name } });
  }

  // ----------------------------------------------------------------- combat
  applyDamage(target, amount, opts = {}) {
    if (!target || target.dead) return 0;
    const src = opts.source;
    let dmg = amount;
    if (!opts.magic) dmg *= 1 - ARMOR_REDUCE(target.armor || 0);
    const targetDr = target.kind === 'hero' ? (target.stats ? target.stats.dr : 0) : 0;
    dmg *= 1 - (targetDr || 0);
    if (opts.invuln || (target.buffs || []).some((b) => b.mods && b.mods.invuln)) return 0;
    dmg = Math.max(1, dmg);
    target.hp -= dmg;
    const showHit = target.kind === 'hero' || target.kind === 'boss' || opts.crit || dmg >= 45 || Math.random() < 0.22;
    if (showHit) this.fx.push({ k: 'hit', x: target.x, z: target.z, amount: Math.round(dmg), crit: !!opts.crit, magic: !!opts.magic, dur: 0.9 });
    if (src && src.kind === 'hero') {
      this.roundDamage = (this.roundDamage || 0) + dmg;
      const p = this.players.get(src.ownerId);
      if (p) p.dmgDone += dmg;
      const ls = (src.stats && src.stats.lifesteal) || 0;
      if (ls > 0) src.hp = Math.min(src.maxHp, src.hp + dmg * ls);
    }
    if (target.hp <= 0) this.killUnit(target, src);
    return dmg;
  }

  killUnit(u, killer) {
    if (u.dead) return;
    u.dead = true;
    u.hp = 0;
    if (u.kind === 'hero') {
      const p = this.players.get(u.ownerId);
      if (p) {
        p.deaths++;
        u.respawnAt = this.time + 8 + p.level * 1.5;
        this.events.push({ e: 'msg', key: 'heroDied', args: { name: p.name } });
      }
      this.fx.push({ k: 'death', x: u.x, z: u.z, color: '#ff4040', dur: 1.4 });
      this.checkWipe();
      return;
    }
    // creep / boss rewards
    const bounty = u.bounty || 4;
    const xp = u.xp || 10;
    this.waveKilled++;
    this.fx.push({ k: 'death', x: u.x, z: u.z, color: u.kind === 'boss' ? '#ffcc40' : '#c0c0c0', dur: u.kind === 'boss' ? 2 : 0.9 });
    const killers = new Set();
    if (killer && killer.kind === 'hero') killers.add(killer.ownerId);
    // nearby allies share a smaller cut
    for (const p of this.players.values()) {
      const hu = this.units.get(p.unitId);
      if (!hu || hu.dead) continue;
      if (dist(hu, u) < 22) {
        const primary = killers.has(p.id);
        const gold = Math.round(bounty * (primary ? 1 : 0.45) * this.diff.gold);
        const goldBonus = (hu.stats && hu.stats.goldBonus) || 0;
        p.gold += Math.round(gold * (1 + goldBonus));
        p.xp += Math.round(xp * (primary ? 1 : 0.5));
        this.checkLevel(p);
      }
    }
    if (u.lumber) {
      for (const p of this.players.values()) {
        const hu = this.units.get(p.unitId);
        if (hu && !hu.dead && dist(hu, u) < 60) p.lumber += u.lumber;
      }
    }
    if (u.kind === 'boss') {
      this.events.push({ e: 'msg', key: 'bossDown', args: { name: u.name } });
    }
    if (killer && killer.kind === 'hero') {
      const p = this.players.get(killer.ownerId);
      if (p) p.kills++;
    }
    this.events.push({ e: 'death', unitId: u.id, x: Math.round(u.x), z: Math.round(u.z), kind: u.kind });
    this.units.delete(u.id);
  }

  checkLevel(p) {
    while (p.level < MAX_LEVEL && p.xp >= XP_TABLE[p.level]) {
      p.xp -= XP_TABLE[p.level];
      p.level++;
      p.skillPoints++;
      const u = this.units.get(p.unitId);
      if (u) { this.recalcHero(p, u); u.hp = Math.min(u.maxHp, u.hp + 120); u.mp = u.maxMp; }
      this.fx.push({ k: 'levelup', x: u ? u.x : 0, z: u ? u.z : 0, color: '#ffd050', dur: 1.5 });
      this.events.push({ e: 'msg', key: 'levelUp', args: { name: p.name, level: p.level } });
    }
    if (p.level >= MAX_LEVEL) p.xp = Math.min(p.xp, XP_TABLE[MAX_LEVEL] - 1);
  }

  checkWipe() {
    const heroes = [...this.players.values()].map((p) => this.units.get(p.unitId)).filter(Boolean);
    if (heroes.length && heroes.every((h) => h.dead)) {
      this.phase = 'defeat';
      this.phaseEnd = this.time + 6;
      this.events.push({ e: 'phase', phase: 'defeat' });
      this.events.push({ e: 'msg', key: 'defeat', args: {} });
    }
  }

  // --------------------------------------------------------------- abilities
  cast(id, slot, aimX, aimZ) {
    const p = this.players.get(id);
    if (!p || this.phase === 'select' || this.phase === 'lobby') return { ok: false };
    const u = this.units.get(p.unitId);
    if (!u || u.dead) return { ok: false, reason: 'dead' };
    const H = HEROES[p.heroId];
    const ab = H && H.abilities[slot];
    if (!ab || ab.passive) return { ok: false, reason: 'noAbility' };
    const lvl = p.abilityLevels[slot];
    if (lvl < 1) return { ok: false, reason: 'locked' };
    if (p.cooldowns[slot] > this.time) return { ok: false, reason: 'cooldown' };
    const mana = Array.isArray(ab.mana) ? ab.mana[lvl - 1] : (ab.mana || 0);
    if (u.mp < mana) return { ok: false, reason: 'mana' };
    const f = ab.fx;
    const ax = Number(aimX) || u.x;
    const az = Number(aimZ) || u.z;
    let dx = ax - u.x, dz = az - u.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const maxRange = f.len || f.range || ab.range || 0;
    if (ab.range > 0 && len > ab.range) { /* clamp target point */ }
    const tx = u.x + dx * Math.min(len, maxRange || len);
    const tz = u.z + dz * Math.min(len, maxRange || len);
    u.mp -= mana;
    p.cooldowns[slot] = this.time + (Array.isArray(ab.cd) ? ab.cd[lvl - 1] : ab.cd);
    u.dir = Math.atan2(dx, dz);
    const levelIdx = lvl - 1;
    const val = (v) => (Array.isArray(v) ? v[levelIdx] : v);
    const sp = u.stats ? u.stats.spellPower : 0;
    const scale = 1 + sp;
    this.events.push({ e: 'cast', unitId: u.id, slot, x: u.x, z: u.z });
    const enemies = () => [...this.units.values()].filter((t) => this.isEnemy(u, t) && !t.dead);
    const allies = () => [...this.units.values()].filter((t) => this.isAlly(u, t) && !t.dead);

    switch (f.kind) {
      case 'line': {
        this.fx.push({ k: 'line', x: u.x, z: u.z, x2: u.x + dx * f.len, z2: u.z + dz * f.len, w: f.width, color: '#ffd080', dur: 0.5 });
        for (const t of enemies()) {
          const px = t.x - u.x, pz = t.z - u.z;
          const proj = px * dx + pz * dz;
          const perp = Math.abs(px * -dz + pz * dx);
          if (proj > 0 && proj < f.len && perp < f.width / 2 + t.radius) {
            this.applyDamage(t, val(f.dmg) * scale, { source: u, magic: true });
            if (f.slow) this.addBuff(t, { slow: 1 - f.slow.mul, dur: f.slow.dur });
          }
        }
        break;
      }
      case 'cone': {
        const half = (f.angle * Math.PI / 180) / 2;
        const baseAng = Math.atan2(dx, dz);
        this.fx.push({ k: 'cone', x: u.x, z: u.z, ang: baseAng, len: f.len, spread: half, color: '#b0ffb0', dur: 0.45 });
        for (const t of enemies()) {
          const d = dist(u, t);
          if (d > f.len + t.radius) continue;
          const ang = Math.atan2(t.x - u.x, t.z - u.z);
          let diffA = Math.abs(((ang - baseAng + Math.PI * 3) % TAU) - Math.PI);
          if (diffA <= half) this.applyDamage(t, val(f.dmg) * scale, { source: u, magic: true });
        }
        break;
      }
      case 'aoe': {
        const r = f.radius;
        this.fx.push({ k: 'ring', x: u.x, z: u.z, r, color: '#ffa060', dur: 0.5 });
        for (const t of enemies()) {
          if (dist(u, t) <= r + t.radius) {
            this.applyDamage(t, val(f.dmg) * scale, { source: u, magic: true });
            if (f.stun) this.addBuff(t, { stun: true, dur: val(f.stun) });
            if (f.slow) this.addBuff(t, { slow: 1 - f.slow.mul, dur: f.slow.dur });
            if (f.blind) this.addBuff(t, { blind: val(f.blind), dur: 3 });
          }
        }
        break;
      }
      case 'aoeDelayed': {
        const delay = f.delay || 0.8;
        this.fx.push({ k: 'telegraph', x: tx, z: tz, r: f.radius, dur: delay, color: '#ff6020' });
        const t0 = this.time;
        this.pendingSpawns.push({
          at: t0 + delay, fn: () => {
            this.fx.push({ k: 'ring', x: tx, z: tz, r: f.radius, color: '#ff5010', dur: 0.6 });
            for (const t of enemies()) {
              if (dist(t, { x: tx, z: tz }) <= f.radius + t.radius) {
                this.applyDamage(t, val(f.dmg) * scale, { source: u, magic: true });
                if (f.stun) this.addBuff(t, { stun: true, dur: val(f.stun) });
              }
            }
          },
        });
        break;
      }
      case 'projectile': {
        this.projectiles.push({
          id: this.nextId++, x: u.x, z: u.z, tx, tz,
          speed: f.speed || 24, radius: f.radius || 4,
          dmg: val(f.dmg) * scale, ownerId: u.ownerId, ownerUnit: u.id, team: u.team,
          onHit: {
            dot: f.dot ? { dps: val(f.dot.dps), dur: f.dot.dur } : (f.burn ? { dps: val(f.burn.dps), dur: f.burn.dur } : null),
            slow: f.slow || null,
          },
          color: f.color || this.abilityColor(p.heroId, slot),
          kind: 'bolt',
        });
        break;
      }
      case 'chain': {
        let chains = val(f.chains);
        let cur = u;
        const hitIds = new Set();
        let dmg = val(f.dmg) * scale;
        for (let i = 0; i < chains; i++) {
          let best = null, bestD = 1e9;
          for (const t of enemies()) {
            if (hitIds.has(t.id)) continue;
            const d = dist(cur, t);
            if (d < bestD && (i === 0 ? d <= (ab.range || 16) : d <= f.jumpRange)) { best = t; bestD = d; }
          }
          if (!best) break;
          hitIds.add(best.id);
          this.fx.push({ k: 'beam', x: cur.x, z: cur.z, x2: best.x, z2: best.z, color: '#a0e0ff', dur: 0.3 });
          this.applyDamage(best, dmg, { source: u, magic: true });
          dmg *= f.decay || 0.8;
          cur = best;
        }
        break;
      }
      case 'heal': {
        let target = null;
        let lowest = 1e9;
        for (const a of allies()) {
          const hpFrac = a.hp / a.maxHp;
          if (hpFrac < lowest && dist(u, a) <= (ab.range || 14)) { lowest = hpFrac; target = a; }
        }
        if (target && lowest < 0.98) {
          const amount = val(f.amount) * scale;
          target.hp = Math.min(target.maxHp, target.hp + amount);
          this.fx.push({ k: 'heal', x: target.x, z: target.z, r: 3, color: '#ffe070', dur: 0.7 });
        } else {
          // no wounded ally -> punish nearby enemies instead (also heals self a little)
          u.hp = Math.min(u.maxHp, u.hp + val(f.amount) * 0.35);
          for (const t of enemies()) {
            if (dist(u, t) <= 9) this.applyDamage(t, val(f.dmgUndead || f.amount) * 0.6 * scale, { source: u, magic: true });
          }
          this.fx.push({ k: 'heal', x: u.x, z: u.z, r: 3, color: '#ffe070', dur: 0.7 });
        }
        break;
      }
      case 'healAlly': {
        const target = allies().filter((a) => a.hp < a.maxHp).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (target) {
          this.addBuff(target, { hot: { hps: val(f.hot.hps), dur: f.hot.dur }, dur: f.hot.dur });
          this.fx.push({ k: 'heal', x: target.x, z: target.z, r: 3, color: '#80ff90', dur: 0.8 });
        } else {
          this.addBuff(u, { hot: { hps: val(f.hot.hps), dur: f.hot.dur }, dur: f.hot.dur });
          this.fx.push({ k: 'heal', x: u.x, z: u.z, r: 3, color: '#80ff90', dur: 0.8 });
        }
        break;
      }
      case 'buffSelf': {
        const b = {};
        for (const [k, v] of Object.entries(f.buff)) b[k] = Array.isArray(v) ? v[levelIdx] : v;
        const dur = b.dur; delete b.dur;
        this.addBuff(u, { ...b, dur, until: this.time + dur });
        this.fx.push({ k: 'aura', x: u.x, z: u.z, r: u.radius + 2.5, color: '#ffe060', dur: dur });
        break;
      }
      case 'buffAlly': {
        const b = {};
        for (const [k, v] of Object.entries(f.buff)) b[k] = Array.isArray(v) ? v[levelIdx] : v;
        const dur = b.dur; delete b.dur;
        for (const a of allies()) {
          if (dist(u, a) <= (f.radius || 12)) this.addBuff(a, { ...b, dur, until: this.time + dur });
        }
        this.fx.push({ k: 'aura', x: u.x, z: u.z, r: f.radius || 12, color: '#a0ffd0', dur: 1 });
        break;
      }
      case 'dash': {
        const travel = Math.min(len, f.len);
        const sx = u.x, sz = u.z;
        const nx = clamp(u.x + dx * travel, -ARENA.half + 2, ARENA.half - 2);
        const nz = clamp(u.z + dz * travel, -ARENA.half + 2, ARENA.half - 2);
        const hitIds = new Set();
        for (const t of enemies()) {
          const px = t.x - sx, pz = t.z - sz;
          const proj = px * dx + pz * dz;
          const perp = Math.abs(px * -dz + pz * dx);
          if (proj > -1 && proj < travel + 2 && perp < f.width / 2 + t.radius) {
            hitIds.add(t.id);
            this.applyDamage(t, val(f.dmg) * scale, { source: u });
            if (f.stun) this.addBuff(t, { stun: true, dur: val(f.stun) });
          }
        }
        this.fx.push({ k: 'dash', x: sx, z: sz, x2: nx, z2: nz, color: '#ffffff', dur: 0.3 });
        u.x = nx; u.z = nz;
        break;
      }
      case 'blink': {
        const nx = clamp(u.x + dx * Math.min(len, ab.range), -ARENA.half + 2, ARENA.half - 2);
        const nz = clamp(u.z + dz * Math.min(len, ab.range), -ARENA.half + 2, ARENA.half - 2);
        this.fx.push({ k: 'dash', x: u.x, z: u.z, x2: nx, z2: nz, color: '#c0a0ff', dur: 0.3 });
        u.x = nx; u.z = nz;
        this.fx.push({ k: 'ring', x: nx, z: nz, r: f.radius || 3, color: '#c0a0ff', dur: 0.5 });
        for (const t of enemies()) {
          if (dist(t, u) <= (f.radius || 3) + t.radius) this.applyDamage(t, val(f.dmg) * scale, { source: u, magic: true });
        }
        break;
      }
      default:
        break;
    }
    return { ok: true };
  }

  abilityColor(heroId, slot) {
    const c = {
      firelord: '#ff6020', stormlord: '#80e0ff', timekeeper: '#e0d060', priestess: '#c0e0ff',
      archer: '#a0ff90', pirate: '#c0ff80', shadow: '#a080ff', huntress: '#b0a0ff',
      minotaur: '#e0a060', paladin: '#ffe890', knight: '#c0d0e0', berserker: '#ff8050',
    };
    return c[heroId] || '#ffffff';
  }

  isEnemy(a, b) {
    return a.team !== b.team;
  }
  isAlly(a, b) {
    return a.team === b.team;
  }

  addBuff(u, buff) {
    buff.mods = buff.mods || {};
    buff.until = buff.until !== undefined ? buff.until : this.time + (buff.dur || 3);
    buff.id = this.nextId++;
    u.buffs.push(buff);
    if (buff.stun) u.stunUntil = Math.max(u.stunUntil || 0, buff.until);
  }

  // ------------------------------------------------------------------- tick
  tick(dt) {
    this.time += dt;
    // scheduled callbacks
    if (this.pendingSpawns.length) {
      const due = this.pendingSpawns.filter((p) => p.at <= this.time);
      this.pendingSpawns = this.pendingSpawns.filter((p) => p.at > this.time);
      for (const d of due) d.fn();
    }
    this.updatePhase();
    this.updateBots();
    this.updateHeroes(dt);
    this.updateCreeps(dt);
    this.updateProjectiles(dt);
    this.updateFx(dt);
  }

  updatePhase() {
    if (this.phase === 'prep' && this.time >= this.phaseEnd) {
      this.startWave();
    } else if (this.phase === 'defeat' || this.phase === 'victory') {
      // handled by room
    }
  }

  startWave() {
    this.phase = 'wave';
    this.waveKilled = 0;
    this.waveTotal = 0;
    const def = WAVE_TABLE[this.round - 1];
    const mod = def.mods || {};
    this.waveName = def.name;
    this.waveNote = def.note;
    const hpMult = (1 + 0.30 * (this.round - 1)) * this.diff.hp * (mod.hp || 1);
    const dmgMult = (1 + 0.08 * (this.round - 1)) * this.diff.dmg * (mod.dmg || 1);
    const zones = waveZones(def.from);
    const playerCount = Math.max(1, this.players.size);
    const scaleCount = 1 + (playerCount - 1) * 0.25;
    this.wavePending = 0;

    const spawnWave = (unitId, count, boss = false, at = null, delay = 0, hpScale = 1) => {
      for (let i = 0; i < count; i++) {
        const zone = at || pick(zones);
        const x = clamp(zone.x + rnd(-7, 7), -ARENA.half + 3, ARENA.half - 3);
        const z = clamp(zone.z + rnd(-7, 7), -ARENA.half + 3, ARENA.half - 3);
        this.waveTotal++;
        this.wavePending++;
        const doSpawn = () => {
          const cu = this.spawnCreep(unitId, x, z, hpMult * hpScale, dmgMult, boss, false, mod);
          if (cu) this.roundHp += cu.maxHp;
          this.wavePending = Math.max(0, this.wavePending - 1);
        };
        if (delay > 0) this.pendingSpawns.push({ at: this.time + delay, fn: doSpawn });
        else doSpawn();
      }
    };

    if (def.boss) {
      const bossDef = BOSSES[def.boss];
      const zone = ARENA.spawnZones[4];
      const bu = this.spawnCreep(def.boss, zone.x, zone.z, hpMult, dmgMult, true, true);
      if (bu) this.roundHp += bu.maxHp;
      this.waveTotal++;
      this.events.push({ e: 'msg', key: def.final ? 'finalBoss' : 'bossSpawn', args: { name: bossDef.name } });
      this.fx.push({ k: 'ring', x: zone.x, z: zone.z, r: 12, color: '#ff2020', dur: 2 });
    }
    let group = 0;
    const escortMul = def.boss ? 0.45 : 1; // boss escorts are squishier so the boss itself gets focused
    for (const [id, count] of def.creeps || []) {
      spawnWave(id, Math.round(count * scaleCount), false, null, group * 3.5, escortMul);
      group++;
    }
    this.events.push({ e: 'msg', key: 'waveTitle', args: { round: this.round, name: def.name, note: def.note, boss: !!def.boss } });
    this.events.push({ e: 'msg', key: 'waveStart', args: { round: this.round, count: this.waveTotal } });
    this.events.push({ e: 'phase', phase: 'wave', round: this.round });
  }

  spawnCreep(defId, x, z, hpMult, dmgMult, isBoss = false, forceBoss = false, mod = null) {
    const def = isBoss ? BOSSES[defId] : CREEPS[defId];
    if (!def) return;
    const bossScale = isBoss ? (1 + 0.1 * (this.players.size - 1)) : 1;
    const u = {
      id: this.nextId++, kind: isBoss ? 'boss' : 'creep', defId, team: 'creeps',
      x, z, dir: Math.PI / 2,
      maxHp: Math.round(def.hp * (isBoss ? bossScale : hpMult)), hp: 0,
      dmg: def.dmg * (isBoss ? (0.9 + 0.1 * this.players.size) * this.diff.dmg : dmgMult),
      armor: def.armor + (!isBoss && mod && mod.armor ? mod.armor : 0),
      speed: def.speed * (!isBoss && mod && mod.speed ? mod.speed : 1),
      range: def.range, interval: def.interval * 1.45 * (!isBoss && mod && mod.interval ? mod.interval : 1), radius: def.radius,
      bounty: Math.round(def.bounty * (1 + 0.12 * (this.round - 1))), xp: Math.round(def.xp * (1 + 0.1 * (this.round - 1))),
      lumber: def.lumber || 0,
      atkTimer: rnd(0, 1), targetId: 0, buffs: [], dots: [], dead: false, stunUntil: 0,
      color: def.color, shape: def.shape, name: def.name,
      boss: def.boss || null, bossTimer: 0, summonTimer: 0, enraged: false,
      healerTimer: 0, healer: def.healer || null,
      wander: null,
    };
    u.hp = u.maxHp;
    this.units.set(u.id, u);
    return u;
  }

  updateHeroes(dt) {
    for (const p of this.players.values()) {
      const u = this.units.get(p.unitId);
      if (!u) continue;
      // cooldown bookkeeping
      // buffs
      this.tickBuffs(u, dt);
      if (u.dead) {
        if (this.time >= u.respawnAt && (this.phase === 'prep' || this.phase === 'wave')) {
          u.dead = false;
          u.hp = u.maxHp; u.mp = u.maxMp;
          u.x = ARENA.fountain.x + rnd(-5, 5);
          u.z = ARENA.fountain.z - rnd(0, 5);
          u.buffs = []; u.dots = [];
          this.fx.push({ k: 'spawn', x: u.x, z: u.z, r: 3, color: '#ffe080', dur: 1 });
          this.events.push({ e: 'msg', key: 'respawn', args: { name: p.name } });
        }
        continue;
      }
      // keep aura-derived stats fresh
      const st = heroStats(p.heroId, p.level, p.stats, p.items, this.auraBuffs(p, u));
      u.stats = st;
      const newMaxHp = Math.round(st.maxHp);
      if (newMaxHp !== u.maxHp) {
        u.hp = clamp(u.hp + (newMaxHp - u.maxHp), 1, newMaxHp);
        u.maxHp = newMaxHp;
      }
      u.maxMp = Math.round(st.maxMp);
      u.mp = Math.min(u.mp, u.maxMp);
      u.armor = st.armor;
      u.speed = HEROES[p.heroId].speed * st.speedMul;
      u.range = HEROES[p.heroId].range + st.rangeBonus;
      u.interval = HEROES[p.heroId].interval / Math.max(0.25, st.atkSpeedMul);
      // regen
      const inFountain = dist(u, ARENA.fountain) <= ARENA.fountain.r + 2;
      const regen = (inFountain ? 90 : 3.5 + st.regen) * (this.phase === 'prep' ? 1.6 : 1);
      u.hp = Math.min(u.maxHp, u.hp + regen * dt);
      u.mp = Math.min(u.maxMp, u.mp + (inFountain ? 60 : 3 + (st.manaRegen || 0)) * dt);
      // dots
      this.tickDots(u, dt);
      if (u.dead) continue;
      // movement
      if (this.time >= (u.stunUntil || 0)) {
        let { mx, mz } = p.input;
        const m = Math.hypot(mx, mz);
        if (m > 0.01) {
          mx /= m; mz /= m;
          const step = u.speed * dt * (p.buffsFrozen ? 0 : 1);
          u.x = clamp(u.x + mx * step, -ARENA.half + 1.5, ARENA.half - 1.5);
          u.z = clamp(u.z + mz * step, -ARENA.half + 1.5, ARENA.half - 1.5);
          u.dir = Math.atan2(p.input.aimX - u.x, p.input.aimZ - u.z);
          u.moving = true;
        } else {
          u.moving = false;
          u.dir = Math.atan2(p.input.aimX - u.x, p.input.aimZ - u.z);
        }
      } else {
        u.moving = false;
      }
      // auto attack
      this.heroAutoAttack(p, u, dt);
    }
  }

  heroAutoAttack(p, u, dt) {
    u.atkTimer -= dt;
    if (u.atkTimer > 0) return;
    if ((u.buffs || []).some((b) => b.blind)) return;
    const enemies = [...this.units.values()].filter((t) => t.team !== u.team && !t.dead);
    let target = null, bestScore = 1e9;
    for (const t of enemies) {
      const d = dist(u, t);
      if (d > u.range + t.radius) continue;
      const aimD = Math.hypot(t.x - p.input.aimX, t.z - p.input.aimZ);
      const score = d * 0.5 + aimD * 0.8;
      if (score < bestScore) { bestScore = score; target = t; }
    }
    if (!target) return;
    const st = u.stats || {};
    let dmg = st.dmg || 10;
    const rage = HEROES[p.heroId].abilities.find((a) => a.passive && a.passive.self && a.passive.self.mods.rageDmg);
    if (rage) {
      const lvl = p.abilityLevels[2];
      if (lvl) {
        const bonus = rage.passive.self.mods.rageDmg[lvl - 1];
        dmg *= 1 + bonus * (1 - u.hp / u.maxHp);
      }
    }
    let crit = false;
    if (st.crit && Math.random() < st.crit) { dmg *= st.critMul || 1.8; crit = true; }
    u.atkTimer = u.interval;
    u.dir = Math.atan2(target.x - u.x, target.z - u.z);
    const H = HEROES[p.heroId];
    if (H.range > 6) {
      // ranged: visual bolt, damage on arrival
      this.projectiles.push({
        id: this.nextId++, x: u.x, z: u.z, tx: target.x, tz: target.z, speed: 30,
        radius: 0, dmg, ownerId: u.ownerId, ownerUnit: u.id, team: u.team, targetId: target.id,
        homing: true, onHit: { slow: null, dot: null }, color: u.color, kind: 'arrow', crit,
      });
    } else {
      this.applyDamage(target, dmg, { source: u, crit });
      const st2 = st;
      if (st2.splashDmg) {
        // stormlord overload
        for (const t of this.units.values()) {
          if (t !== target && t.team !== u.team && !t.dead && dist(t, target) < (st2.splashRadius || 5)) {
            this.applyDamage(t, dmg * st2.splashDmg, { source: u, magic: true });
          }
        }
      }
    }
    this.events.push({ e: 'attack', unitId: u.id, targetId: target.id });
  }

  updateCreeps(dt) {
    const heroes = [...this.units.values()].filter((u) => u.team === 'players' && !u.dead);
    for (const u of [...this.units.values()]) {
      if (u.team !== 'creeps' || u.dead) continue;
      this.tickBuffs(u, dt);
      this.tickDots(u, dt);
      if (u.dead) continue;
      if (this.time < (u.stunUntil || 0)) continue;
      // pick target
      let target = null, bestD = 1e9;
      for (const h of heroes) {
        const d = dist(u, h);
        if (d < bestD) { bestD = d; target = h; }
      }
      if (!target) continue;
      const minGap = u.radius * 0.7 + target.radius * 0.8;
      if (bestD < minGap && bestD > 0.001) {
        const push = (minGap - bestD);
        u.x += ((u.x - target.x) / bestD) * push;
        u.z += ((u.z - target.z) / bestD) * push;
      }
      const reach = u.range + target.radius;
      if (bestD > reach) {
        const dx = (target.x - u.x) / (bestD || 1);
        const dz = (target.z - u.z) / (bestD || 1);
        const step = u.speed * dt;
        const nx = u.x + dx * step, nz = u.z + dz * step;
        const safe = ARENA.fountain.r + 5;
        const inSafe = Math.hypot(nx - ARENA.fountain.x, nz - ARENA.fountain.z) < safe;
        if (!inSafe) { u.x = nx; u.z = nz; }
        u.dir = Math.atan2(dx, dz);
        u.moving = true;
      } else {
        u.moving = false;
        u.dir = Math.atan2(target.x - u.x, target.z - u.z);
        u.atkTimer -= dt;
        if (u.atkTimer <= 0) {
          u.atkTimer = u.interval;
          if (u.range > 5) {
            this.projectiles.push({
              id: this.nextId++, x: u.x, z: u.z, tx: target.x, tz: target.z, speed: 22,
              radius: 0, dmg: u.dmg, team: 'creeps', targetId: target.id, homing: true,
              onHit: {}, color: '#ff8060', kind: 'arrow',
            });
          } else {
            this.applyDamage(target, u.dmg, { source: u });
          }
          this.events.push({ e: 'attack', unitId: u.id, targetId: target.id });
        }
      }
      // healer behaviour
      if (u.healer) {
        u.healerTimer -= dt;
        if (u.healerTimer <= 0) {
          u.healerTimer = u.healer.every;
          for (const other of this.units.values()) {
            if (other.team === 'creeps' && !other.dead && other !== u && dist(u, other) < u.healer.radius && other.hp < other.maxHp) {
              other.hp = Math.min(other.maxHp, other.hp + u.healer.amount);
              this.fx.push({ k: 'heal', x: other.x, z: other.z, r: 2, color: '#60ff80', dur: 0.5 });
            }
          }
        }
      }
      // boss abilities
      if (u.boss) {
        u.bossTimer = (u.bossTimer || 0) - dt;
        u.summonTimer = (u.summonTimer || 0) - dt;
        if (u.bossTimer <= 0) {
          u.bossTimer = u.boss.slam.every;
          const slam = u.boss.slam;
          this.fx.push({ k: 'ring', x: u.x, z: u.z, r: slam.radius, color: '#ff4010', dur: 0.7 });
          for (const h of heroes) {
            if (dist(h, u) <= slam.radius + h.radius) {
              this.applyDamage(h, slam.dmg * 0.5 * this.diff.dmg, { source: u, magic: true });
              if (slam.stun) this.addBuff(h, { stun: true, dur: slam.stun });
            }
          }
        }
        // bosses call reinforcements twice per fight, at 75% and 40% health
        if (u.boss.summon) {
          const frac = u.hp / u.maxHp;
          const thresholds = [0.75, 0.4];
          u.summonIdx = u.summonIdx || 0;
          while (u.summonIdx < thresholds.length && frac <= thresholds[u.summonIdx]) {
            u.summonIdx++;
            for (let i = 0; i < u.boss.summon.count; i++) {
              const a = Math.random() * TAU;
              const hpMul = 0.7 * (1 + 0.3 * (this.round - 1)) * this.diff.hp;
              const dmgMul = (1 + 0.08 * (this.round - 1)) * this.diff.dmg;
              this.spawnCreep(u.boss.summon.unit, clamp(u.x + Math.cos(a) * 5, -48, 48), clamp(u.z + Math.sin(a) * 5, -48, 48), hpMul, dmgMul);
              this.waveTotal++;
            }
            this.fx.push({ k: 'ring', x: u.x, z: u.z, r: 6, color: '#a050ff', dur: 0.9 });
            this.events.push({ e: 'msg', key: 'bossSummon', args: { name: u.name } });
          }
        }
      }
    }
    // soft separation between creeps so they don't stack
    const creeps = [...this.units.values()].filter((u) => u.team === 'creeps' && !u.dead);
    for (let i = 0; i < creeps.length; i++) {
      for (let j = i + 1; j < creeps.length; j++) {
        const a = creeps[i], b = creeps[j];
        const d = dist(a, b);
        const min = (a.radius + b.radius) * 0.85;
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          const nx = (a.x - b.x) / d, nz = (a.z - b.z) / d;
          a.x = clamp(a.x + nx * push, -49, 49); a.z = clamp(a.z + nz * push, -49, 49);
          b.x = clamp(b.x - nx * push, -49, 49); b.z = clamp(b.z - nz * push, -49, 49);
        }
      }
    }
    // wave finished?
    if (this.phase === 'wave') {
      const remaining = [...this.units.values()].filter((u) => u.team === 'creeps' && !u.dead).length;
      if (remaining === 0 && this.waveTotal > 0 && (this.wavePending || 0) === 0) this.finishWave();
    }
  }

  finishWave() {
    const def = WAVE_TABLE[this.round - 1];
    const goldReward = 40 + this.round * 12;
    const lumberReward = 1 + (this.round % 3 === 0 ? 1 : 0) + (def.boss ? 1 : 0);
    for (const p of this.players.values()) {
      p.gold += Math.round(goldReward * this.diff.gold);
      p.lumber += lumberReward;
      const u = this.units.get(p.unitId);
      if (u && !u.dead) { u.hp = u.maxHp; u.mp = u.maxMp; }
    }
    this.events.push({ e: 'msg', key: 'waveCleared', args: { round: this.round, gold: Math.round(goldReward * this.diff.gold), lumber: lumberReward } });
    if (this.round >= ROUNDS) {
      this.phase = 'victory';
      this.phaseEnd = this.time + 8;
      this.events.push({ e: 'phase', phase: 'victory' });
      this.events.push({ e: 'msg', key: 'victory', args: {} });
      return;
    }
    this.round++;
    this.phase = 'prep';
    this.phaseEnd = this.time + PREP_TIME;
    // announce what is coming so players can prepare for it
    const next = WAVE_TABLE[this.round - 1];
    if (next) {
      this.events.push({ e: 'msg', key: 'nextWave', args: { round: this.round, name: next.name, note: next.note } });
    }
    this.events.push({ e: 'phase', phase: 'prep', round: this.round });
    // teleport heroes to fountain for the prep phase
    for (const p of this.players.values()) {
      const u = this.units.get(p.unitId);
      if (!u) continue;
      if (!u.dead) {
        u.x = ARENA.fountain.x + rnd(-6, 6);
        u.z = ARENA.fountain.z - rnd(0, 6);
        u.hp = u.maxHp; u.mp = u.maxMp;
      }
    }
  }

  tickBuffs(u, dt) {
    if (!u.buffs || !u.buffs.length) return;
    u.buffs = u.buffs.filter((b) => b.until > this.time);
    u.stunUntil = 0;
    for (const b of u.buffs) if (b.stun) u.stunUntil = Math.max(u.stunUntil, b.until);
  }

  tickDots(u, dt) {
    if (u.dots && u.dots.length) {
      for (const d of u.dots) {
        if (d.until <= this.time) continue;
        u.hp -= d.dps * dt;
      }
      u.dots = u.dots.filter((d) => d.until > this.time);
      if (u.hp <= 0 && !u.dead) this.killUnit(u, null);
    }
    // heal over time buffs
    for (const b of (u.buffs || [])) {
      if (b.hot) {
        u.hp = Math.min(u.maxHp, u.hp + b.hot.hps * dt);
      }
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      let tx = pr.tx, tz = pr.tz;
      if (pr.homing && pr.targetId) {
        const t = this.units.get(pr.targetId);
        if (t && !t.dead) { tx = t.x; tz = t.z; }
      }
      const dx = tx - pr.x, dz = tz - pr.z;
      const d = Math.hypot(dx, dz);
      const step = pr.speed * dt;
      if (d <= step + 0.35) {
        // impact
        if (pr.radius > 0) {
          this.fx.push({ k: 'ring', x: tx, z: tz, r: pr.radius, color: pr.color || '#ff8040', dur: 0.45 });
          for (const t of this.units.values()) {
            if (t.dead || t.team === pr.team) continue;
            if (dist(t, { x: tx, z: tz }) <= pr.radius + t.radius) {
              this.applyDamage(t, pr.dmg, { source: pr.ownerUnit ? this.units.get(pr.ownerUnit) : null, magic: true, crit: pr.crit });
              if (pr.onHit.slow) this.addBuff(t, { slow: 1 - pr.onHit.slow.mul, dur: pr.onHit.slow.dur });
              if (pr.onHit.dot) this.addDot(t, pr.onHit.dot);
            }
          }
        } else {
          const t = primTarget(pr, this.units);
          if (t) {
            const src = pr.ownerUnit ? this.units.get(pr.ownerUnit) : null;
            this.applyDamage(t, pr.dmg, { source: src, crit: pr.crit });
            if (pr.onHit.slow) this.addBuff(t, { slow: 1 - pr.onHit.slow.mul, dur: pr.onHit.slow.dur });
            if (pr.onHit.dot) this.addDot(t, pr.onHit.dot);
          }
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      pr.x += (dx / d) * step;
      pr.z += (dz / d) * step;
    }
  }

  addDot(t, dot) {
    t.dots = t.dots || [];
    t.dots.push({ dps: dot.dps, until: this.time + dot.dur });
  }

  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      this.fx[i].dur -= dt;
      if (this.fx[i].dur <= 0) this.fx.splice(i, 1);
    }
    if (this.fx.length > 90) this.fx.splice(0, this.fx.length - 90);
  }

  // -------------------------------------------------------------- snapshots
  publicState() {
    const units = [];
    for (const u of this.units.values()) {
      if (u.kind === 'hero') {
        const p = this.players.get(u.ownerId);
        units.push({
          i: u.id, k: 'h', def: u.defId, x: r2(u.x), z: r2(u.z), d: r2(u.dir),
          hp: Math.round(u.hp), mhp: u.maxHp, mp: Math.round(u.mp), mmp: u.maxMp,
          o: u.ownerId, c: p ? p.colorIndex : 0, dead: u.dead ? 1 : 0,
          rs: u.dead ? Math.max(0, Math.ceil(u.respawnAt - this.time)) : 0,
          lvl: p ? p.level : 1, mv: u.moving ? 1 : 0,
        });
      } else {
        units.push({
          i: u.id, k: u.kind === 'boss' ? 'b' : 'c', def: u.defId, shape: u.shape,
          x: r2(u.x), z: r2(u.z), d: r2(u.dir),
          hp: Math.round(u.hp), mhp: u.maxHp, dead: 0, col: u.color,
          stun: this.time < (u.stunUntil || 0) ? 1 : 0, mv: u.moving ? 1 : 0,
        });
      }
    }
    return {
      units,
      proj: this.projectiles.map((p) => ({ i: p.id, x: r2(p.x), z: r2(p.z), c: p.color, k: p.kind })),
      time: r2(this.time),
      phase: this.phase,
      phaseEnd: r2(this.phaseEnd),
      round: this.round,
      waveName: this.waveName || null,
      waveNote: this.waveNote || null,
      nextWave: this.phase === 'prep' && WAVE_TABLE[this.round - 1] ? WAVE_TABLE[this.round - 1].name : null,
      waves: this.waveTotal,
      left: [...this.units.values()].filter((u) => u.team === 'creeps' && !u.dead).length,
    };
  }

  playerState(p) {
    const u = this.units.get(p.unitId);
    const H = HEROES[p.heroId];
    return {
      gold: p.gold, lumber: p.lumber,
      level: p.level, xp: p.xp, xpNext: XP_TABLE[p.level] ?? 1,
      skillPoints: p.skillPoints,
      abilityLevels: p.abilityLevels,
      items: p.items,
      stats: u && u.stats ? {
        dmg: Math.round(u.stats.dmg), armor: Math.round(u.stats.armor * 10) / 10,
        str: u.stats.str, agi: u.stats.agi, int: u.stats.int,
        atkSpeed: Math.round((1 / Math.max(0.2, u.stats.atkSpeedMul)) * 100) / 100,
      } : null,
      cds: p.cooldowns.map((c) => Math.max(0, r2(c - this.time))),
      speed: u ? r2(u.speed) : 7,
      heroId: p.heroId,
      kills: p.kills, deaths: p.deaths, dmgDone: Math.round(p.dmgDone),
      dead: u ? !!u.dead : true,
      respawnIn: u && u.dead ? Math.max(0, Math.ceil(u.respawnAt - this.time)) : 0,
      hero: H ? { name: H.name, hp: u ? Math.round(u.hp) : 0, maxHp: u ? u.maxHp : 0, mp: u ? Math.round(u.mp) : 0, maxMp: u ? u.maxMp : 0 } : null,
    };
  }

  scoreboard() {
    return [...this.players.values()].map((p) => ({
      id: p.id, name: p.name, heroId: p.heroId, bot: p.bot,
      level: p.level, kills: p.kills, deaths: p.deaths, dmg: Math.round(p.dmgDone),
      gold: p.gold, colorIndex: p.colorIndex, connected: p.connected,
    }));
  }
}

function primTarget(pr, units) {
  if (pr.targetId) {
    const t = units.get(pr.targetId);
    if (t && !t.dead) return t;
  }
  let best = null, bd = 3;
  for (const t of units.values()) {
    if (t.dead || t.team === pr.team) continue;
    const d = Math.hypot(t.x - pr.tx, t.z - pr.tz);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

const r2 = (v) => Math.round(v * 100) / 100;

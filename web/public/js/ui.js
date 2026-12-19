// DOM HUD, menus, hero selection, shop, floating labels.
import { HEROES, TAVERNS, ITEMS, SHOP_ORDER, CREEPS, BOSSES, ROUNDS, ARENA, MAX_ABILITY_LEVEL } from '/shared/config.js';
import { t, L, getLang, applyStaticText } from './i18n.js';

const $ = (id) => document.getElementById(id);
const ABILITY_GLYPH = { Q: '✦', W: '✧', E: '❈' };
const ITEM_GLYPH = {
  claw: '✋', glove: '✋', axe: '🪓', sword: '🗡', armor: '🛡', book: '📖',
  potion: '🧪', mana: '🧴', rune: '🔯', orb: '🔮',
};

export class UI {
  constructor() {
    this.world = null;
    this.labels = new Map();
    this.labelLayer = $('labels');
    this.feedEntries = [];
    this.lastAbilitySig = '';
    this.selectedHero = null;
    applyStaticText();
    this._wireToggles();
  }

  _wireToggles() {
    const show = (id, on) => $(id).classList.toggle('hidden', !on);
    $('btn-score').onclick = () => show('ov-score', $('ov-score').classList.contains('hidden'));
    $('btn-help').onclick = () => show('ov-help', true);
    $('btn-help-close').onclick = () => show('ov-help', false);
    $('btn-help2').onclick = () => show('ov-help', true);
    $('btn-menu').onclick = () => show('ov-ingame-menu', true);
    $('btn-resume').onclick = () => show('ov-ingame-menu', false);
    $('btn-shop').onclick = () => this.toggleShop();
    $('btn-shop-close').onclick = () => show('ov-shop', false);
    window.addEventListener('langchange', () => {
      applyStaticText();
      // dynamic text is rebuilt from the last data we rendered
      if (this.lastHud) this.updateHud(this.lastHud[0], this.lastHud[1]);
      if (this.lastLobby) this.renderLobby(this.lastLobby);
      this.lastSelectSig = '';
      if (this.lastHeroState) this.renderHeroSelect(this.lastHeroState);
      if (this.lastShopState) this.renderShop(this.lastShopState);
    });
  }

  // --------------------------------------------------------------- overlays
  showOverlay(id) {
    for (const el of document.querySelectorAll('.overlay')) el.classList.add('hidden');
    if (id) $(id).classList.remove('hidden');
  }
  hideOverlays() { this.showOverlay(null); }
  isOverlayOpen() { return [...document.querySelectorAll('.overlay')].some((o) => !o.classList.contains('hidden')); }

  toggleShop() {
    const el = $('ov-shop');
    const open = el.classList.contains('hidden');
    el.classList.toggle('hidden', !open);
    if (open) this.renderShop(this.lastShopState);
  }

  waveBanner(name, note, boss = false) {
    const el = $('wave-banner');
    $('wave-banner-name').textContent = name || '';
    $('wave-banner-note').textContent = note || '';
    el.classList.toggle('boss', !!boss);
    el.classList.remove('hidden', 'out');
    el.style.animation = 'none';
    void el.offsetWidth;           // restart the entrance animation
    el.style.animation = '';
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.classList.add('hidden'), 800);
    }, 3000);
  }

  toast(msg, ms = 2200) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.add('hidden'), ms);
  }

  setHudVisible(on) { $('hud').classList.toggle('hidden', !on); }

  // ------------------------------------------------------------ hero select
  renderHeroSelect(room) {
    this.lastHeroState = room;
    const wrap = $('taverns');
    // header buttons first: the host can start whenever they like (the server
    // hands random heroes to anyone who has not picked, and bots never pick)
    const startBtn = $('btn-start2');
    const players = room.players || [];
    startBtn.style.display = room.hostId === room.youId ? '' : 'none';
    startBtn.disabled = false;
    startBtn.textContent = `${t('startGame')} (${players.filter((p) => p.heroId).length}/${players.length})`;
    const sig = JSON.stringify([room.hostId, room.youId, players.map((p) => p.heroId || ''), players.map((p) => p.name)]);
    if (sig === this.lastSelectSig) return;
    this.lastSelectSig = sig;
    const takenBy = new Map();
    for (const p of room.players || []) if (p.heroId) takenBy.set(p.heroId, p);
    wrap.innerHTML = '';
    for (const tavern of TAVERNS) {
      const col = document.createElement('div');
      col.className = 'tavern';
      const h = document.createElement('h3');
      h.textContent = L(tavern.name);
      h.style.color = tavern.color;
      h.style.borderBottomColor = tavern.color + '55';
      col.appendChild(h);
      for (const hid of tavern.heroes) {
        const H = HEROES[hid];
        const owner = takenBy.get(hid);
        const mine = room.players?.find((p) => p.id === room.youId);
        const card = document.createElement('div');
        card.className = 'hero-card' + (owner ? ' taken' : '') + (mine && mine.heroId === hid ? ' selected' : '');
        card.innerHTML = `
          <div class="hc-top">
            <div class="hc-portrait" style="background:${H.color}"></div>
            <div>
              <div class="hc-name">${L(H.name)}</div>
              <div class="hc-title">${L(H.title)} · ${L(H.bio).slice(0, 46)}${L(H.bio).length > 46 ? '…' : ''}</div>
            </div>
            ${owner ? `<div class="hc-taken">${owner.name}</div>` : ''}
          </div>
          <div class="hc-stats">
            <span>HP ${H.hp}</span><span>⚔ ${H.dmg}</span><span>🛡 ${H.armor}</span>
            <span>${H.primary === 'str' ? 'Сила' : H.primary === 'agi' ? 'Ловкость' : 'Интеллект'}</span>
          </div>
          <div class="hc-abil">${H.abilities.map((a) => `<span title="${L(a.desc)}">${a.slot}: ${L(a.name)}</span>`).join('')}</div>`;
        if (!owner) card.onclick = () => { this.onPick && this.onPick(hid); };
        col.appendChild(card);
      }
      wrap.appendChild(col);
    }
    $('btn-random').onclick = () => this.onRandom && this.onRandom();
  }

  // ------------------------------------------------------------------ lobby
  renderLobby(room) {
    this.lastLobby = room;
    this.lastLobby = room;
    $('room-code').textContent = room.code || '----';
    const list = $('players-list');
    list.innerHTML = '';
    for (const p of room.players || []) {
      const row = document.createElement('div');
      row.className = 'prow' + (p.connected ? '' : ' off');
      const hero = p.heroId ? L(HEROES[p.heroId].name) : '—';
      row.innerHTML = `<div class="dot"></div><span>${escapeHtml(p.name)}</span>
        ${p.host ? '<span class="tag">HOST</span>' : ''}${p.bot ? '<span class="tag" style="background:#8a7a52;color:#1a140f">AI</span>' : ''}
        <span class="hero-mini">${hero}</span>`;
      list.appendChild(row);
    }
    const o = this.onlineUrl();
    $('share-hint').innerHTML = `${t('shareHint')}<br><b style="color:#e8c060">${o}</b>`;
    const isHost = room.hostId === room.youId;
    $('host-controls').style.display = isHost ? '' : 'none';
    $('btn-start').disabled = !isHost;
    $('btn-start').textContent = t('startGame');
    if (room.settings) $('difficulty').value = room.settings.difficulty || 'normal';
  }

  onlineUrl() {
    const u = new URL(window.location.href);
    u.search = '';
    if (this.lastLobby && this.lastLobby.code) u.searchParams.set('room', this.lastLobby.code);
    return u.toString();
  }

  // ------------------------------------------------------------------- shop
  renderShop(you) {
    this.lastShopState = you;
    if (!you) return;
    const gold = you.gold | 0;
    const lumber = you.lumber | 0;
    const items = you.items || [];
    const free = items.filter((i) => !i).length;

    $('shop-status').innerHTML =
      `<span><b>${gold}</b> ◈</span><span><b>${lumber}</b> ❖</span><span>${t('slots')}: <b>${6 - free}</b>/6</span>`;

    const sig = JSON.stringify([gold, lumber, free, items.map((i) => (i ? i.id + (i.charges || 1) : ''))]);
    if (sig === this.lastShopSig) return;
    this.lastShopSig = sig;

    const grid = $('shop-grid');
    grid.innerHTML = '';
    for (const id of SHOP_ORDER) {
      const it = ITEMS[id];
      const hasCharges = items.some((i) => i && i.id === id && (i.charges || 1) < 5);
      const reasons = [];
      if (gold < it.price) reasons.push(t('needGold'));
      if ((it.lumber || 0) > lumber) reasons.push(t('needLumber'));
      if (!free && !(it.consumable && hasCharges)) reasons.push(t('noSlot'));

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'item-card' + (reasons.length ? ' cant' : '');
      card.innerHTML = `
        <div class="item-icon">${ITEM_GLYPH[it.icon] || '◈'}</div>
        <div style="min-width:0">
          <div class="item-name">${escapeHtml(L(it.name))}</div>
          <div class="item-desc">${escapeHtml(L(it.desc))}</div>
          <div class="item-price">${it.price} ◈${it.lumber ? ` · ${it.lumber} ❖` : ''}</div>
        </div>
        ${reasons.length ? `<span class="item-tag">${escapeHtml(reasons[0])}</span>` : ''}`;
      // every card reacts: if it cannot be bought the click explains why
      card.onclick = () => {
        if (reasons.length) { this.toast(reasons[0]); return; }
        card.classList.add('bought');
        setTimeout(() => card.classList.remove('bought'), 360);
        this.onBuy && this.onBuy(id);
      };
      grid.appendChild(card);
    }
  }

  // -------------------------------------------------------------------- HUD
  updateHud(state, you, isHost) {
    if (!state || !you) return;
    this.lastHud = [state, you];
    const H = you.heroId ? HEROES[you.heroId] : null;
    $('round-num').textContent = state.round || 1;
    const wt = $('wave-title');
    if (state.phase === 'prep' && state.nextWave) {
      wt.innerHTML = `${t('nextWaveShort')} <b>${escapeHtml(L(state.nextWave))}</b>`;
    } else if (state.waveName) {
      wt.innerHTML = `<b>${escapeHtml(L(state.waveName))}</b>${state.waveNote ? ' · ' + escapeHtml(L(state.waveNote)) : ''}`;
    } else {
      wt.textContent = '';
    }
    $('waves-left').textContent = state.left ?? 0;
    const phaseNames = { prep: t('phasePrep'), wave: t('phaseWave'), select: t('phaseSelect'), victory: t('phaseVictory'), defeat: t('phaseDefeat') };
    $('phase-name').textContent = phaseNames[state.phase] || '';
    const left = Math.max(0, (state.phaseEnd || 0) - state.time);
    const total = state.phase === 'prep' ? 24 : state.phase === 'wave' ? 60 : 1;
    $('phase-fill').style.width = `${Math.min(100, (left / total) * 100)}%`;
    const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    $('phase-timer').textContent = `${mm}:${String(ss).padStart(2, '0')}`;

    if (H) {
      $('hero-name').textContent = L(H.name);
      $('hero-initial').textContent = L(H.name).slice(0, 1);
      $('hero-portrait').style.background = H.color;
      $('hero-level').textContent = you.level;
      const hp = you.hero ? you.hero.hp : 0, mhp = you.hero ? you.hero.maxHp : 1;
      const mp = you.hero ? you.hero.mp : 0, mmp = you.hero ? you.hero.maxMp : 1;
      $('hp-fill').style.width = `${Math.max(0, (hp / Math.max(1, mhp)) * 100)}%`;
      $('hp-text').textContent = `${Math.max(0, Math.round(hp))} / ${mhp}`;
      $('mp-fill').style.width = `${Math.max(0, (mp / Math.max(1, mmp)) * 100)}%`;
      $('mp-text').textContent = `${Math.round(mp)} / ${mmp}`;
      const xpPct = Math.min(100, (you.xp / Math.max(1, you.xpNext)) * 100);
      $('xp-fill').style.width = `${xpPct}%`;
      if (you.stats) {
        $('stat-dmg').textContent = you.stats.dmg;
        $('stat-armor').textContent = you.stats.armor;
        $('stat-str').textContent = you.stats.str;
        $('stat-agi').textContent = you.stats.agi;
        $('stat-int').textContent = you.stats.int;
      }
    }
    const banner = $('dead-banner');
    if (you.dead && (state.phase === 'prep' || state.phase === 'wave')) {
      banner.classList.remove('hidden');
      banner.innerHTML = `${t('spectating')}<small>${t('respawnIn', { s: you.respawnIn })}</small>`;
    } else {
      banner.classList.add('hidden');
    }
    $('gold').textContent = you.gold;
    $('lumber').textContent = you.lumber;

    this.renderAbilities(H, you);
    this.renderInventory(you);
    // keep the last known shop state so the panel is filled the instant it opens
    this.lastShopState = you;
    if (!$('ov-shop').classList.contains('hidden')) this.renderShop(you);
  }

  renderAbilities(H, you) {
    if (!H) return;
    const sig = JSON.stringify([you.abilityLevels, you.skillPoints, HEROES[you.heroId]?.name]);
    const wrap = $('abilities');
    if (sig !== this.lastAbilitySig) {
      this.lastAbilitySig = sig;
      wrap.innerHTML = '';
      H.abilities.forEach((ab, i) => {
        const el = document.createElement('div');
        el.className = 'ability' + (ab.passive ? ' passive' : '');
        el.dataset.slot = i;
        el.innerHTML = `<span class="key">${ab.slot}</span><span class="glyph">${ABILITY_GLYPH[ab.slot] || '✦'}</span>
          <span class="lvl">${you.abilityLevels[i]}/3</span>`;
        el.title = `${L(ab.name)} — ${L(ab.desc)}`;
        if (!ab.passive) el.onclick = () => this.onCast && this.onCast(i);
        wrap.appendChild(el);
      });
    }
    // cooldown + learn buttons
    H.abilities.forEach((ab, i) => {
      const el = wrap.children[i];
      if (!el) return;
      const cd = you.cds ? you.cds[i] : 0;
      let cdEl = el.querySelector('.cd');
      if (cd > 0.05) {
        if (!cdEl) { cdEl = document.createElement('div'); cdEl.className = 'cd'; el.appendChild(cdEl); }
        cdEl.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1);
      } else if (cdEl) cdEl.remove();
      el.classList.toggle('locked', you.abilityLevels[i] < 1);
      let plus = el.querySelector('.plus');
      const canLearn = you.skillPoints > 0 && you.abilityLevels[i] < MAX_ABILITY_LEVEL;
      if (canLearn && !plus) {
        plus = document.createElement('div');
        plus.className = 'plus';
        plus.textContent = '+';
        plus.onclick = (e) => { e.stopPropagation(); this.onUpgrade && this.onUpgrade(i); };
        el.appendChild(plus);
      } else if (!canLearn && plus) plus.remove();
    });
  }

  renderInventory(you) {
    this.currentYou = you;
    const wrap = $('inventory');
    if (!this._invInit) {
      wrap.innerHTML = '';
      for (let i = 0; i < 6; i++) {
        const s = document.createElement('div');
        s.className = 'slot';
        s.dataset.slot = i;
        s.innerHTML = `<span class="k">${i + 1}</span>`;
        s.onclick = () => {
          const cur = this.currentYou;
          const item = cur && cur.items && cur.items[i];
          if (item && ITEMS[item.id] && ITEMS[item.id].use) this.onUse && this.onUse(i);
        };
        s.oncontextmenu = (e) => { e.preventDefault(); this.onSell && this.onSell(i); };
        wrap.appendChild(s);
      }
      this._invInit = true;
    }
    for (let i = 0; i < 6; i++) {
      const el = wrap.children[i];
      const item = you.items && you.items[i];
      const it = item && ITEMS[item.id];
      el.className = 'slot' + (it ? '' : ' empty');
      el.innerHTML = `<span class="k">${i + 1}</span>` + (it ? `<span>${ITEM_GLYPH[it.icon] || '◈'}</span>` : '');
      if (it && item.charges > 1) el.innerHTML += `<span class="cnt">${item.charges}</span>`;
      el.title = it ? `${L(it.name)} — ${L(it.desc)}` : '';
    }
  }

  // ------------------------------------------------------------------- feed
  addFeed(text, cls = '') {
    const feed = $('feed');
    const el = document.createElement('div');
    el.className = 'entry ' + cls;
    el.innerHTML = text;
    feed.appendChild(el);
    while (feed.children.length > 7) feed.removeChild(feed.firstChild);
    setTimeout(() => el.remove(), 9000);
  }

  addChat(who, text) {
    const log = $('chat-log');
    const el = document.createElement('div');
    el.innerHTML = `<b>${escapeHtml(who)}:</b> ${escapeHtml(text)}`;
    log.appendChild(el);
    while (log.children.length > 8) log.removeChild(log.firstChild);
  }

  // ---------------------------------------------------------------- labels
  syncLabels(world, state, youId, dt) {
    const seen = new Set();
    for (const u of state.units) {
      const isHero = u.k === 'h';
      const isBoss = u.k === 'b';
      if (!isHero && !isBoss) {
        // creeps: only show a health bar once damaged
        if (u.hp >= u.mhp) continue;
      }
      if (isHero && u.dead) continue;
      seen.add(u.i);
      let el = this.labels.get(u.i);
      if (!el) {
        el = document.createElement('div');
        el.className = 'ulabel' + (isHero ? ' hero' : isBoss ? ' boss' : '');
        el.innerHTML = `<div class="nm"></div><div class="hpb"><i></i></div>`;
        this.labelLayer.appendChild(el);
        this.labels.set(u.i, el);
      }
      const cam = world.camTarget;
      const far = cam && Math.hypot(u.x - cam.x, u.z - cam.z) > 62;
      const p = far ? { visible: false } : world.projectToScreen(u.x, u.z, isBoss ? 5.2 : isHero ? 3.6 : 2.4);
      if (!p.visible) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      const frac = Math.max(0, Math.min(1, u.hp / Math.max(1, u.mhp)));
      el.querySelector('.hpb i').style.width = `${frac * 100}%`;
      el.querySelector('.hpb i').style.background = u.k === 'h' ? (frac > 0.5 ? '#5fbf5f' : frac > 0.25 ? '#d0a040' : '#c0392b') : (isBoss ? '#e05030' : '#c05050');
      const nm = el.querySelector('.nm');
      if (isHero) {
        const p2 = state.score?.find((s) => s.id === u.o);
        nm.textContent = `${p2 ? p2.name : ''}${u.o === youId ? ' ★' : ''}`;
      } else if (isBoss) {
        const def = BOSSES[u.def];
        nm.textContent = def ? L(def.name) : '';
      } else {
        nm.textContent = '';
      }
    }
    for (const [id, el] of this.labels) {
      if (!seen.has(id)) { el.remove(); this.labels.delete(id); }
    }
  }

  damageNumber(world, x, z, amount, cls) {
    const p = world.projectToScreen(x, z, 2.4 + Math.random());
    if (!p.visible) return;
    const el = document.createElement('div');
    el.className = 'ulabel';
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.innerHTML = `<div class="dmg ${cls}">${amount}</div>`;
    this.labelLayer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  // -------------------------------------------------------------- scoreboard
  renderScore(state, youId) {
    const body = $('score-body');
    if (!body) return;
    const rows = (state.score || []).slice().sort((a, b) => b.dmg - a.dmg);
    body.innerHTML = rows.map((r, i) => `<tr class="${r.id === youId ? 'me' : ''}">
      <td>${i + 1}</td><td>${escapeHtml(r.name)}${r.bot ? ' (AI)' : ''}</td>
      <td>${r.heroId ? L(HEROES[r.heroId].name) : '—'}</td><td>${r.level}</td>
      <td>${r.kills}</td><td>${r.deaths}</td><td>${r.dmg}</td><td>${r.gold}</td></tr>`).join('');
  }

  renderEnd(won, state, youId) {
    this.showOverlay('ov-end');
    $('end-title').textContent = won ? t('victory') : t('defeat');
    $('end-title').className = won ? 'win' : 'lose';
    const info = won ? (getLang() === 'ru' ? 'Все 20 раундов пройдены!' : 'All 20 rounds cleared!') : (getLang() === 'ru' ? 'Все герои погибли одновременно' : 'Every hero died at the same time');
    $('end-sub').textContent = info;
    const rows = (state.score || []).slice().sort((a, b) => b.dmg - a.dmg);
    $('end-body').innerHTML = rows.map((r, i) => `<tr class="${r.id === youId ? 'me' : ''}">
      <td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td>${r.heroId ? L(HEROES[r.heroId].name) : '—'}</td>
      <td>${r.level}</td><td>${r.kills}</td><td>${r.dmg}</td></tr>`).join('');
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

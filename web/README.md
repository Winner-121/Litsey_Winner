# Жизнь на арене — Web Edition

A browser-playable, 6-player co-op port of the Warcraft III custom map
**«Жизнь на арене» v2.7f** (*Life in Arena*) — the arena survival map from
`Life_v2.7f.w3x` that ships in this repository.

![the arena](docs/overview.png)

Six friends (up to eight) pick a hero from the Warrior / Rogue / Mage taverns,
hold a sand arena against twenty waves of jungle creeps, bosses and mega-bosses,
and spend gold and lumber on gear between waves. Everything runs in a browser —
Windows, macOS, Linux, even a phone — with no game install, so a Mac friend can
join the same match as everyone else.

---

## Quick start (host)

```bash
cd web
npm install          # installs three.js + ws, vendors three into public/vendor
npm start            # http://localhost:8080
```

Open <http://localhost:8080>, type a name, press **Тренировка с ботами**
(practice with 5 bots) to try it alone, or **Создать игру** to open a lobby.

## Play with 5 friends

The host machine runs the game server; everybody else only needs a browser.

1. **Same Wi-Fi / LAN** — find your LAN IP (`ipconfig` / `ifconfig` / `ip addr`),
   then everyone opens `http://<your-ip>:8080`.
2. **Over the internet, quick way** — expose the local port with a tunnel:
   ```bash
   # cloudflared (free, no account)
   cloudflared tunnel --url http://localhost:8080
   # …or ngrok
   ngrok http 8080
   ```
   Share the generated `https://…` URL. (The tunnel must pass WebSocket traffic;
   both of the above do.)
3. **On a public server** — anything that runs Node 18+ with WebSockets works:

   ```bash
   docker build -t life-arena .
   docker run -p 8080:8080 life-arena
   ```

   Free/cheap options that support WebSockets: Render (Web Service), Fly.io,
   Railway, a small VPS. Do **not** deploy to a serverless/edge host — the game
   needs a long-lived process and sticky in-memory rooms.

In the lobby, share the room code (or press **Копировать** and send the whole
invite link `…/?room=CODE`). The host sets difficulty and can top the party up
with AI bots. Late joiners drop into an ongoing match with a fresh hero.

---

## How to play

| Input | Action |
|---|---|
| **Hold left mouse** | walk toward the cursor (arrow keys also work) |
| **Q / W / E** | hero abilities (aimed at the cursor) |
| **Right mouse** | ability `W` |
| **1 – 6** | use inventory item |
| **B** | shop (open any time) |
| **Tab** | scoreboard · **Enter** chat · **wheel** zoom |
| right-click an item slot | sell it (50 % back) |

* **20 rounds, 20 different fights.** Every round is its own enemy host with a
  name, a direction it enters from and a trick to it — «Паучье гнездо» swarms
  from the east, «Каменные големы» are slow and armoured, «Волчья стая» is
  faster than you, «Тролльский шаман» brings healers. The name and a one-line
  tactical hint are announced before the wave and stay in the top bar.
  Rounds 5 / 10 / 15 / 20 are bosses (necromancer, mega-satyr, serpent queen,
  doom guard).
* **Gold** comes from kills, **lumber** from bosses and from clearing a round.
* **The shop is always open** — press `B` mid-fight if you like. Unaffordable
  cards stay clickable and tell you exactly what is missing (gold, lumber or a
  free slot), so nothing fails silently. Right-click an inventory slot to sell.
* **Levels** grant skill points: press the small **+** on an ability to rank it
  up (3 ranks each).
* **Death** is temporary — you respawn at the fountain and spectate an ally
  meanwhile. If *every* hero is dead at the same moment, the run ends
  («ВСЕ ГЛАДИАТОРЫ УБИТЫ», as in the map).
* Creeps cannot enter the fountain safe zone, so you can always regroup.

Heroes shipped: Минотавр, Паладин, Рыцарь, Берсеркер (Warriors);
Лучница, Охотница, Мастер Теней, Пират (Rogues);
Повелитель Огня, Владыка Молний, Повелитель Времени, Древняя Жрица (Mages).
The full roster extracted from the map (43 hero units, 35 bosses, 300+ items)
is in `data/mapdata.json`.

---

## What is ported, and what is new

**Taken from the map data** (`tools/extract_map.py` → `data/mapdata.json`):

* hero names, titles and flavour text (Russian, from the object-data dumps);
* creep & boss roster with their base HP / armour / speed / bounty numbers;
* the economy rules (gold per kill, lumber from bosses and per round);
* item names and descriptions, tavern split, 20-round survival structure,
  boss/mega-boss/final-boss pacing, defeat condition.

**Re-implemented** (the Warcraft III engine and its 4 278-line obfuscated JASS
cannot run in a browser): the simulation itself — movement, auto-attacks,
damage/armour formula, 12 hand-built heroes with 36 abilities, wave scaling,
shop, XP curve, AI bots, networking.

**Art.** Everything is procedural geometry shaded with PBR materials: a sand
arena inside stone tiers with a 320-strong crowd, torch-lit walls, four gates, a
winged fountain that doubles as the respawn point, market stalls, and twelve
distinct heroes built from tapered limbs, pauldrons, helmets, crests, capes and
per-class weapons. Smooth shading, real shadow mapping, sun + hemisphere + rim +
camera fill lights and ACES tone mapping. `npm run preview` rasterises the scene
in software to `docs/*.png` — that is how these screenshots (and the art itself)
were reviewed without a browser.

**Not used:** Blizzard's art. BLP textures and MDX models are copyrighted, so all
units and scenery here are procedural three.js geometry and the map's terrain is
not redistributed — the arena is an original layout inspired by the map.

---

## Architecture

```
web/
├─ server/index.js    HTTP + WebSocket server, rooms, lobby, protocol
├─ server/game.js     authoritative simulation (30 Hz), AI bots, snapshots
├─ shared/config.js   content: heroes, abilities, creeps, bosses, items, waves
├─ public/            client (vanilla ES modules + three.js, no build step)
│   ├─ js/scene.js    procedural 3D world, units, effects, camera
│   ├─ js/ui.js       HUD, taverns, shop, scoreboards, floating labels
│   ├─ js/main.js     networking, input, client-side prediction
│   └─ js/i18n.js     Russian / English
├─ tools/simulate.js  headless balance simulator (bots play a full run)
├─ tools/render-preview.mjs  software rasteriser: renders the real scene to PNG
├─ tools/extract_map.py  pulls the data above out of the unpacked .w3x
└─ data/mapdata.json  extracted map data (provenance)
```

Server is authoritative: it simulates at 30 Hz and sends 20 Hz snapshots
(units, projectiles, effects, private player state). The client predicts its own
movement and reconciles with the server, interpolates everything else, and
renders floating health bars, damage numbers and spell VFX.

## Development

```bash
npm run preview           # software-render the scene to docs/*.png (no GPU needed)
npm run sim 6 normal 42   # headless: 6 bots, normal difficulty, seed 42
npm test                  # client smoke test in jsdom (no browser needed)
npm run mapdata           # re-extract data/mapdata.json from ../Life_v2.7f
npx eslint server shared public/js test
```

`npm test` boots the real client — index.html, HUD, taverns, shop, scoreboard,
chat, the three.js scene and the frame loop — inside jsdom with a stubbed WebGL
renderer, then drives it with synthetic server messages. Since there is no
browser in CI, it is the fastest way to catch broken DOM ids, changed protocol
fields or renderer API mistakes.

The simulator prints per-round clear times, wave HP and group DPS, which is how
the difficulty curve was tuned. Bots (no kiting, no potions) typically reach
round 10–14 on *normal*; coordinated humans are expected to clear 20.

Difficulty can be changed in the lobby, or in `shared/config.js` (`DIFFICULTY`).
Room/party size is 1–8 (`MAX_PLAYERS`).

## Legal

Fan project made for a private group of friends. The original map is the work of
its author («ЦеЗарЬ», life-in-arena.uCoz.ru); Warcraft III and its assets belong
to Blizzard Entertainment. No Blizzard assets are bundled or served here. Don't
sell it, and keep the map credit intact.

# Litsey_Winner

Warcraft III custom map archive + a browser port of it.

| Path | What it is |
|---|---|
| `Life_v2.7f.zip` | the original upload: **«Жизнь на арене» v2.7f** (*Life in Arena*), a Russian arena-survival map |
| `Life_v2.7f/` | the unpacked `.w3x` contents (file names were lost in unpacking, extensions kept) |
| `web/` | **playable web port** — 6-player co-op arena survival in the browser, no WC3 install needed (screenshots in `web/docs/`) |

## Play it

```bash
cd web
npm install
npm start          # -> http://localhost:8080
```

Press **Тренировка с ботами** for a solo game with bots, or **Создать игру** to
open a lobby and invite friends with the room code / link. Full instructions
(LAN play, tunnels, Docker, Render), controls and a fidelity breakdown are in
[`web/README.md`](web/README.md).

![the arena](web/docs/overview.png)

The port keeps the map's content — 43 extracted hero units, creep and boss
roster with their real HP/bounty numbers, the gold-from-kills and
lumber-from-bosses economy, tavern split and the 20-round boss pacing — while
re-implementing the rules in JavaScript with original procedural 3-D art (no
Blizzard assets are redistributed). `web/tools/extract_map.py` documents exactly
what was read out of the `.w3x` and writes `web/data/mapdata.json`.

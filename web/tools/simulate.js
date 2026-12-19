// Headless balance / smoke test: runs a full 20-round game with bots.
// Usage: node tools/simulate.js [players=6] [difficulty=normal] [seed]
import { Game } from '../server/game.js';
import { HEROES, ROUNDS, TICK, DIFFICULTY } from '../shared/config.js';

const players = Number(process.argv[2] || 6);
const difficulty = process.argv[3] || 'normal';
const seed = Number(process.argv[4] || 12345);

// simple deterministic RNG
let s = seed >>> 0;
Math.random = () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 4294967296;
};

const game = new Game({ difficulty });
const heroIds = Object.keys(HEROES);
for (let i = 0; i < players; i++) {
  const id = 'p' + i;
  game.addPlayer(id, 'Bot' + i, true);
  game.setHero(id, heroIds[(i * 3 + 1) % heroIds.length]);
}
game.beginSelect();
const g0 = game;
g0.startRun();

let roundStart = 0;
let lastRound = game.round;
let lastPhase = game.phase;
let maxRound = 0;
const roundStats = [];
let t = 0;
let lastHp = 0;
const MAX_TIME = 60 * 40; // 40 simulated minutes

while (t < MAX_TIME) {
  game.tick(TICK);
  t += TICK;
  // discard events to avoid memory growth
  game.events.length = 0;
  if (game.phase !== lastPhase) {
    if (game.phase === 'wave') { roundStart = t; lastHp = game.roundHp; }
    if ((lastPhase === 'wave') && (game.phase === 'prep' || game.phase === 'victory')) {
      roundStats.push({ round: game.round - (game.phase === 'prep' ? 1 : 0), dur: +(t - roundStart).toFixed(1), hp: Math.round(lastHp), dps: Math.round(game.roundDamage / Math.max(1, t - roundStart)) });
    }
    if (game.phase === 'defeat' || game.phase === 'victory') {
      console.log(`\n=== ${game.phase.toUpperCase()} at round ${game.round}, t=${(t / 60).toFixed(1)} min ===`);
      break;
    }
    lastPhase = game.phase;
  }
  maxRound = Math.max(maxRound, game.round);
}

console.log(`players=${players} difficulty=${difficulty} seed=${seed} hpMul=${DIFFICULTY[difficulty].hp}`);
console.log('round | clear(s) | waveHP  | groupDPS');
for (const r of roundStats) {
  console.log(`${String(r.round).padStart(5)} | ${String(r.dur).padStart(8)} | ${String(r.hp).padStart(7)} | ${String(r.dps).padStart(6)}`);
}
const lvls = [...game.players.values()].map((p) => p.level).join(',');
console.log('levels:', lvls);
console.log('gold:', [...game.players.values()].map((p) => p.gold).join(','));
console.log('kills:', [...game.players.values()].map((p) => p.kills).join(','));
console.log('deaths:', [...game.players.values()].map((p) => p.deaths).join(','));
console.log('dmg:', [...game.players.values()].map((p) => Math.round(p.dmgDone)).join(','));
console.log('final phase:', game.phase, 'round', game.round, 'of', ROUNDS);

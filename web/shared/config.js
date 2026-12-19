// Life in Arena — Web Edition
// Game content derived from "Жизнь на арене v2.7f" (Life_v2.7f.w3x):
// hero names, creep roster and base stats were extracted from the map's
// object data / SLK tables (see tools/extract_map.py + data/mapdata.json).

export const TICK = 1 / 30;
export const SNAPSHOT_HZ = 20;
export const MAX_PLAYERS = 8;

export const ARENA = {
  half: 50,              // arena spans -50..50 on x and z
  fountain: { x: 0, z: 42, r: 8 },
  shopRadius: 11,
  spawnZones: [
    { x: -38, z: -38 }, { x: 38, z: -38 },
    { x: -40, z: 0 }, { x: 40, z: 0 },
    { x: 0, z: -42 },
  ],
};

export const ROUNDS = 20;
export const PREP_TIME = 24;       // seconds between rounds
export const FIRST_PREP = 28;

export const XP_TABLE = [0, 90, 210, 370, 580, 850, 1200, 1650, 2250, 3000, 3900];
export const MAX_LEVEL = 10;
export const MAX_ABILITY_LEVEL = 3;

// ---------------------------------------------------------------------------
// CREEPS (names + HP/armor/bounty come from the map's unit tables)
// ---------------------------------------------------------------------------
export const CREEPS = {
  spider:      { name: { ru: 'Слабый паук', en: 'Weak Spider' }, hp: 70, dmg: 7, armor: 0, speed: 5.4, range: 2.0, interval: 1.4, bounty: 4, xp: 14, radius: 0.9, shape: 'spider', color: '#7c5a3a' },
  strongSpider:{ name: { ru: 'Сильный паук', en: 'Strong Spider' }, hp: 220, dmg: 13, armor: 1, speed: 5.6, range: 2.0, interval: 1.35, bounty: 6, xp: 24, radius: 1.05, shape: 'spider', color: '#5d3f28' },
  spiderWarrior:{ name: { ru: 'Паук-воин', en: 'Spider Warrior' }, hp: 550, dmg: 24, armor: 3, speed: 5.4, range: 2.2, interval: 1.5, bounty: 10, xp: 40, radius: 1.25, shape: 'spider', color: '#3f2a1c' },
  quillboar:   { name: { ru: 'Заводной гоблин', en: 'Clockwork Goblin' }, hp: 125, dmg: 9, armor: 1, speed: 6.0, range: 2.0, interval: 1.25, bounty: 5, xp: 16, radius: 0.95, shape: 'boar', color: '#b06c2a' },
  centaur:     { name: { ru: 'Кентавр-воин', en: 'Centaur Warrior' }, hp: 220, dmg: 15, armor: 1, speed: 6.4, range: 2.4, interval: 1.4, bounty: 7, xp: 26, radius: 1.15, shape: 'centaur', color: '#8a6a49' },
  troll:       { name: { ru: 'Тёмный тролль', en: 'Dark Troll' }, hp: 400, dmg: 22, armor: 2, speed: 5.6, range: 2.4, interval: 1.5, bounty: 9, xp: 34, radius: 1.1, shape: 'troll', color: '#4a7a5a' },
  trollHealer: { name: { ru: 'Тролль-лекарь', en: 'Troll Healer' }, hp: 300, dmg: 12, armor: 1, speed: 5.6, range: 11, interval: 2.2, bounty: 11, xp: 36, radius: 1.05, shape: 'troll', color: '#3d6f88', healer: { amount: 40, radius: 14, every: 4 } },
  skeleton:    { name: { ru: 'Скелет-воин', en: 'Skeleton Warrior' }, hp: 275, dmg: 18, armor: 2, speed: 5.8, range: 2.2, interval: 1.35, bounty: 7, xp: 26, radius: 1.0, shape: 'skeleton', color: '#cfcfc0' },
  archer:      { name: { ru: 'Скелет-лучник', en: 'Skeleton Archer' }, hp: 210, dmg: 16, armor: 0, speed: 5.6, range: 12, interval: 1.9, bounty: 7, xp: 24, radius: 0.95, shape: 'skeleton', color: '#e0dfc8' },
  murloc:      { name: { ru: 'Морлок', en: 'Murloc' }, hp: 475, dmg: 24, armor: 2, speed: 5.8, range: 2.2, interval: 1.4, bounty: 9, xp: 32, radius: 1.0, shape: 'murloc', color: '#4f8f7a' },
  wolf:        { name: { ru: 'Белый волк', en: 'White Wolf' }, hp: 950, dmg: 34, armor: 3, speed: 8.4, range: 2.2, interval: 1.3, bounty: 14, xp: 52, radius: 1.15, shape: 'wolf', color: '#dfe6ee' },
  golem:       { name: { ru: 'Каменный голем', en: 'Stone Golem' }, hp: 1600, dmg: 48, armor: 10, speed: 4.8, range: 2.8, interval: 1.9, bounty: 20, xp: 70, radius: 1.5, shape: 'golem', color: '#8d8d96' },
  satyr:       { name: { ru: 'Адский сатир', en: 'Hell Satyr' }, hp: 1400, dmg: 52, armor: 8, speed: 6.2, range: 2.6, interval: 1.5, bounty: 22, xp: 74, radius: 1.25, shape: 'satyr', color: '#8a3a3a' },
  ghoul:       { name: { ru: 'Скелет ужаса', en: 'Dread Skeleton' }, hp: 1500, dmg: 46, armor: 4, speed: 6.0, range: 2.4, interval: 1.4, bounty: 18, xp: 64, radius: 1.15, shape: 'skeleton', color: '#b9b2a0' },
  dragonid:    { name: { ru: 'Молодой драконид', en: 'Young Dragonkin' }, hp: 900, dmg: 40, armor: 4, speed: 6.0, range: 12, interval: 2.0, bounty: 16, xp: 58, radius: 1.2, shape: 'dragon', color: '#6b8f3a' },
  crab:        { name: { ru: 'Хвататель', en: 'Grabber' }, hp: 2200, dmg: 60, armor: 14, speed: 5.0, range: 2.6, interval: 1.7, bounty: 26, xp: 90, radius: 1.4, shape: 'crab', color: '#a05a2c' },
};

// Bosses: sturdy, with a telegraphed slam and adds at half health.
export const BOSSES = {
  necromancer: { name: { ru: 'Некромант', en: 'Necromancer' }, hp: 5000, dmg: 42, armor: 6, speed: 4.6, range: 12, interval: 1.8, bounty: 320, lumber: 3, xp: 320, radius: 1.8, shape: 'necromancer', color: '#6a3fa0', boss: { slam: { every: 7, radius: 6.5, dmg: 55, stun: 0.6, kind: 'nova' }, summon: { every: 12, unit: 'skeleton', count: 3 } } },
  brewmaster:  { name: { ru: 'Пивовар', en: 'Brewmaster' }, hp: 7000, dmg: 50, armor: 8, speed: 5.2, range: 2.8, interval: 1.5, bounty: 360, lumber: 3, xp: 360, radius: 1.9, shape: 'brewmaster', color: '#b58a2a', boss: { slam: { every: 6.5, radius: 7, dmg: 62, stun: 0.7, kind: 'quake' }, summon: { every: 14, unit: 'quillboar', count: 4 } } },
  beastmaster: { name: { ru: 'Повелитель Зверей', en: 'Beastmaster' }, hp: 8500, dmg: 56, armor: 9, speed: 6.0, range: 2.8, interval: 1.4, bounty: 400, lumber: 4, xp: 420, radius: 1.9, shape: 'beastmaster', color: '#7a4f2a', boss: { slam: { every: 6.5, radius: 6.5, dmg: 70, stun: 0.6, kind: 'quake' }, summon: { every: 10, unit: 'wolf', count: 2 } } },
  bloodWeaver: { name: { ru: 'Сотворённый из Крови', en: 'Bloodwoven' }, hp: 11000, dmg: 66, armor: 10, speed: 5.0, range: 2.8, interval: 1.5, bounty: 460, lumber: 4, xp: 480, radius: 2.0, shape: 'blood', color: '#a02030', boss: { slam: { every: 6.5, radius: 7.5, dmg: 80, stun: 0.7, kind: 'blood' }, summon: { every: 11, unit: 'ghoul', count: 2 } } },
  snakeQueen:  { name: { ru: 'Королева Змей', en: 'Serpent Queen' }, hp: 13000, dmg: 74, armor: 10, speed: 5.2, range: 13, interval: 1.7, bounty: 520, lumber: 5, xp: 540, radius: 2.0, shape: 'snake', color: '#2f7f5f', boss: { slam: { every: 6, radius: 7, dmg: 85, stun: 0.7, kind: 'poison' }, summon: { every: 10, unit: 'murloc', count: 3 } } },
  doomGuard:   { name: { ru: 'Дум-защитник', en: 'Doom Guard' }, hp: 20000, dmg: 96, armor: 14, speed: 5.4, range: 3.0, interval: 1.5, bounty: 800, lumber: 8, xp: 900, radius: 2.3, shape: 'doom', color: '#b03020', boss: { slam: { every: 5.5, radius: 8, dmg: 110, stun: 0.8, kind: 'inferno' }, summon: { every: 9, unit: 'satyr', count: 3 } } },
  megaSatyr:   { name: { ru: 'Мега-Босс: Адский сатир', en: 'Mega-Boss: Hell Satyr' }, hp: 14000, dmg: 80, armor: 12, speed: 6.0, range: 2.8, interval: 1.4, bounty: 600, lumber: 6, xp: 620, radius: 2.2, shape: 'satyr', color: '#d04040', boss: { slam: { every: 6, radius: 7.5, dmg: 95, stun: 0.7, kind: 'inferno' }, summon: { every: 10, unit: 'ghoul', count: 3 } } },
};

// ---------------------------------------------------------------------------
// WAVES — every round is its own encounter: a named enemy host that enters from
// a specific side of the arena, with its own creep mix and unit modifiers.
// Anniversary pacing follows the map: bosses on 5 / 10 / 15 / 20.
//
//   from:  'north' | 'east' | 'west' | 'south' | 'corners' | 'ring'
//   mods:  { hp, dmg, speed, armor, interval, bounty }  (multipliers / additions)
// ---------------------------------------------------------------------------
export const WAVE_TABLE = [
  {
    name: { ru: 'Паучье гнездо', en: 'Spider Nest' },
    note: { ru: 'мелкие и быстрые, с востока', en: 'small and fast, from the east' },
    from: 'east',
    creeps: [['spider', 9], ['strongSpider', 2]],
  },
  {
    name: { ru: 'Гоблинский сброд', en: 'Goblin Rabble' },
    note: { ru: 'взрывные заводные гоблины, с запада', en: 'explosive clockwork goblins, from the west' },
    from: 'west',
    creeps: [['quillboar', 10], ['spider', 4]],
    mods: { speed: 1.1 },
  },
  {
    name: { ru: 'Кентавры', en: 'Centaur Raiders' },
    note: { ru: 'быстрый налёт с двух сторон', en: 'fast raiders from two sides' },
    from: 'corners',
    creeps: [['centaur', 8], ['strongSpider', 3]],
    mods: { speed: 1.2 },
  },
  {
    name: { ru: 'Тролли-охотники', en: 'Troll Hunters' },
    note: { ru: 'много стрелков', en: 'heavy ranged fire' },
    from: 'east',
    creeps: [['troll', 4], ['archer', 6], ['skeleton', 3]],
    mods: { interval: 0.9 },
  },
  {
    name: { ru: 'Некромант', en: 'The Necromancer' },
    note: { ru: 'БОСС: поднимает скелетов', en: 'BOSS: raises skeletons' },
    boss: 'necromancer',
    from: 'ring',
    creeps: [['skeleton', 3]],
  },
  {
    name: { ru: 'Мурлоки', en: 'Murloc Tide' },
    note: { ru: 'толпа со всех сторон', en: 'a swarm from every side' },
    from: 'ring',
    creeps: [['murloc', 9], ['centaur', 3]],
    mods: { hp: 0.9, speed: 1.05 },
  },
  {
    name: { ru: 'Пауки-воины', en: 'Spider Warriors' },
    note: { ru: 'бронированные, с юга', en: 'armoured, from the south' },
    from: 'south',
    creeps: [['spiderWarrior', 5], ['archer', 4]],
    mods: { armor: 4 },
  },
  {
    name: { ru: 'Поганище', en: 'The Dread Host' },
    note: { ru: 'лекари держат строй', en: 'healers keep the line alive' },
    from: 'north',
    creeps: [['ghoul', 4], ['trollHealer', 2], ['skeleton', 5]],
  },
  {
    name: { ru: 'Сатиры', en: 'Hell Satyrs' },
    note: { ru: 'быстрый фланговый удар', en: 'fast flanking strike' },
    from: 'corners',
    creeps: [['satyr', 4], ['wolf', 3], ['troll', 3]],
    mods: { speed: 1.15 },
  },
  {
    name: { ru: 'Мега-Босс: Адский сатир', en: 'Mega-Boss: Hell Satyr' },
    note: { ru: 'БОСС: не подходите вплотную', en: 'BOSS: do not stack up' },
    boss: 'megaSatyr',
    from: 'ring',
    creeps: [['satyr', 2], ['ghoul', 2]],
  },
  {
    name: { ru: 'Тролльский шаман', en: 'Troll Shaman' },
    note: { ru: 'лечение и стрелы, с запада', en: 'healing and arrows, from the west' },
    from: 'west',
    creeps: [['troll', 5], ['trollHealer', 3], ['archer', 5]],
    mods: { hp: 1.1 },
  },
  {
    name: { ru: 'Каменные големы', en: 'Stone Golems' },
    note: { ru: 'медленные, но толстые и в броне', en: 'slow, thick and armoured' },
    from: 'north',
    creeps: [['golem', 4], ['crab', 2]],
    mods: { speed: 0.9, armor: 4 },
  },
  {
    name: { ru: 'Волчья стая', en: 'Wolf Pack' },
    note: { ru: 'очень быстрые, не стойте на месте', en: 'very fast, never stand still' },
    from: 'corners',
    creeps: [['wolf', 6], ['satyr', 2]],
    mods: { speed: 1.25 },
  },
  {
    name: { ru: 'Орда нежити', en: 'Undead Horde' },
    note: { ru: 'огромная волна со всех сторон', en: 'a huge wave from every side' },
    from: 'ring',
    creeps: [['ghoul', 6], ['archer', 6], ['trollHealer', 3]],
    mods: { hp: 0.95 },
  },
  {
    name: { ru: 'Королева Змей', en: 'The Serpent Queen' },
    note: { ru: 'БОСС: яд и мурлоки', en: 'BOSS: poison and murlocs' },
    boss: 'snakeQueen',
    from: 'east',
    creeps: [['murloc', 4]],
  },
  {
    name: { ru: 'Дракониды', en: 'Dragonkin' },
    note: { ru: 'дальний огонь с двух сторон', en: 'long-range fire from two sides' },
    from: 'east',
    creeps: [['dragonid', 5], ['centaur', 5]],
    mods: { interval: 0.85 },
  },
  {
    name: { ru: 'Големы и сатиры', en: 'Golems and Satyrs' },
    note: { ru: 'танки впереди, быстрые сзади', en: 'tanks in front, fast ones behind' },
    from: 'north',
    creeps: [['golem', 4], ['satyr', 4], ['wolf', 2]],
  },
  {
    name: { ru: 'Поганище и хвататели', en: 'Dread and Graspers' },
    note: { ru: 'тяжёлая броня, все стороны', en: 'heavy armour, every side' },
    from: 'ring',
    creeps: [['ghoul', 5], ['crab', 3], ['dragonid', 3]],
    mods: { hp: 1.1 },
  },
  {
    name: { ru: 'Последний рубеж', en: 'The Last Stand' },
    note: { ru: 'все твари арены сразу', en: 'every beast of the arena at once' },
    from: 'ring',
    creeps: [['satyr', 4], ['golem', 3], ['wolf', 3], ['trollHealer', 3], ['ghoul', 4]],
    mods: { hp: 1.05 },
  },
  {
    name: { ru: 'Финальный босс: Дум-защитник', en: 'Final Boss: Doom Guard' },
    note: { ru: 'БОСС: конец арены', en: 'BOSS: the end of the arena' },
    boss: 'doomGuard',
    from: 'ring',
    creeps: [['satyr', 2], ['ghoul', 2]],
    final: true,
  },
];

export const waveDef = (round) => WAVE_TABLE[Math.max(1, Math.min(ROUNDS, round)) - 1];

// which spawn zones a wave enters from
export function waveZones(from) {
  const z = ARENA.spawnZones;
  switch (from) {
    case 'north': return [z[4]];
    case 'east': return [z[3]];
    case 'west': return [z[2]];
    case 'south': return [z[0], z[1]];
    case 'corners': return [z[0], z[1]];
    default: return z;
  }
}

// ---------------------------------------------------------------------------
// HEROES — 12 heroes in three taverns (Warrior / Rogue / Mage)
// Base HP / speed / attributes follow the map's unit tables.
// ---------------------------------------------------------------------------
const ABILITY_MOD = { // shared per-level scaling helper
  dmg: (a) => a,
};

export const HEROES = {
  // ---------------------------- TAVERN OF WARRIORS -------------------------
  minotaur: {
    tavern: 'warriors', name: { ru: 'Минотавр', en: 'Minotaur' }, title: { ru: 'Таур', en: 'Tauren' },
    color: '#c07a3a',
    hp: 465, mana: 120, str: 20, agi: 5, int: 10, primary: 'str',
    dmg: 26, armor: 4, speed: 7.2, range: 2.6, interval: 1.55, radius: 1.25,
    body: 'tauren', weapon: 'totem',
    bio: { ru: 'Знаменитый минотавр. Способен наносить урон сразу нескольким противникам.', en: 'A famous minotaur who smashes several foes at once.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Ударная волна', en: 'Shockwave' }, desc: { ru: 'Волна урона по линии перед собой и замедление.', en: 'A wave of damage in a line, slowing enemies.' }, cd: [7, 6, 5], mana: [45, 55, 65], range: 15, fx: { kind: 'line', len: 15, width: 4.5, dmg: [75, 130, 195], slow: { mul: 0.55, dur: 2.5 } } },
      { slot: 'W', name: { ru: 'Топот', en: 'War Stomp' }, desc: { ru: 'Оглушает всех врагов вокруг.', en: 'Stuns every nearby enemy.' }, cd: [13, 12, 11], mana: [60, 70, 80], range: 7, fx: { kind: 'aoe', radius: 8, dmg: [55, 95, 140], stun: [1.0, 1.4, 1.8] } },
      { slot: 'E', name: { ru: 'Выносливость', en: 'Endurance Aura' }, desc: { ru: 'Аура: +скорость атаки и +защита союзникам.', en: 'Aura: attack speed and armour to allies.' }, passive: { aura: { radius: 13, mods: { atkSpeedMul: [0.12, 0.18, 0.25], armorAdd: [2, 4, 6] } } } },
    ],
  },
  paladin: {
    tavern: 'warriors', name: { ru: 'Паладин', en: 'Paladin' }, title: { ru: 'Рогволд', en: 'Rogvold' },
    color: '#f2d98a',
    hp: 530, mana: 300, str: 8, agi: 6, int: 21, primary: 'int',
    dmg: 25, armor: 3, speed: 7.0, range: 11, interval: 1.75, radius: 1.15,
    body: 'paladin', weapon: 'hammer',
    bio: { ru: 'Благородный паладин, известный незаменимым лечением.', en: 'A noble paladin with unmatched healing.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Святой свет', en: 'Holy Light' }, desc: { ru: 'Лечит союзника или жжёт нежить.', en: 'Heals an ally or burns undead.' }, cd: [8, 7, 6], mana: [60, 75, 90], range: 14, fx: { kind: 'heal', amount: [140, 240, 360], radius: 14, dmgUndead: [80, 150, 240] } },
      { slot: 'W', name: { ru: 'Божественный щит', en: 'Divine Shield' }, desc: { ru: 'Краткая неуязвимость.', en: 'Brief invulnerability.' }, cd: [26, 22, 18], mana: [70, 80, 90], range: 0, fx: { kind: 'buffSelf', buff: { invuln: true, dur: [2.0, 2.75, 3.5] } } },
      { slot: 'E', name: { ru: 'Свет веры', en: 'Devotion Aura' }, desc: { ru: 'Аура: восстановление здоровья союзникам.', en: 'Aura: health regeneration for allies.' }, passive: { aura: { radius: 14, mods: { regen: [2.5, 4.5, 7] } } } },
    ],
  },
  knight: {
    tavern: 'warriors', name: { ru: 'Рыцарь', en: 'Knight' }, title: { ru: 'Гулд', en: 'Guld' },
    color: '#a8b8c8',
    hp: 455, mana: 130, str: 22, agi: 6, int: 7, primary: 'str',
    dmg: 28, armor: 5, speed: 7.3, range: 2.6, interval: 1.5, radius: 1.2,
    body: 'knight', weapon: 'sword',
    bio: { ru: 'Знаменитый рыцарь, спасавший принцесс от чудовищ.', en: 'A famous knight who rescued princesses from monsters.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Рывок', en: 'Charge' }, desc: { ru: 'Рывок вперёд, урон и оглушение на пути.', en: 'Dash forward, damaging and stunning along the path.' }, cd: [12, 11, 10], mana: [50, 55, 60], range: 14, fx: { kind: 'dash', len: 13, width: 3.4, dmg: [70, 115, 165], stun: [0.6, 0.8, 1.0] } },
      { slot: 'W', name: { ru: 'Удар щитом', en: 'Shield Slam' }, desc: { ru: 'Мощный удар по цели, оглушает.', en: 'A heavy blow that stuns the target.' }, cd: [9, 8, 7], mana: [40, 45, 50], range: 4, fx: { kind: 'aoe', radius: 4.5, dmg: [80, 135, 200], stun: [0.8, 1.1, 1.4] } },
      { slot: 'E', name: { ru: 'Стальная кожа', en: 'Steel Skin' }, desc: { ru: 'Постоянно снижает получаемый урон.', en: 'Permanently reduces incoming damage.' }, passive: { self: { mods: { dr: [0.08, 0.14, 0.20], armorAdd: [2, 4, 6] } } } },
    ],
  },
  berserker: {
    tavern: 'warriors', name: { ru: 'Берсеркер', en: 'Berserker' }, title: { ru: 'Мунго', en: 'Mungo' },
    color: '#d0603a',
    hp: 510, mana: 100, str: 19, agi: 21, int: 7, primary: 'str',
    dmg: 30, armor: 3, speed: 7.6, range: 2.6, interval: 1.45, radius: 1.2,
    body: 'berserker', weapon: 'axe',
    bio: { ru: 'Самый свирепый берсеркер своего народа.', en: 'The fiercest berserker of his people.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Вихрь', en: 'Whirlwind' }, desc: { ru: 'Круговой удар по всем врагам вокруг.', en: 'A spinning strike hitting all nearby enemies.' }, cd: [8, 7, 6], mana: [30, 35, 40], range: 0, fx: { kind: 'aoe', radius: 6.5, dmg: [65, 110, 165] } },
      { slot: 'W', name: { ru: 'Жажда крови', en: 'Bloodlust' }, desc: { ru: 'Ускоряет атаку и движение.', en: 'Boosts attack and move speed.' }, cd: [18, 16, 14], mana: [40, 45, 50], range: 0, fx: { kind: 'buffSelf', buff: { atkSpeedMul: [0.4, 0.6, 0.8], speedMul: [0.2, 0.27, 0.35], dur: [6, 8, 10] } } },
      { slot: 'E', name: { ru: 'Ярость', en: 'Rampage' }, desc: { ru: 'Чем меньше здоровья, тем сильнее удары.', en: 'The lower your health, the harder you hit.' }, passive: { self: { mods: { rageDmg: [0.35, 0.55, 0.8] } } } },
    ],
  },

  // ---------------------------- TAVERN OF ROGUES ---------------------------
  archer: {
    tavern: 'rogues', name: { ru: 'Лучница', en: 'Ranger' }, title: { ru: 'Шеал', en: 'Sheal' },
    color: '#8fd07a',
    hp: 500, mana: 180, str: 4, agi: 23, int: 8, primary: 'agi',
    dmg: 24, armor: 1, speed: 7.8, range: 13, interval: 1.55, radius: 1.05,
    body: 'ranger', weapon: 'bow',
    bio: { ru: 'Никогда не расстаётся с колчаном чёрных стрел.', en: 'Never parted from her quiver of black arrows.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Чёрная стрела', en: 'Black Arrow' }, desc: { ru: 'Пронзающая стрела с уроном по области.', en: 'A piercing arrow that bursts on impact.' }, cd: [6, 5.5, 5], mana: [35, 45, 55], range: 16, fx: { kind: 'projectile', speed: 26, radius: 4, dmg: [80, 135, 200] } },
      { slot: 'W', name: { ru: 'Залп', en: 'Volley' }, desc: { ru: 'Веер стрел по конусу.', en: 'A fan of arrows in a cone.' }, cd: [11, 10, 9], mana: [50, 60, 70], range: 13, fx: { kind: 'cone', len: 13, angle: 55, dmg: [60, 100, 150] } },
      { slot: 'E', name: { ru: 'Охотничья меткость', en: 'Trueshot' }, desc: { ru: 'Пассивно: дальность и шанс крита.', en: 'Passive: range and critical chance.' }, passive: { self: { mods: { rangeBonus: [2, 3.5, 5], crit: [0.1, 0.15, 0.2], critMul: 1.8 } } } },
    ],
  },
  huntress: {
    tavern: 'rogues', name: { ru: 'Охотница', en: 'Huntress' }, title: { ru: 'Кира', en: 'Kira' },
    color: '#9a8ff0',
    hp: 520, mana: 200, str: 8, agi: 18, int: 9, primary: 'agi',
    dmg: 27, armor: 2, speed: 7.9, range: 12, interval: 1.7, radius: 1.05,
    body: 'huntress', weapon: 'glaive',
    bio: { ru: 'Невероятно ловкая воительница с глефой.', en: 'An incredibly agile warrior with a glaive.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Глефа', en: 'Glaive' }, desc: { ru: 'Отскакивает между врагами.', en: 'Bounces between enemies.' }, cd: [8, 7, 6], mana: [45, 55, 65], range: 15, fx: { kind: 'chain', chains: [3, 4, 5], dmg: [70, 115, 170], decay: 0.75, jumpRange: 9 } },
      { slot: 'W', name: { ru: 'Прыжок', en: 'Vault' }, desc: { ru: 'Прыжок с уроном при приземлении.', en: 'Leap with landing damage.' }, cd: [10, 9, 8], mana: [35, 40, 45], range: 12, fx: { kind: 'blink', dmg: [45, 75, 110], radius: 4.5 } },
      { slot: 'E', name: { ru: 'Танец клинков', en: 'Blade Dance' }, desc: { ru: 'Пассивно: уклонение от атак.', en: 'Passive: dodge chance.' }, passive: { self: { mods: { dodge: [0.12, 0.18, 0.25], atkSpeedMul: [0.1, 0.15, 0.2] } } } },
    ],
  },
  shadow: {
    tavern: 'rogues', name: { ru: 'Мастер Теней', en: 'Shadow Master' }, title: { ru: 'Безымянный', en: 'The Nameless' },
    color: '#6a5aa8',
    hp: 530, mana: 210, str: 8, agi: 22, int: 5, primary: 'agi',
    dmg: 32, armor: 2, speed: 8.0, range: 2.6, interval: 1.4, radius: 1.05,
    body: 'shadow', weapon: 'dagger',
    bio: { ru: 'Никто не знает, откуда он пришёл.', en: 'Nobody knows where he came from.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Теневой удар', en: 'Shadow Strike' }, desc: { ru: 'Отравленный клинок: урон со временем.', en: 'A poisoned blade dealing damage over time.' }, cd: [7, 6, 5], mana: [35, 45, 55], range: 14, fx: { kind: 'projectile', speed: 30, radius: 3.5, dmg: [55, 90, 130], dot: { dps: [18, 30, 46], dur: 5 } } },
      { slot: 'W', name: { ru: 'Мерцание', en: 'Blink' }, desc: { ru: 'Телепорт в точку.', en: 'Teleport to a point.' }, cd: [12, 10, 8], mana: [40, 45, 50], range: 14, fx: { kind: 'blink', dmg: [30, 50, 75], radius: 3 } },
      { slot: 'E', name: { ru: 'Жажда крови', en: 'Vampirism' }, desc: { ru: 'Пассивно: крадёт жизнь при ударе.', en: 'Passive: lifesteal on hit.' }, passive: { self: { mods: { lifesteal: [0.12, 0.18, 0.25] } } } },
    ],
  },
  pirate: {
    tavern: 'rogues', name: { ru: 'Пират', en: 'Pirate' }, title: { ru: 'Эссермин', en: 'Essermin' },
    color: '#c8a06a',
    hp: 500, mana: 160, str: 11, agi: 18, int: 6, primary: 'agi',
    dmg: 29, armor: 2, speed: 7.7, range: 12, interval: 1.65, radius: 1.1,
    body: 'pirate', weapon: 'pistol',
    bio: { ru: 'Пират морей Калимдора с отравленным клинком.', en: 'A pirate of the Kalimdor seas with a poisoned blade.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Отравленный клинок', en: 'Poison Blade' }, desc: { ru: 'Урон и яд на цель.', en: 'Damage and poison on the target.' }, cd: [6, 5.5, 5], mana: [30, 40, 50], range: 14, fx: { kind: 'projectile', speed: 28, radius: 3, dmg: [60, 95, 140], dot: { dps: [14, 24, 36], dur: 4 } } },
      { slot: 'W', name: { ru: 'Дымовая бомба', en: 'Smoke Bomb' }, desc: { ru: 'Замедляет и ослепляет врагов.', en: 'Slows and blinds nearby enemies.' }, cd: [14, 12, 10], mana: [45, 55, 65], range: 10, fx: { kind: 'aoe', radius: 7, dmg: [40, 70, 105], slow: { mul: 0.4, dur: 3 }, blind: [0.3, 0.4, 0.5] } },
      { slot: 'E', name: { ru: 'Морская добыча', en: 'Plunder' }, desc: { ru: 'Пассивно: больше золота за убийства.', en: 'Passive: extra gold from kills.' }, passive: { self: { mods: { goldBonus: [0.25, 0.4, 0.6] } } } },
    ],
  },

  // ---------------------------- TAVERN OF MAGES ----------------------------
  firelord: {
    tavern: 'mages', name: { ru: 'Повелитель Огня', en: 'Firelord' }, title: { ru: 'Галендор', en: 'Galendor' },
    color: '#f06030',
    hp: 525, mana: 340, str: 6, agi: 8, int: 21, primary: 'int',
    dmg: 20, armor: 1, speed: 7.0, range: 13, interval: 1.8, radius: 1.1,
    body: 'mage', weapon: 'staff',
    bio: { ru: 'С детства был ярым поджигателем.', en: 'A pyromaniac since childhood.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Огненный шар', en: 'Fireball' }, desc: { ru: 'Взрыв огня по области.', en: 'A fiery explosion.' }, cd: [6, 5, 4], mana: [55, 70, 85], range: 16, fx: { kind: 'projectile', speed: 22, radius: 5, dmg: [90, 150, 225], burn: { dps: [10, 16, 24], dur: 3 } } },
      { slot: 'W', name: { ru: 'Огненный столб', en: 'Flame Strike' }, desc: { ru: 'Столб пламени в точке с задержкой.', en: 'A pillar of flame, delayed.' }, cd: [12, 11, 10], mana: [70, 85, 100], range: 15, fx: { kind: 'aoeDelayed', radius: 6, dmg: [120, 200, 300], delay: 0.85 } },
      { slot: 'E', name: { ru: 'Мастер огня', en: 'Fire Mastery' }, desc: { ru: 'Пассивно: +урон заклинаний.', en: 'Passive: bonus spell damage.' }, passive: { self: { mods: { spellPower: [0.15, 0.25, 0.35] } } } },
    ],
  },
  stormlord: {
    tavern: 'mages', name: { ru: 'Владыка Молний', en: 'Storm Lord' }, title: { ru: 'Розен', en: 'Rozen' },
    color: '#7ad0f0',
    hp: 530, mana: 320, str: 11, agi: 7, int: 17, primary: 'int',
    dmg: 22, armor: 2, speed: 7.2, range: 13, interval: 1.7, radius: 1.1,
    body: 'mage', weapon: 'staff',
    bio: { ru: 'Взял под контроль стихию молний.', en: 'He took control of the storm.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Цепная молния', en: 'Chain Lightning' }, desc: { ru: 'Молния перескакивает по врагам.', en: 'Lightning that jumps between enemies.' }, cd: [7, 6, 5], mana: [50, 65, 80], range: 16, fx: { kind: 'chain', chains: [3, 4, 5], dmg: [85, 140, 210], decay: 0.8, jumpRange: 10 } },
      { slot: 'W', name: { ru: 'Грозовой разряд', en: 'Thunder Clap' }, desc: { ru: 'Взрыв молний вокруг, оглушает.', en: 'A burst of lightning that stuns.' }, cd: [14, 12, 10], mana: [65, 75, 85], range: 0, fx: { kind: 'aoe', radius: 8, dmg: [70, 115, 170], stun: [0.6, 0.85, 1.1] } },
      { slot: 'E', name: { ru: 'Перегрузка', en: 'Overload' }, desc: { ru: 'Пассивно: удары бьют молнией по области.', en: 'Passive: attacks zap nearby enemies.' }, passive: { self: { mods: { splashDmg: [0.25, 0.4, 0.55], splashRadius: 5 } } } },
    ],
  },
  timekeeper: {
    tavern: 'mages', name: { ru: 'Повелитель Времени', en: 'Timekeeper' }, title: { ru: 'Рунк', en: 'Runk' },
    color: '#d0c060',
    hp: 525, mana: 330, str: 13, agi: 4, int: 18, primary: 'int',
    dmg: 21, armor: 2, speed: 7.1, range: 13, interval: 1.75, radius: 1.1,
    body: 'mage', weapon: 'staff',
    bio: { ru: 'Великий маг, овладевший временем.', en: 'A great mage who mastered time.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Временной разлом', en: 'Time Rift' }, desc: { ru: 'Урон и сильное замедление.', en: 'Damage and a heavy slow.' }, cd: [7, 6, 5], mana: [50, 60, 70], range: 16, fx: { kind: 'projectile', speed: 24, radius: 5, dmg: [70, 115, 170], slow: { mul: 0.35, dur: 3.5 } } },
      { slot: 'W', name: { ru: 'Ускорение', en: 'Time Warp' }, desc: { ru: 'Ускоряет союзников рядом.', en: 'Hastens nearby allies.' }, cd: [18, 16, 14], mana: [60, 70, 80], range: 0, fx: { kind: 'buffAlly', radius: 14, buff: { atkSpeedMul: [0.3, 0.45, 0.6], speedMul: [0.15, 0.2, 0.25], dur: [7, 9, 11] } } },
      { slot: 'E', name: { ru: 'Хронощит', en: 'Chrono Shield' }, desc: { ru: 'Пассивно: поглощает часть урона.', en: 'Passive: absorbs part of the damage.' }, passive: { self: { mods: { dr: [0.07, 0.12, 0.18], manaRegen: [2, 4, 6] } } } },
    ],
  },
  priestess: {
    tavern: 'mages', name: { ru: 'Древняя Жрица', en: 'Ancient Priestess' }, title: { ru: 'Эйлиан', en: 'Eilian' },
    color: '#c0e0ff',
    hp: 525, mana: 360, str: 6, agi: 11, int: 18, primary: 'int',
    dmg: 20, armor: 1, speed: 7.3, range: 13, interval: 1.8, radius: 1.1,
    body: 'priestess', weapon: 'staff',
    bio: { ru: 'Наносит урон в зависимости от интеллекта.', en: 'Her damage scales with intellect.' },
    abilities: [
      { slot: 'Q', name: { ru: 'Лунный огонь', en: 'Moonfire' }, desc: { ru: 'Урон, растущий от интеллекта.', en: 'Damage that scales with intellect.' }, cd: [5, 4.5, 4], mana: [40, 50, 60], range: 16, fx: { kind: 'projectile', speed: 28, radius: 4, dmg: [55, 90, 135], intScale: [1.2, 1.8, 2.6] } },
      { slot: 'W', name: { ru: 'Обновление', en: 'Rejuvenation' }, desc: { ru: 'Лечение со временем для союзника.', en: 'Heal over time for an ally.' }, cd: [9, 8, 7], mana: [50, 60, 70], range: 15, fx: { kind: 'healAlly', hot: { hps: [20, 34, 52], dur: 6 } } },
      { slot: 'E', name: { ru: 'Лунная аура', en: 'Moon Aura' }, desc: { ru: 'Аура: восстановление маны.', en: 'Aura: mana regeneration.' }, passive: { aura: { radius: 15, mods: { manaRegen: [2.5, 4.5, 7] } } } },
    ],
  },
};

export const TAVERNS = [
  { id: 'warriors', name: { ru: 'Таверна Воинов', en: 'Tavern of Warriors' }, color: '#c05030', heroes: ['minotaur', 'paladin', 'knight', 'berserker'] },
  { id: 'rogues', name: { ru: 'Таверна Воров', en: 'Tavern of Rogues' }, color: '#308050', heroes: ['archer', 'huntress', 'shadow', 'pirate'] },
  { id: 'mages', name: { ru: 'Таверна Магов', en: 'Tavern of Mages' }, color: '#3050a0', heroes: ['firelord', 'stormlord', 'timekeeper', 'priestess'] },
];

// ---------------------------------------------------------------------------
// ITEMS (shop). Costs in gold; some tiers also cost lumber (as in the map).
// ---------------------------------------------------------------------------
export const ITEMS = {
  claws:        { name: { ru: 'Когти', en: 'Claws' }, price: 120, desc: { ru: '+16 к урону', en: '+16 damage' }, mods: { dmg: 16 }, icon: 'claw' },
  gloves:       { name: { ru: 'Рунные перчатки', en: 'Rune Gloves' }, price: 220, desc: { ru: '+15% скорость атаки, +8 урона', en: '+15% attack speed, +8 damage' }, mods: { atkSpeedMul: 0.15, dmg: 8 }, icon: 'glove' },
  swiftGloves:  { name: { ru: 'Перчатки скорости', en: 'Gloves of Haste' }, price: 420, lumber: 1, desc: { ru: '+30% скорость атаки', en: '+30% attack speed' }, mods: { atkSpeedMul: 0.3 }, icon: 'glove' },
  axe:          { name: { ru: 'Топор', en: 'Axe' }, price: 260, desc: { ru: '+24 к урону, +4 силы', en: '+24 damage, +4 strength' }, mods: { dmg: 24, str: 4 }, icon: 'axe' },
  steelSword:   { name: { ru: 'Стальной меч', en: 'Steel Sword' }, price: 520, lumber: 1, desc: { ru: '+40 к урону', en: '+40 damage' }, mods: { dmg: 40 }, icon: 'sword' },
  hugeAxe:      { name: { ru: 'Огромный топор', en: 'Huge Axe' }, price: 900, lumber: 2, desc: { ru: '+65 к урону, задевает соседних врагов', en: '+65 damage, cleaves nearby foes' }, mods: { dmg: 65, cleave: 0.35 }, icon: 'axe' },
  leatherArmor: { name: { ru: 'Кожаный доспех', en: 'Leather Armor' }, price: 180, desc: { ru: '+3 брони', en: '+3 armour' }, mods: { armor: 3 }, icon: 'armor' },
  chainmail:    { name: { ru: 'Кольчуга', en: 'Chainmail' }, price: 380, lumber: 1, desc: { ru: '+7 брони, +10% снижение урона', en: '+7 armour, +10% damage reduction' }, mods: { armor: 7, dr: 0.1 }, icon: 'armor' },
  plate:        { name: { ru: 'Латы', en: 'Plate Armor' }, price: 700, lumber: 2, desc: { ru: '+12 брони, +15% снижение урона', en: '+12 armour, +15% damage reduction' }, mods: { armor: 12, dr: 0.15 }, icon: 'armor' },
  bookStr:      { name: { ru: 'Книга Силы', en: 'Tome of Strength' }, price: 160, desc: { ru: '+2 силы', en: '+2 strength' }, mods: { str: 2 }, icon: 'book' },
  bookAgi:      { name: { ru: 'Книга Ловкости', en: 'Tome of Agility' }, price: 160, desc: { ru: '+2 ловкости', en: '+2 agility' }, mods: { agi: 2 }, icon: 'book' },
  bookInt:      { name: { ru: 'Книга Мудрости', en: 'Tome of Wisdom' }, price: 160, desc: { ru: '+2 интеллекта', en: '+2 intellect' }, mods: { int: 2 }, icon: 'book' },
  potionHeal:   { name: { ru: 'Лечебное зелье', en: 'Healing Potion' }, price: 70, consumable: true, desc: { ru: 'Восстанавливает 250 здоровья', en: 'Restores 250 health' }, use: { heal: 250 }, charges: 1, icon: 'potion' },
  potionMana:   { name: { ru: 'Отвар Просветления', en: 'Mana Potion' }, price: 70, consumable: true, desc: { ru: 'Восстанавливает 180 маны', en: 'Restores 180 mana' }, use: { mana: 180 }, charges: 1, icon: 'mana' },
  runeVamp:     { name: { ru: 'Руна Вампиризма', en: 'Rune of Vampirism' }, price: 640, lumber: 2, desc: { ru: '+30 урона, 20% вампиризма', en: '+30 damage, 20% lifesteal' }, mods: { dmg: 30, lifesteal: 0.2 }, icon: 'rune' },
  runeSpeed:    { name: { ru: 'Руна Скорости', en: 'Rune of Speed' }, price: 500, lumber: 1, desc: { ru: '+12% скорость движения и атаки', en: '+12% move and attack speed' }, mods: { speedMul: 0.12, atkSpeedMul: 0.12 }, icon: 'rune' },
  runeGuard:    { name: { ru: 'Руна Защиты', en: 'Rune of Warding' }, price: 560, lumber: 1, desc: { ru: '+8 брони, +12% снижение урона', en: '+8 armour, +12% damage reduction' }, mods: { armor: 8, dr: 0.12 }, icon: 'rune' },
  orbFire:      { name: { ru: 'Сфера Огня', en: 'Orb of Fire' }, price: 600, lumber: 1, desc: { ru: '+25% урон заклинаний, +20 урона', en: '+25% spell damage, +20 damage' }, mods: { spellPower: 0.25, dmg: 20 }, icon: 'orb' },
};

export const SHOP_ORDER = [
  'claws', 'gloves', 'swiftGloves', 'axe', 'steelSword', 'hugeAxe',
  'leatherArmor', 'chainmail', 'plate',
  'bookStr', 'bookAgi', 'bookInt',
  'potionHeal', 'potionMana',
  'runeVamp', 'runeSpeed', 'runeGuard', 'orbFire',
];

// difficulty presets (host choice)
export const DIFFICULTY = {
  easy:   { id: 'easy', name: { ru: 'Легко', en: 'Easy' }, hp: 0.75, dmg: 0.75, gold: 1.2 },
  normal: { id: 'normal', name: { ru: 'Нормально', en: 'Normal' }, hp: 0.95, dmg: 0.92, gold: 1.0 },
  hard:   { id: 'hard', name: { ru: 'Экстрим', en: 'Extreme' }, hp: 1.35, dmg: 1.25, gold: 0.9 },
};

export function heroStats(heroId, level, stats, items, buffs) {
  // attributes
  const H = HEROES[heroId];
  const lv = level - 1;
  let str = H.str + Math.round(H.str * 0.35 * lv) + stats.str;
  let agi = H.agi + Math.round(H.agi * 0.35 * lv) + stats.agi;
  let int = H.int + Math.round(H.int * 0.35 * lv) + stats.int;
  let maxHp = H.hp + (str - H.str) * 18;
  let maxMp = H.mana + (int - H.int) * 11;
  let dmg = H.dmg + (str - H.str) * (H.primary === 'str' ? 1.6 : 0.3) + (agi - H.agi) * (H.primary === 'agi' ? 1.5 : 0.3) + (int - H.int) * (H.primary === 'int' ? 1.4 : 0.3);
  let armor = H.armor + (agi - H.agi) * 0.12;
  let atkSpeedMul = 1, speedMul = 1, dr = 0, lifesteal = 0, spellPower = 0, rangeBonus = 0, crit = 0, critMul = 1.6, regen = 0, manaRegen = 1.5;
  for (const it of items) {
    const mods = it && ITEMS[it.id] && ITEMS[it.id].mods;
    if (!mods) continue;
    if (mods.dmg) dmg += mods.dmg;
    if (mods.armor) armor += mods.armor;
    if (mods.atkSpeedMul) atkSpeedMul += mods.atkSpeedMul;
    if (mods.speedMul) speedMul += mods.speedMul;
    if (mods.dr) dr += mods.dr;
    if (mods.lifesteal) lifesteal += mods.lifesteal;
    if (mods.spellPower) spellPower += mods.spellPower;
    if (mods.str) { str += mods.str; maxHp += mods.str * 20; }
    if (mods.agi) { agi += mods.agi; armor += mods.agi * 0.12; }
    if (mods.int) { int += mods.int; maxMp += mods.int * 11; }
    if (mods.regen) regen += mods.regen;
  }
  dmg += str * 0.35 + agi * 0.3;
  // buffs
  for (const b of buffs) {
    if (b.mods.atkSpeedMul) atkSpeedMul += b.mods.atkSpeedMul;
    if (b.mods.speedMul) speedMul += b.mods.speedMul;
    if (b.mods.slow) speedMul *= (1 - b.mods.slow);
    if (b.mods.dmgMul) dmg *= 1 + b.mods.dmgMul;
    if (b.mods.armorAdd) armor += b.mods.armorAdd;
    if (b.mods.dr) dr += b.mods.dr;
    if (b.mods.regen) regen += b.mods.regen;
    if (b.mods.manaRegen) manaRegen += b.mods.manaRegen;
    if (b.mods.rangeBonus) rangeBonus += b.mods.rangeBonus;
    if (b.mods.crit) crit += b.mods.crit;
    if (b.mods.critMul) critMul = Math.max(critMul, b.mods.critMul);
    if (b.mods.lifesteal) lifesteal += b.mods.lifesteal;
    if (b.mods.spellPower) spellPower += b.mods.spellPower;
  }
  dr = Math.min(0.75, dr);
  return { str, agi, int, maxHp, maxMp, dmg, armor, atkSpeedMul, speedMul, dr, lifesteal, spellPower, rangeBonus, crit, critMul, regen, manaRegen };
}

export const ARMOR_REDUCE = (armor) => {
  const a = Math.max(0, armor);
  return (a * 0.06) / (1 + a * 0.06);
};

export { ABILITY_MOD };

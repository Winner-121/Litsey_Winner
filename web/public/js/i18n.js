const STR = {
  ru: {
    enemiesLeft: 'врагов', yourName: 'Ваше имя', createRoom: 'Создать игру', practice: 'Тренировка с ботами', orJoin: 'или присоединиться',
    join: 'Войти', howTo: 'Как играть', lobby: 'Лобби', roomCode: 'Код комнаты', difficulty: 'Сложность',
    addBot: '+ Бот', chooseHero: 'Выбор героя', startGame: 'Начать игру', chooseHeroTitle: 'Выберите героя',
    randomHero: 'Случайный герой', ready: 'Готов', shop: 'Магазин', shopHint: 'Покупайте в любой момент — предметы сразу попадают в слоты. ПКМ по слоту — продать.',
    scoreboard: 'Таблица', player: 'Игрок', hero: 'Герой', level: 'Ур.', kills: 'Убийства', deaths: 'Смерти',
    damage: 'Урон', gold: 'Золото', menu: 'Меню', resume: 'Продолжить', playAgain: 'Ещё раз',
    phasePrep: 'Подготовка', phaseWave: 'Волна', phaseSelect: 'Выбор героев', phaseVictory: 'Победа', phaseDefeat: 'Поражение',
    waveTitle: 'Раунд {round} — {name}',
    nextWave: 'Следующая волна {round} — {name}: {note}',
    nextWaveShort: 'Далее',
    waveStart: 'Раунд {round}: {count} врагов', waveCleared: 'Раунд {round} зачищен! +{gold} золота, +{lumber} дерева',
    bossSpawn: 'БОСС: {name}!', finalBoss: 'ФИНАЛЬНЫЙ БОСС: {name}!', bossDown: '{name} повержен!',
    levelUp: '{name} достиг {level} уровня', heroDied: '{name} погиб', respawn: '{name} вернулся в бой',
    defeat: 'ВСЕ ГЛАДИАТОРЫ УБИТЫ', victory: 'АРЕНА ПОКОРЕНА!',
    bought: '{name} купил {item}', abilityUp: '{name} улучшил {ability}', bossSummon: '{name} призывает подмогу!',
    heroPicked: '{name} выбрал {hero}', playerJoined: '{name} присоединился', playerLeft: '{name} отключился (управляет ИИ)',
    runStarted: 'Бой начинается!', noRoom: 'Комната не найдена', full: 'Комната заполнена', rejoinFailed: 'Не удалось переподключиться',
    errGold: 'Недостаточно золота', errLumber: 'Недостаточно дерева', errFull: 'Нет свободных слотов',
    errDead: 'Вы мертвы', errFar: 'Подойдите к фонтану', errNoItem: 'Нет предмета', errPhase: 'Магазин закрыт',
    copyOk: 'Код скопирован', copy: 'Скопировать', waitingHost: 'Ожидание хоста…', notHost: 'Только хост может это сделать',
    pickHint: 'Кликните героя из таверны', picked: 'выбран', botName: 'Бот', you: 'вы',
    shareHint: 'Отправьте друзьям ссылку и код комнаты. Играть можно с любого устройства — Windows, macOS, Linux, даже с телефона.',
    spectating: 'Наблюдение', respawnIn: 'Воскрешение через {s} с', spectateAll: 'Все герои мертвы',
    abilityLocked: 'Умение не изучено', noMana: 'Не хватает маны', onCooldown: 'Перезарядка',
    chatPlaceholder: 'Сообщение...', sell: 'Продать', use: 'Использовать',
    needGold: 'Мало золота', needLumber: 'Нужно дерево', noSlot: 'Нет места', slots: 'Слоты',
  },
  en: {
    enemiesLeft: 'enemies', yourName: 'Your name', createRoom: 'Create game', practice: 'Practice with bots', orJoin: 'or join a game',
    join: 'Join', howTo: 'How to play', lobby: 'Lobby', roomCode: 'Room code', difficulty: 'Difficulty',
    addBot: '+ Bot', chooseHero: 'Choose hero', startGame: 'Start game', chooseHeroTitle: 'Choose your hero',
    randomHero: 'Random hero', ready: 'Ready', shop: 'Shop', shopHint: 'Buy any time — items go straight into your slots. Right-click a slot to sell.',
    scoreboard: 'Scoreboard', player: 'Player', hero: 'Hero', level: 'Lvl', kills: 'Kills', deaths: 'Deaths',
    damage: 'Damage', gold: 'Gold', menu: 'Menu', resume: 'Resume', playAgain: 'Play again',
    phasePrep: 'Preparation', phaseWave: 'Wave', phaseSelect: 'Hero selection', phaseVictory: 'Victory', phaseDefeat: 'Defeat',
    waveTitle: 'Round {round} — {name}',
    nextWave: 'Next wave {round} — {name}: {note}',
    nextWaveShort: 'Next',
    waveStart: 'Round {round}: {count} enemies', waveCleared: 'Round {round} cleared! +{gold} gold, +{lumber} lumber',
    bossSpawn: 'BOSS: {name}!', finalBoss: 'FINAL BOSS: {name}!', bossDown: '{name} slain!',
    levelUp: '{name} reached level {level}', heroDied: '{name} has fallen', respawn: '{name} is back in the fight',
    defeat: 'ALL GLADIATORS ARE DEAD', victory: 'THE ARENA IS CONQUERED!',
    bought: '{name} bought {item}', abilityUp: '{name} upgraded {ability}', bossSummon: '{name} calls reinforcements!',
    heroPicked: '{name} picked {hero}', playerJoined: '{name} joined', playerLeft: '{name} disconnected (AI takes over)',
    runStarted: 'The fight begins!', noRoom: 'Room not found', full: 'Room is full', rejoinFailed: 'Could not reconnect',
    errGold: 'Not enough gold', errLumber: 'Not enough lumber', errFull: 'No free slots',
    errDead: 'You are dead', errFar: 'Go closer to the fountain', errNoItem: 'No item', errPhase: 'The shop is closed',
    copyOk: 'Code copied', copy: 'Copy', waitingHost: 'Waiting for host…', notHost: 'Only the host can do that',
    pickHint: 'Click a hero from a tavern', picked: 'picked', botName: 'Bot', you: 'you',
    shareHint: 'Send your friends the link and the room code. Any device works — Windows, macOS, Linux, even a phone.',
    spectating: 'Spectating', respawnIn: 'Respawn in {s}s', spectateAll: 'All heroes are dead',
    needGold: 'Not enough gold', needLumber: 'Needs lumber', noSlot: 'No free slot', slots: 'Slots',
    abilityLocked: 'Ability not learned', noMana: 'Not enough mana', onCooldown: 'On cooldown',
    chatPlaceholder: 'Message...', sell: 'Sell', use: 'Use',
  },
};

let lang = 'ru';
try {
  const saved = localStorage.getItem('lia_lang');
  lang = saved || ((navigator.language || 'ru').startsWith('ru') ? 'ru' : 'en');
} catch { lang = 'ru'; }

export function getLang() { return lang; }
export function setLang(l) {
  lang = l;
  try { localStorage.setItem('lia_lang', l); } catch { /* ignore */ }
  document.documentElement.lang = l;
  applyStaticText();
  window.dispatchEvent(new Event('langchange'));
}
export function toggleLang() { setLang(lang === 'ru' ? 'en' : 'ru'); }

export function t(key, args) {
  let s = (STR[lang] && STR[lang][key]) || (STR.ru[key]) || key;
  if (args) for (const [k, v] of Object.entries(args)) s = s.split(`{${k}}`).join(v);
  return s;
}

// localized object from config e.g. { ru:'Минотавр', en:'Minotaur' }
export function L(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] || obj.ru || obj.en || '';
}

export function applyStaticText() {
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }
  const ci = document.getElementById('chat-input');
  if (ci) ci.placeholder = t('chatPlaceholder');
  document.documentElement.lang = lang;
}

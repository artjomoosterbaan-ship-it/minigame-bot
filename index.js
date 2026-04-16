const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');

const fs = require('fs');
const path = require('path');

// ======================
// 🔧 BOT CONFIGURATION
// ======================

const CONFIG = {
  TOKEN: process.env.DISCORD_TOKEN,
  CLIENT_ID: '1494377022221189180',

  STAFF_ROLE_IDS: [
    '1494375432282181632'
  ],

  CHANNELS: {
    MINIGAME: '1494375204728737875',
    LEVEL_UP: '1494376102091558992',
    ACHIEVEMENTS: '1494376142185169068'
  },

  GAME: {
    WARNING_SECONDS: 15,
    JOIN_SECONDS: 15,
    TYPING_WARNING_SECONDS: 3,
    ACTIVE_USER_RESET_MINUTES: 5
  },

  XP: {
    EASY: 40,
    MEDIUM: 60,
    HARD: 90,
    QUIZ_TOP1_BONUS: 30,
    QUIZ_TOP2_BONUS: 15,
    QUIZ_TOP3_BONUS: 5,
    TYPING_TOP1: 80,
    TYPING_TOP2: 50,
    TYPING_TOP3: 30,
    CLICK_TOP1: 60,
    CLICK_TOP2: 40,
    CLICK_TOP3: 25,
    MEMORY: 60,
    CLUTCH: {
      easy: 40,
      medium: 70,
      hard: 100
    },
    BLACKJACK_WIN: 70,
    BLACKJACK_BLACKJACK: 120,
    BLACKJACK_PUSH: 25,
    PVP_WIN: 150,
    PVP_LOSE: 40,
    ACHIEVEMENT_DEFAULT: 50
  },

  PVP: {
    STARTING_HP: 100,
    ATTACK_MIN: 18,
    ATTACK_MAX: 30,
    HEAL_MIN: 5,
    HEAL_MAX: 14,
    CRIT_CHANCE: 0.25
  }
};

// ======================
// 📁 FILE PATHS
// ======================

const DATA_FILE = path.join(__dirname, 'data.json');
const QUESTIONS_FILE = path.join(__dirname, 'questions.json');
const CLUTCH_FILE = path.join(__dirname, 'clutchQuestions.json');

// ======================
// 🤖 CLIENT
// ======================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent
  ]
});

// ======================
// 💾 DATA
// ======================

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(fallback, null, 2));
      return fallback;
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`Failed to read ${file}:`, error);
    return fallback;
  }
}

function saveJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

let db = readJson(DATA_FILE, { users: {} });
let questions = readJson(QUESTIONS_FILE, { easy: [], medium: [], hard: [] });
let clutchQuestions = readJson(CLUTCH_FILE, { easy: [], medium: [], hard: [] });

function ensureUser(userId) {
  if (!db.users[userId]) {
    db.users[userId] = {
      xp: 0,
      level: 0,
      streak: 0,
      pvpStreak: 0,
      achievements: [],
      stats: {
        quizWins: 0,
        scrambleWins: 0,
        mathWins: 0,
        memoryWins: 0,
        clickWins: 0,
        clutchWins: 0,
        typingWins: 0,
        blackjackWins: 0,
        pvpWins: 0,
        pvpLosses: 0
      },
      hardQuizStreak: 0
    };
  }
  return db.users[userId];
}

function saveDb() {
  saveJson(DATA_FILE, db);
}

// ======================
// 📈 LEVEL SYSTEM
// ======================

function getLevelFromXp(xp) {
  return Math.floor(xp / 100);
}

function getRankName(level) {
  if (level >= 30) return 'Diamond';
  if (level >= 20) return 'Platinum';
  if (level >= 10) return 'Gold';
  return 'Bronze';
}

function getStreakBadge(streak) {
  if (streak >= 30) return '🔥 GOD STREAK';
  if (streak >= 20) return '⚡ LEGEND STREAK';
  if (streak >= 10) return '🏆 MASTER STREAK';
  if (streak >= 5) return '💪 ACTIVE STREAK';
  if (streak >= 1) return '🌱 STARTER STREAK';
  return '❌ NO STREAK';
}

async function announceLevelUp(userId, oldLevel, newLevel) {
  try {
    const channel = await client.channels.fetch(CONFIG.CHANNELS.LEVEL_UP);
    if (!channel) return;

    await channel.send(
      `🎉 **LEVEL UP!**\n` +
      `👤 <@${userId}>\n` +
      `📈 Level: **${oldLevel} → ${newLevel}**\n` +
      `✨ Keep grinding!`
    );
  } catch (error) {
    console.error('Level up announce failed:', error);
  }
}

async function addXP(userId, amount) {
  const user = ensureUser(userId);
  const oldLevel = user.level;

  user.xp += amount;
  user.level = getLevelFromXp(user.xp);

  saveDb();

  if (user.level > oldLevel) {
    await announceLevelUp(userId, oldLevel, user.level);
  }
}

// ======================
// 🏅 ACHIEVEMENTS
// ======================

const ACHIEVEMENTS = {
  COMBO_5: {
    name: '🔥 Combo Master',
    desc: 'Reach a 5x combo in PvP',
    xp: 80
  },
  QUIZ_HARD_3: {
    name: '🧠 Knowledge Beast',
    desc: 'Answer 3 hard quiz questions in a row',
    xp: 100
  },
  CRIT_KILL: {
    name: '💥 Critical Destroyer',
    desc: 'Win a PvP duel with a critical hit',
    xp: 70
  },
  CLUTCH_WIN: {
    name: '⚔️ Clutch King',
    desc: 'Win a clutch challenge',
    xp: 90
  },
  MEMORY_WIN: {
    name: '🧩 Memory God',
    desc: 'Win a memory game',
    xp: 60
  },
  STREAK_3: {
    name: '🔥 Hot Start',
    desc: 'Win 3 PvP games in a row',
    xp: 50
  },
  STREAK_5: {
    name: '⚡ On Fire',
    desc: 'Win 5 PvP games in a row',
    xp: 100
  },
  STREAK_10: {
    name: '🏆 Unstoppable',
    desc: 'Win 10 PvP games in a row',
    xp: 200
  }
};

async function giveAchievement(userId, key) {
  const user = ensureUser(userId);
  if (!ACHIEVEMENTS[key]) return;
  if (user.achievements.includes(key)) return;

  user.achievements.push(key);
  saveDb();

  const ach = ACHIEVEMENTS[key];
  await addXP(userId, ach.xp || CONFIG.XP.ACHIEVEMENT_DEFAULT);

  try {
    const channel = await client.channels.fetch(CONFIG.CHANNELS.ACHIEVEMENTS);
    if (!channel) return;

    await channel.send(
      `🏆 **NEW ACHIEVEMENT UNLOCKED!**\n\n` +
      `👤 <@${userId}>\n` +
      `🎖️ ${ach.name}\n` +
      `📜 ${ach.desc}\n\n` +
      `💰 +${ach.xp} XP`
    );
  } catch (error) {
    console.error('Achievement announce failed:', error);
  }
}

function updatePvpWinStreak(userId) {
  const user = ensureUser(userId);
  user.pvpStreak += 1;
  saveDb();

  if (user.pvpStreak === 3) void giveAchievement(userId, 'STREAK_3');
  if (user.pvpStreak === 5) void giveAchievement(userId, 'STREAK_5');
  if (user.pvpStreak === 10) void giveAchievement(userId, 'STREAK_10');
}

function resetPvpWinStreak(userId) {
  const user = ensureUser(userId);
  user.pvpStreak = 0;
  saveDb();
}

// ======================
// 🧰 HELPERS
// ======================

function randomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function shuffle(array) {
  return [...array].sort(() => Math.random() - 0.5);
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getDifficultyBaseXp(difficulty) {
  if (difficulty === 'easy') return CONFIG.XP.EASY;
  if (difficulty === 'medium') return CONFIG.XP.MEDIUM;
  return CONFIG.XP.HARD;
}

function getQuizPool(difficulty) {
  return Array.isArray(questions[difficulty]) ? questions[difficulty] : [];
}

function getClutchPool(difficulty) {
  return Array.isArray(clutchQuestions[difficulty]) ? clutchQuestions[difficulty] : [];
}

function getRandomDifficulty() {
  return randomItem(['easy', 'medium', 'hard']);
}

function getTypingSentences() {
  return [
    'minecraft pvp is all about timing',
    'click fast and aim better',
    'practice makes perfect',
    'never miss a critical hit',
    'combos win fights',
    'w tapping wins many duels',
    'block placement can save fights',
    'a sharp sword changes everything',
    'good movement beats panic',
    'focus beats luck every time'
  ];
}

function getScrambleWords(difficulty) {
  const pools = {
    easy: ['sword', 'shield', 'arrow', 'grass', 'creeper', 'diamond'],
    medium: ['enderpearl', 'crossbow', 'obsidian', 'redstone', 'netherite'],
    hard: ['javascript', 'combonation', 'strafing', 'knockback', 'waterbucket']
  };
  return pools[difficulty] || pools.easy;
}

function scrambleWord(word) {
  return shuffle(word.split('')).join('');
}

function buildMinigameLeaderboardDescription(sorted, currentUserId) {
  const medals = ['🥇', '🥈', '🥉'];
  let description = '';

  sorted.forEach(([userId, userData], index) => {
    const medal = medals[index] || `**${index + 1}.**`;
    const you = userId === currentUserId ? ' 👈 YOU' : '';
    const badge = getStreakBadge(userData.streak || 0);
    description += `${medal} <@${userId}> — Level **${userData.level || 0}** | **${userData.xp || 0} XP** | ${badge}${you}\n`;
  });

  const allSorted = Object.entries(db.users).sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0));
  const userIndex = allSorted.findIndex(([id]) => id === currentUserId);

  if (userIndex !== -1) {
    const self = allSorted[userIndex][1];
    description += `\n━━━━━━━━━━━━━━━━━━\n`;
    description += `👤 **Your Position:** #${userIndex + 1} — **${self.xp || 0} XP** | Level **${self.level || 0}**\n`;
    description += `🔥 Streak: **${self.streak || 0}** → ${getStreakBadge(self.streak || 0)}`;
  }

  return description;
}

// ======================
// ⏱️ ACTIVITY-BASED TIMER
// ======================

let activeUsers = new Set();
let minigameTimeout = null;
let minigameRunning = false;

setInterval(() => {
  activeUsers.clear();
}, CONFIG.GAME.ACTIVE_USER_RESET_MINUTES * 60 * 1000);

function startMinigameTimer() {
  if (minigameTimeout) clearTimeout(minigameTimeout);
  if (minigameRunning) return;

  const userCount = activeUsers.size;
  let baseMin = 15;
  let baseMax = 30;

  if (userCount >= 3) {
    baseMin = 10;
    baseMax = 20;
  }

  const delay = (Math.random() * (baseMax - baseMin) + baseMin) * 60000;

  minigameTimeout = setTimeout(async () => {
    if (minigameRunning) return;
    await startRandomMinigame();
  }, delay);
}

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.channel.id !== CONFIG.CHANNELS.MINIGAME) return;

  activeUsers.add(message.author.id);
  startMinigameTimer();
});

// ======================
// 🎮 GAME SELECTION
// ======================

async function sendGameWarning(channel) {
  await channel.send(`⚠️ A minigame is beginning in **${CONFIG.GAME.WARNING_SECONDS} seconds**, heads up!`);
}

async function startRandomMinigame() {
  const channel = await client.channels.fetch(CONFIG.CHANNELS.MINIGAME);
  if (!channel || minigameRunning) return;

  minigameRunning = true;

  try {
    await sendGameWarning(channel);
    await new Promise(resolve => setTimeout(resolve, CONFIG.GAME.WARNING_SECONDS * 1000));

    const games = [
      startQuizGame,
      startMathGame,
      startScrambleGame,
      startMemoryGame,
      startClickSpamGame,
      startClutchGame,
      startTypingGame,
      startBlackjackGame,
      startPvpEvent
    ];

    const game = randomItem(games);
    await game(channel);
  } catch (error) {
    console.error('Minigame start failed:', error);
  } finally {
    minigameRunning = false;
  }
}

// ======================
// 🧠 QUIZ GAME
// ======================

async function startQuizGame(channel, forcedDifficulty = null) {
  const difficulty = forcedDifficulty || getRandomDifficulty();
  const pool = getQuizPool(difficulty);

  if (pool.length === 0) {
    return channel.send(`⚠️ No quiz questions found for **${difficulty}** difficulty.`);
  }

  const game = randomItem(pool);
  const startTime = Date.now();
  const winners = [];

  let text =
    `🎮 **MINIGAME TIME!**\n` +
    `🧠 **Quiz**\n` +
    `⚙️ Difficulty: **${difficulty.toUpperCase()}**\n\n` +
    `${game.question}\n\n`;

  for (const option of game.options) {
    text += `${option}\n`;
  }

  text += `\n⏳ Answer with **A**, **B** or **C**!`;
  await channel.send(text);

  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot,
    time: 15000
  });

  collector.on('collect', async (msg) => {
    const answer = msg.content.trim().toLowerCase();
    if (!['a', 'b', 'c'].includes(answer)) return;
    if (answer !== game.answer.toLowerCase()) return;
    if (winners.find(w => w.id === msg.author.id)) return;

    const timeTaken = (Date.now() - startTime) / 1000;
    let xp = getDifficultyBaseXp(difficulty);

    if (timeTaken < 3) xp += CONFIG.XP.QUIZ_TOP1_BONUS;
    else if (timeTaken < 6) xp += CONFIG.XP.QUIZ_TOP2_BONUS;
    else xp += CONFIG.XP.QUIZ_TOP3_BONUS;

    winners.push({
      id: msg.author.id,
      user: msg.author,
      xp
    });

    const user = ensureUser(msg.author.id);
    user.stats.quizWins += 1;
    user.streak += 1;

    if (difficulty === 'hard') {
      user.hardQuizStreak += 1;
      if (user.hardQuizStreak >= 3) {
        void giveAchievement(msg.author.id, 'QUIZ_HARD_3');
      }
    } else {
      user.hardQuizStreak = 0;
    }

    saveDb();
    await addXP(msg.author.id, xp);
    await msg.react('✅');

    if (winners.length >= 3) collector.stop();
  });

  collector.on('end', async () => {
    if (winners.length === 0) {
      await channel.send(`⏰ No winners! The correct answer was **${game.answer.toUpperCase()}**.`);
      return;
    }

    let result = '🏆 **Top Winners:**\n';
    winners.slice(0, 3).forEach((winner, index) => {
      const medal = ['🥇', '🥈', '🥉'][index];
      result += `${medal} ${winner.user} (+${winner.xp} XP)\n`;
    });

    await channel.send(result);
    await channel.send(`👀 Want another minigame? Ask staff to run **/start-minigame**`);
  });
}

// ======================
// ➕ MATH GAME
// ======================

async function startMathGame(channel, forcedDifficulty = null) {
  const difficulty = forcedDifficulty || getRandomDifficulty();

  let a, b, answer;
  if (difficulty === 'easy') {
    a = randomInt(1, 20);
    b = randomInt(1, 20);
    answer = a + b;
  } else if (difficulty === 'medium') {
    a = randomInt(5, 25);
    b = randomInt(5, 15);
    answer = a * b;
  } else {
    a = randomInt(50, 150);
    b = randomInt(10, 50);
    answer = a - b;
  }

  await channel.send(
    `🎮 **MINIGAME TIME!**\n` +
    `➕ **Math Game**\n` +
    `⚙️ Difficulty: **${difficulty.toUpperCase()}**\n\n` +
    `Solve: **${difficulty === 'medium' ? `${a} × ${b}` : `${a} ${difficulty === 'hard' ? '-' : '+'} ${b}`}**`
  );

  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot,
    time: 15000
  });

  let winner = null;

  collector.on('collect', async (msg) => {
    if (winner) return;
    if (msg.content.trim() !== String(answer)) return;

    winner = msg.author;
    const user = ensureUser(msg.author.id);
    user.stats.mathWins += 1;
    user.streak += 1;
    saveDb();

    const xp = getDifficultyBaseXp(difficulty) + user.streak * 10;
    await addXP(msg.author.id, xp);

    await channel.send(`🏆 ${msg.author} is correct! +${xp} XP 🎉`);
    collector.stop();
  });

  collector.on('end', async () => {
    if (!winner) {
      await channel.send(`⏰ No winner! The answer was **${answer}**.`);
    }
  });
}

// ======================
// 🔤 SCRAMBLE GAME
// ======================

async function startScrambleGame(channel, forcedDifficulty = null) {
  const difficulty = forcedDifficulty || getRandomDifficulty();
  const words = getScrambleWords(difficulty);
  const answer = randomItem(words).toLowerCase();
  const scrambled = scrambleWord(answer);

  await channel.send(
    `🎮 **MINIGAME TIME!**\n` +
    `🔤 **Word Scramble**\n` +
    `⚙️ Difficulty: **${difficulty.toUpperCase()}**\n\n` +
    `Unscramble: **${scrambled}**`
  );

  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot,
    time: 15000
  });

  let winner = null;

  collector.on('collect', async (msg) => {
    if (winner) return;
    if (msg.content.trim().toLowerCase() !== answer) return;

    winner = msg.author;
    const user = ensureUser(msg.author.id);
    user.stats.scrambleWins += 1;
    user.streak += 1;
    saveDb();

    const xp = getDifficultyBaseXp(difficulty) + user.streak * 10;
    await addXP(msg.author.id, xp);

    await channel.send(`🏆 ${msg.author} solved it! +${xp} XP 🎉`);
    collector.stop();
  });

  collector.on('end', async () => {
    if (!winner) {
      await channel.send(`⏰ No winner! The answer was **${answer}**.`);
    }
  });
}

// ======================
// 🧩 MEMORY GAME
// ======================

async function startMemoryGame(channel) {
  const emojis = ['🍎', '🍌', '🍇', '🍉'];
  const pairs = shuffle([...emojis, ...emojis]);

  const shown = pairs.map((emoji, index) => `**${index + 1}**:${emoji}`).join('  ');
  await channel.send(`🧠 **MEMORY GAME**\n\nMemorize this:\n\n${shown}`);
  await new Promise(resolve => setTimeout(resolve, 5000));

  const hidden = pairs.map((_, index) => `**${index + 1}**:❓`).join('  ');
  await channel.send(`❓ Now match a pair! Example: **1-5**\n\n${hidden}`);

  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot,
    time: 20000
  });

  let winner = null;

  collector.on('collect', async (msg) => {
    if (winner) return;

    const parts = msg.content.split('-');
    if (parts.length !== 2) return;

    const a = parseInt(parts[0], 10) - 1;
    const b = parseInt(parts[1], 10) - 1;

    if (Number.isNaN(a) || Number.isNaN(b)) return;
    if (a === b) return;
    if (!pairs[a] || !pairs[b]) return;

    if (pairs[a] === pairs[b]) {
      winner = msg.author;
      const user = ensureUser(msg.author.id);
      user.stats.memoryWins += 1;
      user.streak += 1;
      saveDb();

      await addXP(msg.author.id, CONFIG.XP.MEMORY);
      await giveAchievement(msg.author.id, 'MEMORY_WIN');

      await channel.send(`🧠 ${msg.author} found a match! +${CONFIG.XP.MEMORY} XP 🎉`);
      collector.stop();
    }
  });

  collector.on('end', async () => {
    if (!winner) {
      await channel.send('⏰ No one found a match!');
    }
  });
}

// ======================
// 🖱️ CLICK SPAM GAME
// ======================

async function startClickSpamGame(channel) {
  const startMsg = await channel.send(
    '🖱️ **CLICK SPAM GAME INCOMING!**\n\n' +
    'Click the button as many times as possible in **10 seconds**.\n' +
    'Top 3 players win XP! 🏆\n\n' +
    'Starting in...'
  );

  await new Promise(r => setTimeout(r, 1000));
  await startMsg.edit(`${startMsg.content}\n**3...**`);
  await new Promise(r => setTimeout(r, 1000));
  await startMsg.edit(`${startMsg.content}\n**2...**`);
  await new Promise(r => setTimeout(r, 1000));
  await startMsg.edit(`${startMsg.content}\n**1...**`);
  await new Promise(r => setTimeout(r, 1000));
  await startMsg.edit('🟢 **GO! CLICK NOW!**');

  const scores = {};

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('click_spam_button')
      .setLabel('CLICK!')
      .setStyle(ButtonStyle.Success)
  );

  const gameMsg = await channel.send({
    content: '🖱️ Spam the button!',
    components: [row]
  });

  const collector = gameMsg.createMessageComponentCollector({
    time: 10000
  });

  collector.on('collect', async (interaction) => {
    if (interaction.customId !== 'click_spam_button') return;
    scores[interaction.user.id] = (scores[interaction.user.id] || 0) + 1;
    await interaction.deferUpdate();
  });

  collector.on('end', async () => {
    const disabledRow = new ActionRowBuilder().addComponents(
      ButtonBuilder.from(row.components[0]).setDisabled(true)
    );
    await gameMsg.edit({ components: [disabledRow] });

    const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 3);

    if (sorted.length === 0) {
      await channel.send('😶 Nobody clicked...');
      return;
    }

    let text = '🖱️ **Top Clickers:**\n';
    for (const [index, [userId, clicks]] of sorted.entries()) {
      const medal = ['🥇', '🥈', '🥉'][index];
      const xp = [CONFIG.XP.CLICK_TOP1, CONFIG.XP.CLICK_TOP2, CONFIG.XP.CLICK_TOP3][index];
      text += `${medal} <@${userId}> — ${clicks} clicks (+${xp} XP)\n`;

      const user = ensureUser(userId);
      user.stats.clickWins += 1;
      saveDb();
      await addXP(userId, xp);
    }

    await channel.send(text);
  });
}

// ======================
// ⚔️ CLUTCH CHALLENGE
// ======================

async function startClutchGame(channel, forcedDifficulty = null) {
  const difficulty = forcedDifficulty || getRandomDifficulty();
  const pool = getClutchPool(difficulty);

  if (pool.length === 0) {
    return channel.send(`⚠️ No clutch questions found for **${difficulty}** difficulty.`);
  }

  const game = randomItem(pool);
  await channel.send(
    `⚔️ **CLUTCH CHALLENGE!**\n` +
    `⚙️ Difficulty: **${difficulty.toUpperCase()}**\n\n` +
    `${game.question}\n\n` +
    `${game.options.join('\n')}\n\n` +
    `⏳ Answer with **A**, **B** or **C**!`
  );

  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot,
    time: 15000
  });

  let winner = null;

  collector.on('collect', async (msg) => {
    if (winner) return;
    if (msg.content.trim().toLowerCase() !== game.answer.toLowerCase()) return;

    winner = msg.author;
    const user = ensureUser(msg.author.id);
    user.stats.clutchWins += 1;
    user.streak += 1;
    saveDb();

    const xp = CONFIG.XP.CLUTCH[difficulty] || 60;
    await addXP(msg.author.id, xp);
    await giveAchievement(msg.author.id, 'CLUTCH_WIN');

    await channel.send(`🏆 ${msg.author} clutched it! +${xp} XP 🔥`);
    collector.stop();
  });

  collector.on('end', async () => {
    if (!winner) {
      await channel.send(`⏰ No winner! The correct answer was **${game.answer.toUpperCase()}**.`);
    }
  });
}

// ======================
// ⌨️ TYPING GAME
// ======================

async function startTypingGame(channel) {
  const sentence = randomItem(getTypingSentences());

  await channel.send(`⚠️ A typing challenge is starting in ${CONFIG.GAME.TYPING_WARNING_SECONDS} seconds...`);
  await new Promise(resolve => setTimeout(resolve, CONFIG.GAME.TYPING_WARNING_SECONDS * 1000));

  await channel.send(`⌨️ **TYPE THIS EXACTLY:**\n\n\`${sentence}\``);

  const winners = [];
  const collector = channel.createMessageCollector({
    filter: msg => !msg.author.bot && msg.content === sentence,
    time: 15000
  });

  collector.on('collect', async (msg) => {
    if (winners.find(w => w.id === msg.author.id)) return;
    winners.push(msg.author);

    if (winners.length >= 3) collector.stop();
  });

  collector.on('end', async () => {
    if (winners.length === 0) {
      await channel.send('😅 No one typed it correctly!');
      return;
    }

    let result = '🏆 **Typing Results**\n\n';

    for (const [index, user] of winners.entries()) {
      result += `${index + 1}. ${user}\n`;

      const xp = [CONFIG.XP.TYPING_TOP1, CONFIG.XP.TYPING_TOP2, CONFIG.XP.TYPING_TOP3][index] || 10;
      const data = ensureUser(user.id);
      data.stats.typingWins += 1;
      saveDb();
      await addXP(user.id, xp);
    }

    await channel.send(result);
  });
}

// ======================
// 🃏 BLACKJACK
// ======================

const blackjackGames = new Map();

function drawCard() {
  return randomInt(1, 10);
}

function calculateTotal(cards) {
  let total = cards.reduce((sum, card) => sum + card, 0);
  let aces = cards.filter(card => card === 1).length;

  while (aces > 0 && total + 10 <= 21) {
    total += 10;
    aces--;
  }

  return total;
}

async function startBlackjackGame(channel) {
  const joinMsg = await channel.send('🃏 **Blackjack starting!**\nReact with 🎮 to join!');
  await joinMsg.react('🎮');

  await new Promise(resolve => setTimeout(resolve, CONFIG.GAME.JOIN_SECONDS * 1000));

  const reaction = joinMsg.reactions.cache.get('🎮');
  const users = reaction
    ? [...reaction.users.cache.filter(u => !u.bot).values()]
    : [];

  if (users.length === 0) {
    await channel.send('😅 No players joined Blackjack.');
    return;
  }

  const player = users[0];
  const playerCards = [drawCard(), drawCard()];
  const dealerCards = [drawCard(), drawCard()];
  const playerTotal = calculateTotal(playerCards);

  const gameId = `blackjack_${Date.now()}_${player.id}`;
  blackjackGames.set(gameId, {
    playerId: player.id,
    playerCards,
    dealerCards,
    finished: false,
    doubled: false
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`bj_hit_${gameId}`).setLabel('➕ Hit').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`bj_stand_${gameId}`).setLabel('✋ Stand').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`bj_double_${gameId}`).setLabel('💰 Double Down').setStyle(ButtonStyle.Danger)
  );

  await channel.send({
    content:
      `🃏 **Blackjack Started!**\n\n` +
      `${player}, your turn!\n\n` +
      `Your cards: [${playerCards.join(', ')}]\n` +
      `Total: **${playerTotal}**\n` +
      `Dealer shows: **${dealerCards[0]}**`,
    components: [row]
  });
}

async function finishBlackjack(channel, gameId) {
  const game = blackjackGames.get(gameId);
  if (!game || game.finished) return;

  game.finished = true;

  let playerTotal = calculateTotal(game.playerCards);
  let dealerTotal = calculateTotal(game.dealerCards);

  while (dealerTotal < 17) {
    game.dealerCards.push(drawCard());
    dealerTotal = calculateTotal(game.dealerCards);
  }

  let resultText = '';
  let xpReward = 0;
  const user = ensureUser(game.playerId);

  const isBlackjack = playerTotal === 21 && game.playerCards.length === 2;

  if (playerTotal > 21) {
    resultText = '💀 You busted!';
  } else if (dealerTotal > 21 || playerTotal > dealerTotal) {
    resultText = '🏆 You win!';
    xpReward = isBlackjack ? CONFIG.XP.BLACKJACK_BLACKJACK : CONFIG.XP.BLACKJACK_WIN;
    if (game.doubled) xpReward *= 2;
    user.stats.blackjackWins += 1;
    await addXP(game.playerId, xpReward);
  } else if (playerTotal === dealerTotal) {
    resultText = '⚖️ Push!';
    xpReward = CONFIG.XP.BLACKJACK_PUSH;
    await addXP(game.playerId, xpReward);
  } else {
    resultText = '😔 Dealer wins!';
  }

  saveDb();

  await channel.send(
    `🃏 **Blackjack Results**\n\n` +
    `<@${game.playerId}>: [${game.playerCards.join(', ')}] = **${playerTotal}**\n` +
    `Dealer: [${game.dealerCards.join(', ')}] = **${dealerTotal}**\n\n` +
    `${resultText}${xpReward > 0 ? ` (+${xpReward} XP)` : ''}`
  );

  blackjackGames.delete(gameId);
}

// ======================
// ⚔️ PVP SYSTEM
// ======================

const pvpGames = new Map();

function hypeMessage(type) {
  const critMessages = [
    '💥 THE CROWD ERUPTS!',
    '⚡ WHAT A CRITICAL HIT!!',
    '🔥 INSANE DAMAGE!!'
  ];
  const comboMessages = [
    '🔥 THE COMBO IS BUILDING!',
    '👀 THE CROWD IS GOING CRAZY!',
    '⚔️ MOMENTUM SHIFT!!'
  ];
  const finishMessages = [
    '🏟️ THE ARENA EXPLODES!!',
    '💀 IT’S OVER!!',
    '🏆 WHAT A FINISH!!'
  ];

  if (type === 'crit') return randomItem(critMessages);
  if (type === 'combo') return randomItem(comboMessages);
  return randomItem(finishMessages);
}

async function sendPvPRules(channel) {
  await channel.send(
    `⚔️ **FINAL BOSS EVENT INCOMING!**\n\n` +
    `👥 A 1v1 duel will start soon!\n\n` +
    `📜 **How it works:**\n` +
    `- 2 players will be selected\n` +
    `- Turn-based PvP battle\n` +
    `- First to reduce opponent HP to 0 wins\n\n` +
    `⚔️ **Actions each turn:**\n` +
    `A) Attack → deals damage (can combo 🔥)\n` +
    `B) Block → reduces damage & resets combo 🛡️\n` +
    `C) Heal → small HP restore ❤️\n\n` +
    `💥 **Special mechanics:**\n` +
    `- 25% chance for CRITICAL hits (x2 damage)\n` +
    `- Combo increases damage each hit 🔥\n` +
    `- Higher combos = more damage\n\n` +
    `⏱️ React ⚔️ to join the fight!\n\n` +
    `Good luck...`
  );
}

async function startPvpEvent(channel) {
  await sendPvPRules(channel);

  const joinMsg = await channel.send('⚔️ **React with ⚔️ to join the battle!**');
  await joinMsg.react('⚔️');

  await new Promise(resolve => setTimeout(resolve, CONFIG.GAME.JOIN_SECONDS * 1000));

  const reaction = joinMsg.reactions.cache.get('⚔️');
  const players = reaction
    ? [...reaction.users.cache.filter(u => !u.bot).values()]
    : [];

  if (players.length < 2) {
    await channel.send('⚠️ Not enough warriors... ⚔️\n🎮 Switching to another challenge!');
    return startTypingGame(channel);
  }

  const shuffled = shuffle(players);
  const duelCount = Math.floor(shuffled.length / 2);
  const duels = [];

  for (let i = 0; i < duelCount * 2; i += 2) {
    duels.push([shuffled[i], shuffled[i + 1]]);
  }

  if (shuffled.length % 2 === 1) {
    await channel.send(`😅 ${shuffled[shuffled.length - 1]} has no opponent this round!`);
  }

  let duelText = '⚔️ **DUELS STARTING!**\n\n';
  duels.forEach((duel, index) => {
    duelText += `🔥 Duel ${index + 1}: ${duel[0]} vs ${duel[1]}\n`;
  });
  await channel.send(duelText);

  for (const [p1, p2] of duels) {
    await createPvpDuel(channel, p1, p2);
  }
}

async function createPvpDuel(channel, p1, p2) {
  const gameId = `pvp_${Date.now()}_${p1.id}_${p2.id}`;

  pvpGames.set(gameId, {
    id: gameId,
    channelId: channel.id,
    p1: {
      id: p1.id,
      hp: CONFIG.PVP.STARTING_HP,
      combo: 0,
      block: 0
    },
    p2: {
      id: p2.id,
      hp: CONFIG.PVP.STARTING_HP,
      combo: 0,
      block: 0
    },
    currentTurn: p1.id,
    finished: false
  });

  await sendPvpTurnMessage(channel, gameId);
}

async function sendPvpTurnMessage(channel, gameId) {
  const game = pvpGames.get(gameId);
  if (!game || game.finished) return;

  const current = game.currentTurn === game.p1.id ? game.p1 : game.p2;
  const opponent = game.currentTurn === game.p1.id ? game.p2 : game.p1;

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pvp_attack_${gameId}`)
      .setLabel('⚔️ Attack')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`pvp_block_${gameId}`)
      .setLabel('🛡️ Block')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`pvp_heal_${gameId}`)
      .setLabel('❤️ Heal')
      .setStyle(ButtonStyle.Success)
  );

  await channel.send({
    content:
      `⚔️ **${`<@${game.p1.id}>`} vs ${`<@${game.p2.id}>`}**\n\n` +
      `❤️ <@${game.p1.id}>: **${game.p1.hp} HP**\n` +
      `❤️ <@${game.p2.id}>: **${game.p2.hp} HP**\n\n` +
      `🔥 Combo <@${game.p1.id}>: **${game.p1.combo}x**\n` +
      `🔥 Combo <@${game.p2.id}>: **${game.p2.combo}x**\n\n` +
      `👉 It is <@${current.id}>'s turn.`,
    components: [row]
  });

  opponent.block = 0;
}

async function finishPvpGame(channel, gameId, winnerId, loserId, critKill = false) {
  const game = pvpGames.get(gameId);
  if (!game || game.finished) return;

  game.finished = true;

  const winner = ensureUser(winnerId);
  const loser = ensureUser(loserId);

  winner.stats.pvpWins += 1;
  loser.stats.pvpLosses += 1;
  saveDb();

  await addXP(winnerId, CONFIG.XP.PVP_WIN);
  await addXP(loserId, CONFIG.XP.PVP_LOSE);

  updatePvpWinStreak(winnerId);
  resetPvpWinStreak(loserId);

  if (critKill) await giveAchievement(winnerId, 'CRIT_KILL');

  await channel.send('🏁 Finisher loading...');
  await new Promise(r => setTimeout(r, 400));
  await channel.send('⚔️ FINAL HIT INCOMING!');
  await new Promise(r => setTimeout(r, 500));
  await channel.send('💥💥💥 K.O.!');
  await channel.send(hypeMessage('finish'));

  await channel.send(
    `🏆 **<@${winnerId}> WINS THE FINAL BOSS!** 🔥 +${CONFIG.XP.PVP_WIN} XP\n` +
    `😔 <@${loserId}> gets +${CONFIG.XP.PVP_LOSE} XP for participating.`
  );

  pvpGames.delete(gameId);
}

// ======================
// 🎛️ SLASH COMMANDS
// ======================

const commands = [
  new SlashCommandBuilder()
    .setName('start-minigame')
    .setDescription('Staff only: start a minigame')
    .addStringOption(option =>
      option
        .setName('difficulty')
        .setDescription('Choose a difficulty (optional)')
        .setRequired(false)
        .addChoices(
          { name: 'Easy', value: 'easy' },
          { name: 'Medium', value: 'medium' },
          { name: 'Hard', value: 'hard' }
        )
    ),
  new SlashCommandBuilder()
    .setName('minigame-lb')
    .setDescription('Show the top 10 minigame leaderboard'),
  new SlashCommandBuilder()
    .setName('minig-profile')
    .setDescription('View a minigame profile')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('The user to view')
        .setRequired(false)
    )
].map(command => command.toJSON());

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(CONFIG.TOKEN);
  await rest.put(
    Routes.applicationCommands(CONFIG.CLIENT_ID),
    { body: commands }
  );
  console.log('✅ Slash commands registered');
}

// ======================
// 🖱️ BUTTON INTERACTIONS
// ======================

client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'start-minigame') {
        const member = interaction.member;
        const allowed = member.roles.cache.some(role => CONFIG.STAFF_ROLE_IDS.includes(role.id));

        if (!allowed) {
          return interaction.reply({
            content: '❌ You are not allowed to use this command.',
            ephemeral: true
          });
        }

        const difficulty = interaction.options.getString('difficulty');

        await interaction.reply(
          difficulty
            ? `🎮 Starting a **${difficulty}** minigame!`
            : '🎮 Starting a random minigame!'
        );

        const channel = await client.channels.fetch(CONFIG.CHANNELS.MINIGAME);

        if (!difficulty) {
          await startRandomMinigame();
          return;
        }

        minigameRunning = true;
        try {
          await sendGameWarning(channel);
          await new Promise(resolve => setTimeout(resolve, CONFIG.GAME.WARNING_SECONDS * 1000));

          const difficultyGames = [
            () => startQuizGame(channel, difficulty),
            () => startMathGame(channel, difficulty),
            () => startScrambleGame(channel, difficulty),
            () => startClutchGame(channel, difficulty)
          ];

          await randomItem(difficultyGames)();
        } finally {
          minigameRunning = false;
        }
      }

      if (interaction.commandName === 'minigame-lb') {
        const sorted = Object.entries(db.users)
          .sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0))
          .slice(0, 10);

        if (sorted.length === 0) {
          return interaction.reply('📊 No players yet!');
        }

        const embed = new EmbedBuilder()
          .setTitle('🏆 Minigame Leaderboard')
          .setColor(0xFFD700)
          .setDescription(buildMinigameLeaderboardDescription(sorted, interaction.user.id))
          .setFooter({ text: 'Keep grinding to reach #1 🔥' });

        return interaction.reply({ embeds: [embed] });
      }

      if (interaction.commandName === 'minig-profile') {
        const target = interaction.options.getUser('user') || interaction.user;
        const userData = ensureUser(target.id);

        const allSorted = Object.entries(db.users)
          .sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0));
        const rankPosition = allSorted.findIndex(([id]) => id === target.id) + 1;

        const achievementsList = userData.achievements.length
          ? userData.achievements.map(key => ACHIEVEMENTS[key]?.name || key).slice(0, 8).join('\n')
          : 'None yet';

        const embed = new EmbedBuilder()
          .setTitle(`👤 ${target.username}'s Profile`)
          .setColor(0x00BFFF)
          .setThumbnail(target.displayAvatarURL())
          .addFields(
            { name: '📈 Level', value: `${userData.level}`, inline: true },
            { name: '✨ XP', value: `${userData.xp}`, inline: true },
            { name: '🏅 Rank Tier', value: getRankName(userData.level), inline: true },
            { name: '🏆 Global Rank', value: `#${rankPosition || 'N/A'}`, inline: true },
            { name: '🔥 Streak', value: `${userData.streak} → ${getStreakBadge(userData.streak)}`, inline: true },
            { name: '⚔️ PvP Streak', value: `${userData.pvpStreak}`, inline: true },
            {
              name: '⚔️ PvP Stats',
              value:
                `Wins: ${userData.stats.pvpWins}\n` +
                `Losses: ${userData.stats.pvpLosses}`,
              inline: true
            },
            {
              name: '🎮 Minigame Stats',
              value:
                `Quiz: ${userData.stats.quizWins}\n` +
                `Scramble: ${userData.stats.scrambleWins}\n` +
                `Math: ${userData.stats.mathWins}\n` +
                `Memory: ${userData.stats.memoryWins}\n` +
                `Typing: ${userData.stats.typingWins}\n` +
                `Blackjack: ${userData.stats.blackjackWins}\n` +
                `Clutch: ${userData.stats.clutchWins}`,
              inline: true
            },
            {
              name: '🏅 Achievements',
              value: achievementsList,
              inline: false
            }
          )
          .setFooter({ text: 'Minigame System Profile' });

        return interaction.reply({ embeds: [embed] });
      }
    }

    if (interaction.isButton()) {
      // Click spam
      if (interaction.customId === 'click_spam_button') {
        return;
      }

      // Blackjack
      if (interaction.customId.startsWith('bj_')) {
        const [, action, ...rest] = interaction.customId.split('_');
        const gameId = rest.join('_');
        const game = blackjackGames.get(gameId);

        if (!game || game.finished) {
          return interaction.reply({ content: '❌ This Blackjack game is no longer active.', ephemeral: true });
        }

        if (interaction.user.id !== game.playerId) {
          return interaction.reply({ content: '❌ You are not in this Blackjack game!', ephemeral: true });
        }

        if (action === 'hit') {
          game.playerCards.push(drawCard());
          const total = calculateTotal(game.playerCards);

          await interaction.reply(`➕ ${interaction.user} drew a card.\nYour cards: [${game.playerCards.join(', ')}]\nTotal: **${total}**`);

          if (total > 21) {
            const channel = await client.channels.fetch(CONFIG.CHANNELS.MINIGAME);
            await finishBlackjack(channel, gameId);
          }
          return;
        }

        if (action === 'stand') {
          await interaction.reply(`✋ ${interaction.user} stands!`);
          const channel = await client.channels.fetch(CONFIG.CHANNELS.MINIGAME);
          await finishBlackjack(channel, gameId);
          return;
        }

        if (action === 'double') {
          if (game.playerCards.length !== 2) {
            return interaction.reply({ content: '❌ Double Down is only available on your first move.', ephemeral: true });
          }

          game.doubled = true;
          game.playerCards.push(drawCard());
          const total = calculateTotal(game.playerCards);

          await interaction.reply(
            `💰 ${interaction.user} used Double Down!\n` +
            `Your cards: [${game.playerCards.join(', ')}]\n` +
            `Total: **${total}**`
          );

          const channel = await client.channels.fetch(CONFIG.CHANNELS.MINIGAME);
          await finishBlackjack(channel, gameId);
          return;
        }
      }

      // PvP
      if (interaction.customId.startsWith('pvp_')) {
        const parts = interaction.customId.split('_');
        const action = parts[1];
        const gameId = parts.slice(2).join('_');
        const game = pvpGames.get(gameId);

        if (!game || game.finished) {
          return interaction.reply({ content: '❌ This PvP duel is no longer active.', ephemeral: true });
        }

        if (interaction.user.id !== game.currentTurn) {
          return interaction.reply({ content: '❌ It is not your turn!', ephemeral: true });
        }

        const channel = await client.channels.fetch(game.channelId);
        const attacker = game.currentTurn === game.p1.id ? game.p1 : game.p2;
        const defender = game.currentTurn === game.p1.id ? game.p2 : game.p1;

        if (action === 'attack') {
          let damage = randomInt(CONFIG.PVP.ATTACK_MIN, CONFIG.PVP.ATTACK_MAX);
          let isCrit = Math.random() < CONFIG.PVP.CRIT_CHANCE;

          damage = Math.floor(damage * (1 + attacker.combo * 0.25));

          if (defender.block > 0) {
            damage = Math.max(0, damage - defender.block);
          }

          if (isCrit) {
            damage *= 2;
          }

          defender.hp -= damage;
          attacker.combo += 1;
          defender.combo = 0;

          await interaction.reply(`⚔️ ${interaction.user} attacks for **${damage} damage!**\n🔥 Combo: **${attacker.combo}x**`);

          if (isCrit) {
            await channel.send('💥 **CRITICAL HIT!**');
            await channel.send(hypeMessage('crit'));
          }

          if ([2, 3, 5].includes(attacker.combo)) {
            await channel.send(`🔥 COMBO x${attacker.combo}!`);
            await channel.send(hypeMessage('combo'));
          }

          if (attacker.combo === 5) {
            await giveAchievement(attacker.id, 'COMBO_5');
          }

          if (defender.hp <= 0) {
            await finishPvpGame(channel, gameId, attacker.id, defender.id, isCrit);
            return;
          }

          game.currentTurn = defender.id;
          await sendPvpTurnMessage(channel, gameId);
          return;
        }

        if (action === 'block') {
          attacker.block = randomInt(5, 12);
          attacker.combo = 0;

          await interaction.reply(`🛡️ ${interaction.user} blocks and will reduce the next attack by **${attacker.block}**! Combo reset ❌`);

          game.currentTurn = defender.id;
          await sendPvpTurnMessage(channel, gameId);
          return;
        }

        if (action === 'heal') {
          const heal = randomInt(CONFIG.PVP.HEAL_MIN, CONFIG.PVP.HEAL_MAX);
          attacker.hp += heal;
          attacker.combo = Math.max(0, attacker.combo - 1);

          await interaction.reply(`❤️ ${interaction.user} heals for **${heal} HP!** (-1 combo)`);

          game.currentTurn = defender.id;
          await sendPvpTurnMessage(channel, gameId);
        }
      }
    }
  } catch (error) {
    console.error('Interaction error:', error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '❌ Something went wrong.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ======================
// 🚀 STARTUP
// ======================

client.once('ready', async () => {
  console.log(`✅ Bot is online as ${client.user.tag}`);
  try {
    await registerCommands();
  } catch (error) {
    console.error('Command registration failed:', error);
  }
});

client.login(CONFIG.TOKEN);
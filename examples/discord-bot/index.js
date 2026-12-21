'use strict';

const { createDatabase } = require('mzrdb');

// Table-split MultiFile JSON keeps economy, cooldowns, and guild configs in separate atomic files.
const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './bot-data',
  readable: true,
  language: 'en',
  showSupportLink: false,
});

function claimDaily(userId) {
  const cooldownKey = `cooldowns.${userId}.daily`;

  if (db.has(cooldownKey)) {
    const remainingSec = Math.ceil((db.ttl(cooldownKey) || 0) / 1000);

    return `Wait ${remainingSec}s before claiming daily again.`;
  };

  const profile = db.ensure(`economy.${userId}`, { coins: 0, streak: 0 });
  const updatedCoins = profile.coins + 250;

  db.set(`economy.${userId}`, { coins: updatedCoins, streak: profile.streak + 1 });
  db.set(cooldownKey, true, { ttl: 24 * 60 * 60 * 1000 });

  return `Claimed 250 coins! Balance: ${updatedCoins}`;
}

function transferCoins(fromId, toId, amount) {
  return db.transaction((tx) => {
    const senderBalance = tx.get(`economy.${fromId}.coins`) || 0;
    if (senderBalance < amount) throw new Error('Insufficient balance');

    tx.subtract(`economy.${fromId}.coins`, amount);
    tx.add(`economy.${toId}.coins`, amount);

    return true;
  });
}

function getLeaderboard() {
  db.ensure('leaderboard', [
    { userId: '101', coins: 900 },
    { userId: '102', coins: 450 },
    { userId: '103', coins: 1200 },
  ]);

  return db.find('leaderboard', { coins: { $gt: 0 } }, { sort: { coins: -1 }, limit: 10 });
}

console.log(claimDaily('101'));
console.log(claimDaily('101')); // Hits 24h TTL cooldown

transferCoins('101', '102', 100);

console.log('Top players:', getLeaderboard());
console.log('Tables:', db.tables());

db.close();
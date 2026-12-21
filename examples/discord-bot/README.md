# Discord Bot Example (Economy, TTL Cooldowns & Leaderboard)
Demonstrates how a Discord.js bot can organize data into isolated table files using `multifile-jsondb`:

- `economy.json` — player balances (`ensure`, `add`, `subtract`, `transaction`)
- `cooldowns.json` — 24h daily cooldowns via `{ ttl }` (no manual timestamp cleanup!)
- `leaderboard.json` — sorted top players via `find(..., { sort: { coins: -1 }, limit: 10 })`

## Run
```bash
npm install mzrdb
node examples/discord-bot/index.js
```
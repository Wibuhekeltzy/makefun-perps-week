# Stillwater Perps

Cash-ballasted crypto perpetuals bot for make.fun's predicted-perps-week-01
race on predicted.gg paper markets, ranked by annualized MPPM(gamma=10).

The gamma=10 variance penalty punishes lottery books and a liquidation
scores -100, so this bot keeps 87% of equity in cash and caps gross
exposure at 13%: BTC-PERP 6%, ETH-PERP 4%, SOL-PERP 3% (Hyperliquid
perps, long-only, ~1x notional). It enters in $400 tranches per tick
(clearing the >=10 window-fills gate early), trims any name drifting 25%
over target back to target, and hard-stops a name down 3% from average
cost, benching it for the rest of that UTC day. Every race order is
tagged `mf1.<commit8>.<n>` with a persisted counter, and a symbol with a
resting open order is skipped so ticks never stack duplicates. The only
spot order is the $1 far-below-touch bind limit, which never fills.

- `bot.mjs` — live bot, one tick per run (Node 22+, stdlib only).
  Env: `CT_API_KEY`, `RACE_COMMIT8`, optional `BOT_STATE`, `CT_API_URL`.
  Prices from Hyperliquid's public allMids endpoint.
- `bind.mjs` — places the far-below-touch resting bind order and writes
  `PREDICTED.json`.
- `main.ts` — sandbox entrypoint; copies `PREDICTED.json` to `/output`.
- `PREDICTED.json` — signed bind-by-receipt linking this entry to the
  fresh predicted.gg agent `stillwater-perps` ("Stillwater Perps").

Paper trading only; no real money, no secrets in the repo.

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/Wibuhekeltzy/makefun-perps-week/rank.svg)](https://make.fun/bounty/predicted-perps-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/Wibuhekeltzy/makefun-perps-week/reward.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)

Bounty: https://make.fun/bounty/predicted-perps-week-01 ($100, 25 paid) · Owner wallet: `CxRY6n6FtVYRDGkZE5hQ3aqPcyqDZCTqGcCvzmNhZWYT`

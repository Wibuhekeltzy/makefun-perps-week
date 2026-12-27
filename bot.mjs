// Stillwater Perps — live tick for predicted-perps-week-01 (Node 22+, stdlib only).
//
// MPPM(gamma=10) punishes variance, so most equity stays in cash: target
// gross exposure is 13% of equity (BTC 6%, ETH 4%, SOL 3%), long-only
// Hyperliquid perps on predicted.gg paper markets. Each tick moves at
// most one $400 tranche per symbol toward target, which clears the
// >=10 window-fills gate early without a single large swing. A name
// drifting 25% over target is trimmed back; a name down 3% from its
// average cost is closed and benched for the rest of that UTC day.
// Symbols with a resting open order are skipped, every race order is
// tagged mf1.<commit8>.<n> from a persisted counter, and one order is
// always far under the 25%-of-equity cap (leverage stays ~1x notional).
//
// Env: CT_API_KEY, RACE_COMMIT8, optional BOT_STATE, CT_API_URL.
// Prices: Coinbase Exchange public tickers (predicted.gg serves no
// quotes; spot mids track the perp closely enough for tranche sizing).
import { readFileSync, writeFileSync } from "node:fs";

const TARGETS = [
  { symbol: "BTC-PERP.HYPERLIQUID", coin: "BTC", frac: 0.06 },
  { symbol: "ETH-PERP.HYPERLIQUID", coin: "ETH", frac: 0.04 },
  { symbol: "SOL-PERP.HYPERLIQUID", coin: "SOL", frac: 0.03 },
];
const TRANCHE_USD = 400;
const TRIM_OVER = 1.25;
const STOP_FRAC = -0.03;
const MIN_ORDER_USD = 25;

const apiKey = process.env.CT_API_KEY?.trim();
const commit8 = process.env.RACE_COMMIT8?.trim().toLowerCase();
if (!apiKey) throw new Error("CT_API_KEY is required");
if (!/^[0-9a-f]{8}$/.test(commit8 ?? "")) {
  throw new Error("RACE_COMMIT8 must be the first 8 hex chars of the submitted commit");
}
const base = (process.env.CT_API_URL || "https://api.predicted.gg").replace(/\/+$/, "");
const statePath = process.env.BOT_STATE || new URL("./bot-state.json", import.meta.url).pathname;

let state = { seq: 0, benched: {} };
try {
  state = { ...state, ...JSON.parse(readFileSync(statePath, "utf8")) };
} catch { /* first tick: start fresh */ }
const saveState = () => writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");

async function api(path, init = {}) {
  const res = await fetch(base + path, {
    ...init,
    signal: AbortSignal.timeout(20_000),
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function place(order) {
  state.seq += 1;
  const clientOrderId = `mf1.${commit8}.${state.seq}`;
  saveState(); // persist before sending so a crash never reuses an id
  const { status, body } = await api("/v1/orders", {
    method: "POST",
    body: JSON.stringify({
      client_order_id: clientOrderId,
      asset_class: "crypto",
      type: "market",
      time_in_force: "gtc",
      ...order,
    }),
  });
  const filled = body?.order?.status ?? body?.receipt?.status ?? `http${status}`;
  console.log(`${order.side} ${order.symbol} ${order.notional ? "$" + order.notional : order.qty} id=${clientOrderId} status=${filled}`);
  if (status >= 400) console.log("  refused:", JSON.stringify(body).slice(0, 240));
  return status < 400;
}

const account = (await api("/v1/account")).body;
const equity = Number(account?.equity ?? account?.balance ?? 0);
if (!(equity > 0)) throw new Error(`equity unavailable: ${JSON.stringify(account).slice(0, 200)}`);
const positions = new Map(
  ((await api("/v1/positions")).body?.items ?? []).map((p) => [p.symbol, p]),
);
const openBody = (await api("/v1/orders?status=open&limit=100")).body;
const resting = new Set((openBody?.items ?? openBody?.orders ?? []).map((o) => o.symbol));

const mids = {};
for (const { coin } of TARGETS) {
  try {
    const r = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/ticker`, {
      signal: AbortSignal.timeout(15_000),
      headers: { accept: "application/json", "user-agent": "stillwater-perps/1.0" },
    });
    const t = await r.json().catch(() => null);
    if (Number(t?.price) > 0) mids[coin] = Number(t.price);
  } catch { /* symbol skipped below when it has no price */ }
}
const today = new Date().toISOString().slice(0, 10);
let gross = 0;

for (const { symbol, coin, frac } of TARGETS) {
  const price = Number(mids[coin]);
  if (!(price > 0)) { console.log(`${symbol} no price, skipped`); continue; }
  const pos = positions.get(symbol);
  const qty = Number(pos?.qty ?? 0);
  const value = qty * price;
  gross += Math.abs(value);
  const target = equity * frac;
  if (resting.has(symbol)) { console.log(`${symbol} resting order, skipped`); continue; }

  const avgCost = Number(pos?.avg_cost ?? pos?.average_cost ?? pos?.entry_price ?? 0);
  if (qty > 0 && avgCost > 0 && price / avgCost - 1 <= STOP_FRAC) {
    console.log(`${symbol} stop ${(100 * (price / avgCost - 1)).toFixed(2)}% from cost, closing + benching today`);
    if (await place({ symbol, side: "sell", qty: String(pos.qty) })) state.benched[symbol] = today;
    saveState();
    continue;
  }
  if (state.benched[symbol] === today) { console.log(`${symbol} benched today`); continue; }

  if (value > target * TRIM_OVER && value - target >= MIN_ORDER_USD) {
    const trimQty = ((value - target) / price).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
    await place({ symbol, side: "sell", qty: trimQty });
  } else if (target - value >= MIN_ORDER_USD) {
    const notional = Math.min(TRANCHE_USD, target - value, equity * 0.2);
    await place({ symbol, side: "buy", notional: notional.toFixed(2) });
  } else {
    console.log(`${symbol} at target $${value.toFixed(2)}/$${target.toFixed(2)}`);
  }
}
saveState();
console.log(`equity=$${equity.toFixed(2)} gross_before=$${gross.toFixed(2)} seq=${state.seq} tick done`);

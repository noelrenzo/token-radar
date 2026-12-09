/** A reproducible value model and research plan for the frozen token-radar snapshot. */
export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[] }
export interface ModelConstants {
  peer_min_multiple: number; peer_max_multiple: number; category_min_peers: number; category_prior_peers: number;
  growth_floor: number; growth_cap: number; growth_weight: number; early_rows: number; live_rows: number;
  bootstrap_replicates: number; bootstrap_interval: number;
}
export const MODEL: ModelConstants = {
  peer_min_multiple: 0.02, peer_max_multiple: 2, category_min_peers: 5, category_prior_peers: 8,
  growth_floor: -50, growth_cap: 100, growth_weight: 0.12, early_rows: 160, live_rows: 24,
  bootstrap_replicates: 250, bootstrap_interval: 0.8,
};
export const MODEL_VERSION = 'peer-age-bootstrap-2';
const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const GAS_ESTIMATES = { ethereum_l1: 8, evm_l2: 0.15, polygon: 0.08, solana: 0.03, bnb_chain: 0.12, avalanche: 0.25, sui_aptos: 0.05, tron: 0.5, other: 1 };
const round = (n: number) => Math.round(n);
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export interface AgeValidation {
  sample_size: number;
  median_abs_error_pct_no_age: number | null;
  median_abs_error_pct_with_age: number | null;
  spearman_no_age: number | null;
  spearman_with_age: number | null;
  age_improved_median_error: boolean | null;
  age_improved_rank_correlation: boolean | null;
}
export interface AgeFit { beta: number; center_log_age: number; center_age_days: number; sample_size: number; r_squared: number | null }
export interface PeerModel {
  category: string; category_peers: number; category_median: number; category_p25: number; category_p75: number;
  global_peers: number; peers_used: number; peer_basis: 'category' | 'global'; global_median: number;
  global_p25: number; global_p75: number; blend_weight: number; selected_multiple: number;
  growth_pct: number; growth_multiplier: number; days_since_listed: number | null; age_multiplier: number;
  age_beta: number; implied_value_usd: number; implied_low_usd: number; implied_high_usd: number;
  confidence: 'High' | 'Medium' | 'Low'; bootstrap_rank_low: number; bootstrap_rank_high: number;
}
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null; gecko_id: string | null;
  symbol: string | null; token_status: 'no token recorded'; age_days: number | null;
  days_since_listed: number | null; implied_value_usd: number; model: PeerModel; farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null; age_days: number | null;
  days_since_listed: number | null; implied_value_usd: number; implied_low_usd: number; implied_high_usd: number;
  peer_multiple: number; peer_count: number; peer_basis: 'category' | 'global'; confidence: 'High' | 'Medium' | 'Low';
  rank_low: number; rank_high: number; age_multiplier: number; is_watchlist: boolean; farm_steps: string[];
}
export interface LiveRow { slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; mcap_usd: number | null; change_7d: number | null }
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model: ModelConstants; model_version: string;
  watchlist_size: number; board_size: number; early_size: number; live_size: number; peer_count: number;
  global_multiple: number; category_peer_counts: Record<string, number>; age_fit: AgeFit; age_validation: AgeValidation;
  bootstrap: { replicates: number; seed: string; interval_percent: number }; rows: RadarRow[]; live: LiveRow[];
  gas_estimates: Record<string, number>;
}
export class SnapshotError extends Error { constructor(message: string) { super(message); this.name = 'SnapshotError'; } }

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (!listedAt) return null;
  const as = Date.parse(`${asOf}T00:00:00Z`), listed = Date.parse(`${listedAt}T00:00:00Z`);
  return Number.isFinite(as) && Number.isFinite(listed) ? Math.max(0, Math.floor((as - listed) / DAY_MS)) : null;
}
function median(sorted: number[]): number {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
function percentile(sorted: number[], q: number): number {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))]! : 0;
}
interface Cohort { values: number[]; median: number; p25: number; p75: number }
interface PeerRecord { p: SnapshotProtocol; ratio: number; days: number | null }
interface PeerData { global: Cohort; categories: Map<string, Cohort>; records: PeerRecord[] }
function cohort(values: number[]): Cohort {
  const sorted = values.slice().sort((a, b) => a - b);
  return { values: sorted, median: median(sorted), p25: percentile(sorted, 0.25), p75: percentile(sorted, 0.75) };
}
function categoryOf(p: SnapshotProtocol): string { return p.category?.trim() || 'Uncategorized'; }
function makePeerData(records: PeerRecord[]): PeerData {
  const grouped = new Map<string, number[]>();
  for (const r of records) {
    const group = grouped.get(categoryOf(r.p)) ?? [];
    group.push(r.ratio); grouped.set(categoryOf(r.p), group);
  }
  return {
    global: cohort(records.map((r) => r.ratio)),
    categories: new Map([...grouped].map(([k, v]) => [k, cohort(v)])), records,
  };
}
function peerRecords(snapshot: Snapshot): PeerRecord[] {
  return snapshot.protocols.flatMap((p) => {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0 || EXCLUDED_CATEGORIES.has(p.category ?? '')) return [];
    const ratio = p.mcap_usd / p.tvl_usd;
    return Number.isFinite(ratio) && ratio >= 0.005 && ratio <= 5
      ? [{ p, ratio, days: ageDays(snapshot.as_of, p.listed_at) }] : [];
  });
}

/** OLS fit: log(market cap / TVL) ~ log(1 + days since listed), centered at the peer median age. */
function fitAge(records: PeerRecord[]): AgeFit {
  const rows = records.filter((r): r is PeerRecord & { days: number } => r.days !== null);
  if (rows.length < 3) return { beta: 0, center_log_age: 0, center_age_days: 0, sample_size: rows.length, r_squared: null };
  const xs = rows.map((r) => Math.log1p(r.days));
  const ys = rows.map((r) => Math.log(r.ratio));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const variance = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const covariance = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0);
  const beta = variance > 0 ? covariance / variance : 0;
  const center = median(xs.slice().sort((a, b) => a - b));
  const sst = ys.reduce((s, y) => s + (y - my) ** 2, 0);
  const sse = ys.reduce((s, y, i) => s + (y - (my + beta * (xs[i]! - mx))) ** 2, 0);
  return { beta, center_log_age: center, center_age_days: Math.max(0, Math.round(Math.expm1(center))), sample_size: rows.length, r_squared: sst > 0 ? 1 - sse / sst : null };
}
function multipleFor(p: SnapshotProtocol, peers: PeerData, model: ModelConstants): { multiple: number; local: Cohort; weight: number; basis: 'category' | 'global' } {
  const local = peers.categories.get(categoryOf(p)) ?? cohort([]);
  const useLocal = local.values.length >= model.category_min_peers;
  const weight = useLocal ? local.values.length / (local.values.length + model.category_prior_peers) : 0;
  const raw = weight * local.median + (1 - weight) * peers.global.median;
  return { multiple: Math.max(model.peer_min_multiple, Math.min(model.peer_max_multiple, raw)), local, weight, basis: useLocal ? 'category' : 'global' };
}
function scoreValue(p: SnapshotProtocol, peers: PeerData, ageFit: AgeFit, model: ModelConstants, asOf: string, useAge = true): {
  implied: number; multiple: number; growth: number; growthMultiplier: number; ageMultiplier: number; days: number | null;
} {
  const { multiple } = multipleFor(p, peers, model);
  const rawGrowth = p.change_7d ?? 0;
  const growth = Math.max(model.growth_floor, Math.min(model.growth_cap, rawGrowth));
  const growthMultiplier = Math.max(0.5, 1 + (growth / 100) * model.growth_weight);
  const days = ageDays(asOf, p.listed_at);
  const x = days === null ? ageFit.center_log_age : Math.log1p(days);
  const ageMultiplier = useAge ? Math.exp(ageFit.beta * (x - ageFit.center_log_age)) : 1;
  return { implied: Math.max(1, round(p.tvl_usd * multiple * growthMultiplier * ageMultiplier)), multiple, growth, growthMultiplier, ageMultiplier, days };
}
function estimate(p: SnapshotProtocol, peers: PeerData, ageFit: AgeFit, model: ModelConstants, asOf: string): PeerModel {
  const { multiple, local, weight, basis } = multipleFor(p, peers, model);
  const rawGrowth = p.change_7d ?? 0;
  const growth = Math.max(model.growth_floor, Math.min(model.growth_cap, rawGrowth));
  const growthMultiplier = Math.max(0.5, 1 + (growth / 100) * model.growth_weight);
  const days = ageDays(asOf, p.listed_at);
  const x = days === null ? ageFit.center_log_age : Math.log1p(days);
  const ageMultiplier = Math.exp(ageFit.beta * (x - ageFit.center_log_age));
  const implied = Math.max(1, round(p.tvl_usd * multiple * growthMultiplier * ageMultiplier));
  const g = peers.global;
  const lo = basis === 'category' ? local.p25 * weight + g.p25 * (1 - weight) : g.p25;
  const hi = basis === 'category' ? local.p75 * weight + g.p75 * (1 - weight) : g.p75;
  const low = Math.max(1, round(p.tvl_usd * Math.max(model.peer_min_multiple, Math.min(model.peer_max_multiple, lo)) * growthMultiplier * ageMultiplier));
  const high = Math.max(implied, round(p.tvl_usd * Math.max(model.peer_min_multiple, Math.min(model.peer_max_multiple, hi)) * growthMultiplier * ageMultiplier));
  const used = basis === 'category' ? local.values.length : g.values.length;
  return {
    category: categoryOf(p), category_peers: local.values.length, category_median: round4(local.median),
    category_p25: round4(local.p25), category_p75: round4(local.p75), global_peers: g.values.length,
    peers_used: used, peer_basis: basis, global_median: round4(g.median), global_p25: round4(g.p25),
    global_p75: round4(g.p75), blend_weight: round4(weight), selected_multiple: round4(multiple),
    growth_pct: round4(growth), growth_multiplier: round4(growthMultiplier), days_since_listed: days,
    age_multiplier: round4(ageMultiplier), age_beta: round4(ageFit.beta), implied_value_usd: implied,
    implied_low_usd: Math.min(implied, low), implied_high_usd: high,
    confidence: used >= 20 ? 'High' : used >= 8 ? 'Medium' : 'Low', bootstrap_rank_low: 0, bootstrap_rank_high: 0,
  };
}
function recordsNoToken(p: SnapshotProtocol): boolean { return p.gecko_id === null && p.symbol === null; }
function isCandidate(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && !EXCLUDED_CATEGORIES.has(p.category ?? '') && !VERSIONED.test(p.name) &&
    !PRODUCT_WORD.test(p.name) && !EXCHANGE_PREFIX.test(p.name);
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  if (p.tvl_usd >= 10_000_000) return 50;
  return 25;
}
function gasPerTx(chain: string): number {
  if (/ethereum/i.test(chain)) return GAS_ESTIMATES.ethereum_l1;
  if (/arbitrum|optimism|base|linea|scroll|zksync/i.test(chain)) return GAS_ESTIMATES.evm_l2;
  if (/polygon/i.test(chain)) return GAS_ESTIMATES.polygon;
  if (/solana/i.test(chain)) return GAS_ESTIMATES.solana;
  if (/bnb|binance smart chain/i.test(chain)) return GAS_ESTIMATES.bnb_chain;
  if (/avalanche/i.test(chain)) return GAS_ESTIMATES.avalanche;
  if (/sui|aptos/i.test(chain)) return GAS_ESTIMATES.sui_aptos;
  if (/tron/i.test(chain)) return GAS_ESTIMATES.tron;
  return GAS_ESTIMATES.other;
}
function dollar(n: number): string { return n <= 0 ? '0.00' : n < 0.01 ? '0.01' : n.toFixed(2); }
function step(action: string, cost: number, time: string): string { return `${action} Estimated cost: $${dollar(cost)}; time: ${time}.`; }
function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const name = p.name, chain = p.chains[0] || 'the chain shown in the official app';
  const category = (p.category ?? '').toLowerCase(), capital = capitalFor(p), gas = gasPerTx(chain);
  const duration = age !== null && age < 180 ? 30 : 21;
  let research: string, action: string, monitor: string, exit: string, txCount = 4, exitTransactions = 1, monitorTransactions = 1;
  if (/lend|cdp|collateral/.test(category)) {
    txCount = 4;
    research = `Read ${name}'s lending markets, oracle and liquidation rules; choose a listed stablecoin and confirm the borrow and withdrawal paths.`;
    action = `Supply up to $${capital} of the supported stablecoin to ${name} on ${chain}; skip borrowing unless you understand liquidation risk.`;
    monitor = `Check supplied balance, rate and any collateral health weekly; add or repay only when it serves a real lending use.`;
    exit = `Withdraw the position after checking the market's available liquidity; retain the receipt and record the final transaction.`;
  } else if (/dex|exchange/.test(category)) {
    txCount = 5; exitTransactions = 2;
    research = `Compare ${name}'s active pools on ${chain}; check liquidity, fee tier, token contract and whether the pool is concentrated or full range.`;
    action = `Add a balanced position worth up to $${capital} to one liquid ${name} pool; set a conservative range if required and save the LP receipt.`;
    monitor = `Review fees, range and impermanent loss weekly; rebalance only when expected fees justify the extra swap and gas.`;
    exit = `Remove liquidity, collect only accrued fees, and verify both assets returned to your wallet before closing the farm log.`;
  } else if (/perpetual|derivative|futures/.test(category)) {
    txCount = 5; exitTransactions = 2;
    research = `Check ${name}'s active markets, funding, oracle and liquidation mechanics on ${chain}; do not use leverage to chase eligibility.`;
    action = `Deposit at most $${capital} as isolated margin on ${name}; open a minimal hedge only if you already need that exposure.`;
    monitor = `Check funding and liquidation distance daily; close immediately if the position no longer serves your hedge or your loss limit.`;
    exit = `Close the position, settle any borrow or funding balance and withdraw collateral; confirm the wallet received the funds.`;
  } else if (/rwa|real.world/.test(category)) {
    txCount = 3; monitorTransactions = 0;
    research = `Read ${name}'s issuer, legal terms, eligibility and redemption schedule; confirm your jurisdiction is allowed before connecting.`;
    action = `If eligible and the issuer supports a small reversible entry, allocate no more than $${capital} to its listed asset on ${chain}; verify the minimum first.`;
    monitor = `Review issuer notices, transfer restrictions and redemption windows weekly; treat the asset as illiquid until redemption completes.`;
    exit = `Request redemption through the issuer's official process and budget for its disclosed settlement delay; do not assume instant liquidity.`;
  } else if (/yield|vault|curator|allocator/.test(category)) {
    txCount = 4;
    research = `Inspect ${name}'s strategy, underlying positions, audit and withdrawal queue on ${chain}; compare net yield after fees.`;
    action = `If the strategy and exit terms fit your risk limit, deposit up to $${capital} and keep the vault share receipt.`;
    monitor = `Check net yield, strategy changes and withdrawal status weekly; stop adding capital when returns no longer cover risk and fees.`;
    exit = `Redeem shares through ${name}'s documented route and wait for settlement; verify the returned asset and amount in your wallet.`;
  } else {
    txCount = 4;
    research = `Read ${name}'s official docs and verify its app, contract addresses, supported chain and withdrawal route before connecting.`;
    action = `Use one reversible feature of ${name} on ${chain} with no more than $${capital}; skip any unsupported or unclear action.`;
    monitor = `Review the position and official product changes weekly for ${duration} days; do not repeat transactions only to manufacture activity.`;
    exit = `Unwind through the documented route, check the final balance and keep transaction hashes for your records.`;
  }
  const totalGas = gas * txCount;
  const totalBudget = capital + totalGas;
  return [
    `TOTAL PLAN BUDGET about $${dollar(totalBudget)} ($${capital} working capital plus about $${dollar(totalGas)} network fees); TOTAL DAYS ${duration}. Estimated cost: $${dollar(totalBudget)}; time: ${duration} days. Fees are planning estimates, not live quotes.`,
    step(research, 0, '15 minutes'),
    step(action, capital + gas * 2, '20 minutes'),
    step(monitor, gas * monitorTransactions, `${duration} days, 10 minutes each week`),
    step(exit, gas * exitTransactions, '15 minutes plus any protocol settlement delay'),
    step(`Check ${name}'s official announcements for confirmed points or rewards; no token or airdrop is promised by this plan.`, 0, '5 minutes'),
  ];
}

function fitValidation(records: PeerRecord[], model: ModelConstants, asOf: string): AgeValidation {
  const subjects = records.filter((r) => r.days !== null && r.p.mcap_usd !== null && r.p.mcap_usd > 0);
  const errors0: number[] = [], errors1: number[] = [], actual: number[] = [], pred0: number[] = [], pred1: number[] = [];
  for (const held of subjects) {
    const train = records.filter((r) => r.p.slug !== held.p.slug);
    if (train.length < 3) continue;
    const peers = makePeerData(train), ageFit = fitAge(train);
    const noAge = scoreValue(held.p, peers, ageFit, model, asOf, false).implied;
    const withAge = scoreValue(held.p, peers, ageFit, model, asOf, true).implied;
    const truth = held.p.mcap_usd!;
    errors0.push(Math.abs(noAge / truth - 1) * 100);
    errors1.push(Math.abs(withAge / truth - 1) * 100);
    actual.push(truth); pred0.push(noAge); pred1.push(withAge);
  }
  return {
    sample_size: actual.length,
    median_abs_error_pct_no_age: errors0.length ? round4(median(errors0.slice().sort((a, b) => a - b))) : null,
    median_abs_error_pct_with_age: errors1.length ? round4(median(errors1.slice().sort((a, b) => a - b))) : null,
    spearman_no_age: spearman(actual, pred0), spearman_with_age: spearman(actual, pred1),
    age_improved_median_error: errors0.length ? median(errors1.slice().sort((a, b) => a - b)) < median(errors0.slice().sort((a, b) => a - b)) : null,
    age_improved_rank_correlation: spearman(actual, pred1) !== null && spearman(actual, pred0) !== null ? spearman(actual, pred1)! > spearman(actual, pred0)! : null,
  };
}
function ranked(values: number[]): number[] {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(values.length);
  for (let i = 0; i < sorted.length;) {
    let j = i + 1; while (j < sorted.length && sorted[j]!.value === sorted[i]!.value) j++;
    const rank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranks[sorted[k]!.index] = rank;
    i = j;
  }
  return ranks;
}
function spearman(a: number[], b: number[]): number | null {
  if (a.length < 3 || a.length !== b.length) return null;
  const x = ranked(a), y = ranked(b), mx = x.reduce((s, n) => s + n, 0) / x.length, my = y.reduce((s, n) => s + n, 0) / y.length;
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < x.length; i++) { const dx = x[i]! - mx, dy = y[i]! - my; cov += dx * dy; vx += dx * dx; vy += dy * dy; }
  return vx && vy ? round4(cov / Math.sqrt(vx * vy)) : null;
}

function seeded(seedText: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seedText.length; i++) state = Math.imul(state ^ seedText.charCodeAt(i), 16777619) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4_294_967_296; };
}
function rankBootstrap(protocols: SnapshotProtocol[], records: PeerRecord[], model: ModelConstants, asOf: string): { ranges: Map<string, [number, number]>; seed: string } {
  const seed = `token-radar|${asOf}|rank-bootstrap-v1`;
  const random = seeded(seed), ranks = new Map(protocols.map((p) => [p.slug, [] as number[]]));
  if (!records.length) return { ranges: new Map(protocols.map((p) => [p.slug, [1, protocols.length]])), seed: '00000000' };
  for (let sample = 0; sample < model.bootstrap_replicates; sample++) {
    const boot = Array.from({ length: records.length }, () => records[Math.floor(random() * records.length)]!);
    const peers = makePeerData(boot), ageFit = fitAge(boot);
    const order = protocols.map((p) => ({ p, value: scoreValue(p, peers, ageFit, model, asOf, true).implied }))
      .sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));
    order.forEach((entry, i) => ranks.get(entry.p.slug)!.push(i + 1));
  }
  const lowQ = (1 - model.bootstrap_interval) / 2, highQ = 1 - lowQ;
  const ranges = new Map<string, [number, number]>();
  for (const [slug, values] of ranks) {
    const sorted = values.sort((a, b) => a - b);
    ranges.set(slug, [percentile(sorted, lowQ), percentile(sorted, highQ)]);
  }
  let h = 2166136261; for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return { ranges, seed: h.toString(16).padStart(8, '0') };
}

function comparator(a: { value: number; p: SnapshotProtocol }, b: { value: number; p: SnapshotProtocol }): number {
  return b.value - a.value || a.p.slug.localeCompare(b.p.slug);
}
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlist = new Set(snapshot.watchlist), records = peerRecords(snapshot), peers = makePeerData(records), ageFit = fitAge(records);
  const estimateOne = (p: SnapshotProtocol) => ({ p, model: estimate(p, peers, ageFit, model, snapshot.as_of) });
  const included = new Map<string, ReturnType<typeof estimateOne>>();
  for (const slug of snapshot.watchlist) { const p = index.get(slug); if (p) included.set(slug, estimateOne(p)); }
  const early = snapshot.protocols.filter((p) => !watchlist.has(p.slug) && p.tvl_usd < snapshot.floor_usd && isCandidate(p))
    .map(estimateOne).sort((a, b) => comparator({ value: a.model.implied_value_usd, p: a.p }, { value: b.model.implied_value_usd, p: b.p }))
    .slice(0, model.early_rows);
  for (const item of early) included.set(item.p.slug, item);
  const ranked = [...included.values()].sort((a, b) => comparator({ value: a.model.implied_value_usd, p: a.p }, { value: b.model.implied_value_usd, p: b.p }));
  const bootstrap = rankBootstrap(ranked.map((x) => x.p), records, model, snapshot.as_of);
  const board: BoardRow[] = ranked.map(({ p, model: peer }, i) => {
    const days = ageDays(snapshot.as_of, p.listed_at), band = bootstrap.ranges.get(p.slug) ?? [i + 1, i + 1];
    peer.bootstrap_rank_low = band[0]; peer.bootstrap_rank_high = band[1];
    return {
      rank: i + 1, slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd,
      change_7d: p.change_7d, mcap_usd: p.mcap_usd, listed_at: p.listed_at, gecko_id: p.gecko_id,
      symbol: p.symbol, token_status: 'no token recorded', age_days: days, days_since_listed: days,
      implied_value_usd: peer.implied_value_usd, model: peer, farm_steps: farmSteps(p, days),
    };
  });
  const live = snapshot.protocols.filter((p) => !recordsNoToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, model.live_rows)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
  const categoryPeerCounts = Object.fromEntries([...peers.categories.entries()].map(([k, v]) => [k, v.values.length]));
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model, model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length, board_size: board.length, early_size: early.length, live_size: live.length,
    peer_count: peers.global.values.length, global_multiple: round4(peers.global.median), category_peer_counts: categoryPeerCounts,
    age_fit: ageFit, age_validation: fitValidation(records, model, snapshot.as_of),
    bootstrap: { replicates: model.bootstrap_replicates, seed: bootstrap.seed, interval_percent: model.bootstrap_interval * 100 },
    gas_estimates: GAS_ESTIMATES,
    rows: board.map((r) => ({
      rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvl_usd: r.tvl_usd,
      change_7d: r.change_7d, mcap_usd: r.mcap_usd, listed_at: r.listed_at, age_days: r.age_days,
      days_since_listed: r.days_since_listed, implied_value_usd: r.implied_value_usd,
      implied_low_usd: r.model.implied_low_usd, implied_high_usd: r.model.implied_high_usd,
      peer_multiple: r.model.selected_multiple, peer_count: r.model.peers_used, peer_basis: r.model.peer_basis,
      confidence: r.model.confidence, rank_low: r.model.bootstrap_rank_low, rank_high: r.model.bootstrap_rank_high,
      age_multiplier: r.model.age_multiplier, is_watchlist: watchlist.has(r.slug), farm_steps: r.farm_steps,
    })), live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SnapshotError('snapshot.json must be an object');
  const o = value as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string' || !finite(o.floor_usd) || !Array.isArray(o.protocols) || !Array.isArray(o.watchlist)) throw new SnapshotError('snapshot.json is missing required fields');
  const protocols = o.protocols.map((raw, i): SnapshotProtocol => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError(`protocol ${i} is not an object`);
    const p = raw as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || !finite(p.tvl_usd)) throw new SnapshotError(`protocol ${i} lacks slug, name or TVL`);
    return {
      slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((x): x is string => typeof x === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: finite(p.change_7d) ? p.change_7d : null,
      mcap_usd: finite(p.mcap_usd) ? p.mcap_usd : null, listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null, symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  if (o.watchlist.some((x) => typeof x !== 'string')) throw new SnapshotError('watchlist must contain slugs');
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4_000) return `board has ${board.length} rows; expected 100..4000`;
  const slugs = new Set<string>();
  for (const r of board) {
    if (!snapshot.protocols.some((p) => p.slug === r.slug)) return `${r.slug} is not in snapshot`;
    if (slugs.has(r.slug)) return `${r.slug} occurs more than once`; slugs.add(r.slug);
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has invalid implied value`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => s.trim().length < 20 || s.trim().length > 600)) return `${r.slug} has invalid farm steps`;
  }
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length) return `missing watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    if (board[i]!.rank !== i + 1) return `rank ${i + 1} is ${board[i]!.rank}`;
    if (i > 0 && board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `rank order rises at ${board[i]!.slug}`;
  }
  return board.length > 1 && board[0]!.implied_value_usd === board.at(-1)!.implied_value_usd ? 'all rows have the same implied value' : null;
}
export function dataScript(radar: RadarData): string { return `window.RADAR=${JSON.stringify(radar)};\n`; }

/**
 * Token Radar: a reproducible peer multiple model for a frozen protocol snapshot.
 *
 * A token's implied value is estimated as protocol TVL times a market-cap/TVL
 * multiple observed among already-tokenized protocols in the same category.
 * Sparse categories shrink toward the whole-market median. Seven-day TVL change
 * is only a small momentum adjustment; it is not treated as a durable forecast.
 */

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  peer_min_multiple: number;
  peer_max_multiple: number;
  category_min_peers: number;
  category_prior_peers: number;
  growth_floor: number;
  growth_cap: number;
  growth_weight: number;
  early_rows: number;
  live_rows: number;
}

export const MODEL: ModelConstants = {
  peer_min_multiple: 0.02,
  peer_max_multiple: 2,
  category_min_peers: 5,
  category_prior_peers: 8,
  growth_floor: -50,
  growth_cap: 100,
  growth_weight: 0.12,
  early_rows: 160,
  live_rows: 24,
};

export const MODEL_VERSION = 'peer-median-1';
const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

export interface PeerModel {
  category: string;
  category_peers: number;
  category_median: number;
  category_p25: number;
  category_p75: number;
  global_peers: number;
  peers_used: number;
  peer_basis: 'category' | 'global';
  global_median: number;
  global_p25: number;
  global_p75: number;
  blend_weight: number;
  selected_multiple: number;
  growth_pct: number;
  growth_multiplier: number;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  confidence: 'High' | 'Medium' | 'Low';
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'no token recorded';
  age_days: number | null;
  implied_value_usd: number;
  model: PeerModel;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  peer_multiple: number;
  peer_count: number;
  peer_basis: 'category' | 'global';
  confidence: 'High' | 'Medium' | 'Low';
  is_watchlist: boolean;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peer_count: number;
  global_multiple: number;
  category_peer_counts: Record<string, number>;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round = (v: number): number => Math.round(v);
const round4 = (v: number): number => Math.round(v * 10_000) / 10_000;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const end = Date.parse(`${asOf}T00:00:00Z`);
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  return Number.isFinite(end) && Number.isFinite(start) ? Math.max(0, Math.floor((end - start) / DAY_MS)) : null;
}

function median(sorted: number[]): number {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function percentile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))]!;
}

interface Cohort { values: number[]; median: number; p25: number; p75: number }

function cohort(values: number[]): Cohort {
  const sorted = values.slice().sort((a, b) => a - b);
  return { values: sorted, median: median(sorted), p25: percentile(sorted, 0.25), p75: percentile(sorted, 0.75) };
}

function categoryOf(p: SnapshotProtocol): string {
  return p.category?.trim() || 'Uncategorized';
}

/** Build comparable-token cohorts from the snapshot itself; no external prices or lists. */
function peerCohorts(snapshot: Snapshot): { global: Cohort; categories: Map<string, Cohort> } {
  const ratios = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0 || EXCLUDED_CATEGORIES.has(p.category ?? '')) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    // Exclude pathological records from the peer set, but do not alter candidate TVL.
    if (!Number.isFinite(ratio) || ratio < 0.005 || ratio > 5) continue;
    all.push(ratio);
    const c = categoryOf(p);
    const bucket = ratios.get(c) ?? [];
    bucket.push(ratio);
    ratios.set(c, bucket);
  }
  return { global: cohort(all), categories: new Map([...ratios].map(([k, v]) => [k, cohort(v)])) };
}

function valueEstimate(p: SnapshotProtocol, peers: ReturnType<typeof peerCohorts>, model: ModelConstants): PeerModel {
  const c = categoryOf(p);
  const local = peers.categories.get(c) ?? cohort([]);
  const enoughLocal = local.values.length >= model.category_min_peers;
  const weight = enoughLocal ? local.values.length / (local.values.length + model.category_prior_peers) : 0;
  const g = peers.global;
  const rawMultiple = weight * local.median + (1 - weight) * g.median;
  const selected = Math.min(model.peer_max_multiple, Math.max(model.peer_min_multiple, rawMultiple));
  const rawGrowth = p.change_7d === null ? 0 : p.change_7d;
  const growth = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = Math.max(0.5, 1 + (growth / 100) * model.growth_weight);
  const implied = Math.max(1, round(p.tvl_usd * selected * growthMult));
  const lowRatio = enoughLocal ? local.p25 * weight + g.p25 * (1 - weight) : g.p25;
  const highRatio = enoughLocal ? local.p75 * weight + g.p75 * (1 - weight) : g.p75;
  const low = Math.max(1, round(p.tvl_usd * Math.min(model.peer_max_multiple, Math.max(model.peer_min_multiple, lowRatio)) * growthMult));
  const high = Math.max(implied, round(p.tvl_usd * Math.min(model.peer_max_multiple, Math.max(model.peer_min_multiple, highRatio)) * growthMult));
  const count = enoughLocal ? local.values.length : g.values.length;
  return {
    category: c,
    category_peers: local.values.length,
    category_median: round4(local.median),
    category_p25: round4(local.p25),
    category_p75: round4(local.p75),
    global_peers: g.values.length,
    peers_used: enoughLocal ? local.values.length : g.values.length,
    peer_basis: enoughLocal ? 'category' : 'global',
    global_median: round4(g.median),
    global_p25: round4(g.p25),
    global_p75: round4(g.p75),
    blend_weight: round4(weight),
    selected_multiple: round4(selected),
    growth_pct: round4(growth),
    growth_multiplier: round4(growthMult),
    implied_value_usd: implied,
    implied_low_usd: Math.min(low, implied),
    implied_high_usd: high,
    confidence: count >= 20 ? 'High' : count >= 8 ? 'Medium' : 'Low',
  };
}

function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

function isCandidate(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && !EXCLUDED_CATEGORIES.has(p.category ?? '') && !VERSIONED.test(p.name) &&
    !PRODUCT_WORD.test(p.name) && !EXCHANGE_PREFIX.test(p.name);
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 100;
  if (p.tvl_usd >= 100_000_000) return 75;
  return 50;
}

function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const name = p.name;
  const chain = p.chains[0] || 'the chain shown in its app';
  const amount = capitalFor(p);
  const category = (p.category ?? '').toLowerCase();
  let firstAction: string;
  if (/lend|cdp|collateral/.test(category)) firstAction = `If the app supports it, supply a small $${amount} stablecoin position to ${name} on ${chain}; confirm the asset and withdrawal route first.`;
  else if (/dex|exchange|yield|farm/.test(category)) firstAction = `If available, add a balanced $${amount} position to one liquid ${name} pool on ${chain}; check pool depth and fees before signing.`;
  else if (/perpetual|derivative|futures/.test(category)) firstAction = `If its markets are active, deposit at most $${amount} as collateral on ${name} and use a low-leverage position you can close immediately.`;
  else if (/bridge/.test(category)) firstAction = `If a canonical route exists, bridge no more than $${amount} through ${name} to ${chain}, then test a small return transfer.`;
  else if (/staking|restak/.test(category)) firstAction = `If supported, stake a small amount of the native asset through ${name} and verify the receipt token and unstaking delay.`;
  else if (/prediction/.test(category)) firstAction = `If a suitable market is open, place one small, unleveraged $${amount} position on ${name} and record its settlement terms.`;
  else if (/vault|allocator|curator/.test(category)) firstAction = `Review ${name}'s vault strategy and withdrawal queue; if the risks fit, deposit at most $${amount} and keep the share receipt.`;
  else firstAction = `Read ${name}'s app and docs; if they offer a reversible user action, start with no more than $${amount} on ${chain}.`;

  const duration = age !== null && age < 180 ? '30 days' : '14 days';
  return [
    `Open ${name} from its verified project documentation; confirm the domain, supported chain and contract addresses before connecting a wallet.`,
    firstAction,
    `Complete one genuine follow-up action in ${name} after checking its fees; do not repeat transactions just to create volume.`,
    `Keep a dated record of the wallet and transaction hashes, and review the position at least weekly for ${duration}.`,
    `Before adding funds, test the withdrawal path and leave enough native gas for an exit; unwind if the app, bridge or market behaves unexpectedly.`,
    `Check only ${name}'s official announcements for points or rewards; the snapshot records no token and this activity does not guarantee an airdrop.`,
  ];
}

function comparator(a: { implied: number; p: SnapshotProtocol }, b: { implied: number; p: SnapshotProtocol }): number {
  return b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0);
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlist = new Set(snapshot.watchlist);
  const peers = peerCohorts(snapshot);
  const estimate = (p: SnapshotProtocol) => ({ p, model: valueEstimate(p, peers, model) });
  const included = new Map<string, { p: SnapshotProtocol; model: PeerModel }>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p) included.set(slug, estimate(p));
  }
  const early = snapshot.protocols.filter((p) => !watchlist.has(p.slug) && p.tvl_usd < snapshot.floor_usd && isCandidate(p))
    .map(estimate).sort((a, b) => comparator({ implied: a.model.implied_value_usd, p: a.p }, { implied: b.model.implied_value_usd, p: b.p }))
    .slice(0, model.early_rows);
  for (const item of early) included.set(item.p.slug, item);
  const ranked = [...included.values()].sort((a, b) => comparator({ implied: a.model.implied_value_usd, p: a.p }, { implied: b.model.implied_value_usd, p: b.p }));

  const board: BoardRow[] = ranked.map(({ p, model: peer }, i) => ({
    rank: i + 1, slug: p.slug, name: p.name, category: p.category, chains: p.chains,
    tvl_usd: p.tvl_usd, change_7d: p.change_7d, mcap_usd: p.mcap_usd, listed_at: p.listed_at,
    gecko_id: p.gecko_id, symbol: p.symbol, token_status: 'no token recorded',
    age_days: ageDays(snapshot.as_of, p.listed_at), implied_value_usd: peer.implied_value_usd,
    model: peer, farm_steps: farmSteps(p, ageDays(snapshot.as_of, p.listed_at)),
  }));
  const live = snapshot.protocols.filter((p) => !recordsNoToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, model.live_rows)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
  const categoryPeerCounts = Object.fromEntries([...peers.categories.entries()].map(([k, v]) => [k, v.values.length]));
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model, model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length,
    board_size: board.length, early_size: early.length, live_size: live.length,
    peer_count: peers.global.values.length, global_multiple: round4(peers.global.median),
    category_peer_counts: categoryPeerCounts,
    rows: board.map((r) => ({
      rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains,
      tvl_usd: r.tvl_usd, change_7d: r.change_7d, mcap_usd: r.mcap_usd,
      listed_at: r.listed_at, age_days: r.age_days, implied_value_usd: r.implied_value_usd,
      implied_low_usd: r.model.implied_low_usd, implied_high_usd: r.model.implied_high_usd,
      peer_multiple: r.model.selected_multiple, peer_count: r.model.peers_used, peer_basis: r.model.peer_basis,
      confidence: r.model.confidence, is_watchlist: watchlist.has(r.slug),
      farm_steps: r.farm_steps,
    })),
    live,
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
      mcap_usd: finite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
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
    if (slugs.has(r.slug)) return `${r.slug} occurs more than once`;
    slugs.add(r.slug);
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has invalid implied value`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => s.trim().length < 20 || s.trim().length > 600)) return `${r.slug} has invalid farm steps`;
  }
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length) return `missing watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    if (board[i]!.rank !== i + 1) return `rank ${i + 1} is ${board[i]!.rank}`;
    if (i > 0 && board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `rank order rises at ${board[i]!.slug}`;
  }
  if (board.length > 1 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'all rows have the same implied value';
  return null;
}

export function dataScript(radar: RadarData): string { return `window.RADAR=${JSON.stringify(radar)};\n`; }

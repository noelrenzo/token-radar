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
export const MODEL_VERSION = 'huber-peer-logistic-crossfit-age-shrink-bootstrap-6';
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
  nested_age: {
    folds: number; selected_shrinkage: number; selection_counts: Record<string, number>;
    median_abs_error_pct: number | null; spearman: number | null;
  };
  fivefold: {
    sample_size: number; median_abs_error_pct_no_age: number | null; median_abs_error_pct_with_age: number | null;
    spearman_no_age: number | null; spearman_with_age: number | null;
  };
}
export interface OddsValidation {
  sample_size: number; folds: number; tokenized_count: number; brier_global: number | null; brier_peer: number | null;
  auc_global: number | null; auc_peer: number | null; peer_brier_improved: boolean | null; selected_c: number;
}
export interface AgeFit { beta: number; raw_beta: number; shrinkage: number; center_log_age: number; center_age_days: number; sample_size: number; r_squared: number | null }
export interface SizeFit {
  intercept: number; slope: number; center_log_tvl: number; peer_count: number; r_squared: number | null;
  residual_log_p25: number; residual_log_p75: number; category_adjustments: Record<string, number>;
}
export interface PeerModel {
  category: string; category_peers: number; category_median: number; category_p25: number; category_p75: number;
  global_peers: number; peers_used: number; peer_basis: 'category' | 'global'; global_median: number;
  global_p25: number; global_p75: number; blend_weight: number; selected_multiple: number;
  growth_pct: number; growth_multiplier: number; days_since_listed: number | null; age_multiplier: number;
  age_beta: number; peer_token_rate: number; conditional_launch_value_usd: number;
  implied_value_usd: number; implied_low_usd: number; implied_high_usd: number;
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
  conditional_launch_value_usd: number; peer_token_rate: number; peer_multiple: number; peer_count: number;
  peer_basis: 'category' | 'global'; confidence: 'High' | 'Medium' | 'Low';
  rank_low: number; rank_high: number; age_multiplier: number; is_watchlist: boolean; farm_steps: string[];
  farm_working_capital_usd: number; farm_fee_estimate_usd: number; farm_days: number;
}
export interface LiveRow { slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; mcap_usd: number | null; change_7d: number | null }
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model: ModelConstants; model_version: string;
  accounting: { snapshot_protocols: number; token_recorded: number; ranked_no_token: number; no_token_set_aside: number };
  watchlist_size: number; board_size: number; early_size: number; live_size: number; peer_count: number;
  global_multiple: number; category_peer_counts: Record<string, number>; size_fit: SizeFit; age_fit: AgeFit;
  age_validation: AgeValidation; odds_validation: OddsValidation;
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
interface PeerData { global: Cohort; categories: Map<string, Cohort>; records: PeerRecord[]; sizeFit: SizeFit }
function cohort(values: number[]): Cohort {
  const sorted = values.slice().sort((a, b) => a - b);
  return { values: sorted, median: median(sorted), p25: percentile(sorted, 0.25), p75: percentile(sorted, 0.75) };
}
function categoryOf(p: SnapshotProtocol): string { return p.category?.trim() || 'Uncategorized'; }
function fitSizeCurve(records: PeerRecord[], priorPeers = MODEL.category_prior_peers): SizeFit {
  const rows = records.filter((r) => r.p.tvl_usd > 0 && r.p.mcap_usd !== null && r.p.mcap_usd > 0);
  if (!rows.length) return { intercept: 0, slope: 1, center_log_tvl: 0, peer_count: 0, r_squared: null, residual_log_p25: 0, residual_log_p75: 0, category_adjustments: {} };
  const xs = rows.map((r) => Math.log(r.p.tvl_usd)), ys = rows.map((r) => Math.log(r.p.mcap_usd!));
  const center = xs.reduce((a, b) => a + b, 0) / xs.length;
  let slope = 1, intercept = median(ys.slice().sort((a, b) => a - b));
  for (let iteration = 0; iteration < 12; iteration++) {
    const residuals = ys.map((y, i) => y - (intercept + slope * (xs[i]! - center)));
    const deviations = residuals.map(Math.abs).sort((a, b) => a - b);
    const scale = Math.max(1e-6, 1.4826 * median(deviations));
    const weights = residuals.map((r) => { const z = Math.abs(r) / (1.345 * scale); return z <= 1 ? 1 : 1 / z; });
    const sw = weights.reduce((a, b) => a + b, 0);
    const mx = xs.reduce((s, x, i) => s + weights[i]! * (x - center), 0) / sw;
    const my = ys.reduce((s, y, i) => s + weights[i]! * y, 0) / sw;
    let xx = 0, xy = 0;
    for (let i = 0; i < rows.length; i++) { const dx = xs[i]! - center - mx; xx += weights[i]! * dx * dx; xy += weights[i]! * dx * (ys[i]! - my); }
    slope = xx > 0 ? xy / xx : 1;
    intercept = my - slope * mx;
  }
  const residuals = rows.map((r, i) => ys[i]! - (intercept + slope * (xs[i]! - center)));
  const grouped = new Map<string, number[]>();
  rows.forEach((r, i) => { const values = grouped.get(categoryOf(r.p)) ?? []; values.push(residuals[i]!); grouped.set(categoryOf(r.p), values); });
  const category_adjustments = Object.fromEntries([...grouped].map(([category, values]) => {
    const centerResidual = median(values.slice().sort((a, b) => a - b));
    return [category, centerResidual * values.length / (values.length + priorPeers)];
  }));
  const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sst = ys.reduce((s, y) => s + (y - mean) ** 2, 0);
  const finalResiduals = rows.map((r, i) => ys[i]! - (intercept + slope * (xs[i]! - center) + (category_adjustments[categoryOf(r.p)] ?? 0)));
  const sse = finalResiduals.reduce((s, residual) => s + residual * residual, 0);
  finalResiduals.sort((a, b) => a - b);
  return {
    intercept, slope, center_log_tvl: center, peer_count: rows.length, r_squared: sst > 0 ? 1 - sse / sst : null,
    residual_log_p25: percentile(finalResiduals, 0.25), residual_log_p75: percentile(finalResiduals, 0.75), category_adjustments,
  };
}
function makePeerData(records: PeerRecord[]): PeerData {
  const grouped = new Map<string, number[]>();
  for (const r of records) {
    const group = grouped.get(categoryOf(r.p)) ?? [];
    group.push(r.ratio); grouped.set(categoryOf(r.p), group);
  }
  return {
    global: cohort(records.map((r) => r.ratio)),
    categories: new Map([...grouped].map(([k, v]) => [k, cohort(v)])), records,
    sizeFit: fitSizeCurve(records),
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
function fitAge(records: PeerRecord[], shrinkage = 1): AgeFit {
  const rows = records.filter((r): r is PeerRecord & { days: number } => r.days !== null);
  if (rows.length < 3) return { beta: 0, raw_beta: 0, shrinkage, center_log_age: 0, center_age_days: 0, sample_size: rows.length, r_squared: null };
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
  return { beta: beta * shrinkage, raw_beta: beta, shrinkage, center_log_age: center, center_age_days: Math.max(0, Math.round(Math.expm1(center))), sample_size: rows.length, r_squared: sst > 0 ? 1 - sse / sst : null };
}
function multipleFor(p: SnapshotProtocol, peers: PeerData, model: ModelConstants): { multiple: number; local: Cohort; weight: number; basis: 'category' | 'global' } {
  const local = peers.categories.get(categoryOf(p)) ?? cohort([]);
  const useLocal = local.values.length >= model.category_min_peers;
  const weight = local.values.length ? local.values.length / (local.values.length + model.category_prior_peers) : 0;
  const adjustment = peers.sizeFit.category_adjustments[categoryOf(p)] ?? 0;
  const predictedCap = Math.exp(peers.sizeFit.intercept + peers.sizeFit.slope * (Math.log(Math.max(1, p.tvl_usd)) - peers.sizeFit.center_log_tvl) + adjustment);
  const raw = predictedCap / Math.max(1, p.tvl_usd);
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
function estimate(p: SnapshotProtocol, peers: PeerData, ageFit: AgeFit, model: ModelConstants, asOf: string, tokenRate: number): PeerModel {
  const { multiple, local, weight, basis } = multipleFor(p, peers, model);
  const rawGrowth = p.change_7d ?? 0;
  const growth = Math.max(model.growth_floor, Math.min(model.growth_cap, rawGrowth));
  const growthMultiplier = Math.max(0.5, 1 + (growth / 100) * model.growth_weight);
  const days = ageDays(asOf, p.listed_at);
  const x = days === null ? ageFit.center_log_age : Math.log1p(days);
  const ageMultiplier = Math.exp(ageFit.beta * (x - ageFit.center_log_age));
  const conditional = Math.max(1, round(p.tvl_usd * multiple * growthMultiplier * ageMultiplier));
  const implied = Math.max(1, round(conditional * tokenRate));
  const g = peers.global;
  const low = Math.max(1, round(conditional * Math.exp(peers.sizeFit.residual_log_p25) * tokenRate));
  const high = Math.max(implied, round(conditional * Math.exp(peers.sizeFit.residual_log_p75) * tokenRate));
  const used = basis === 'category' ? local.values.length : g.values.length;
  return {
    category: categoryOf(p), category_peers: local.values.length, category_median: round4(local.median),
    category_p25: round4(local.p25), category_p75: round4(local.p75), global_peers: g.values.length,
    peers_used: used, peer_basis: basis, global_median: round4(g.median), global_p25: round4(g.p25),
    global_p75: round4(g.p75), blend_weight: round4(weight), selected_multiple: round4(multiple),
    growth_pct: round4(growth), growth_multiplier: round4(growthMultiplier), days_since_listed: days,
    age_multiplier: round4(ageMultiplier), age_beta: round4(ageFit.beta), peer_token_rate: round4(tokenRate),
    conditional_launch_value_usd: conditional, implied_value_usd: implied,
    implied_low_usd: Math.min(implied, low), implied_high_usd: high,
    confidence: used >= 20 ? 'High' : used >= 8 ? 'Medium' : 'Low', bootstrap_rank_low: 0, bootstrap_rank_high: 0,
  };
}
function recordsNoToken(p: SnapshotProtocol): boolean { return p.gecko_id === null && p.symbol === null; }
function tokenRecorded(p: SnapshotProtocol): boolean { return !recordsNoToken(p) || (p.mcap_usd !== null && p.mcap_usd > 0); }
function isCandidate(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && !EXCLUDED_CATEGORIES.has(p.category ?? '') && !VERSIONED.test(p.name) &&
    !PRODUCT_WORD.test(p.name) && !EXCHANGE_PREFIX.test(p.name);
}

function ageCell(asOf: string, p: SnapshotProtocol): string {
  const days = ageDays(asOf, p.listed_at);
  if (days === null) return 'unknown';
  if (days < 365) return '0-1y';
  if (days < 1_095) return '1-3y';
  if (days < 1_825) return '3-5y';
  return '5y+';
}
interface OddsFeatures { numeric: number[]; groups: string[]; label: number }
interface OddsModel { means: number[]; scales: number[]; levels: string[][]; coefficients: number[] }
const ODDS_CANDIDATES = [0.1, 0.3, 1];
function oddsFeatures(p: SnapshotProtocol, asOf: string): OddsFeatures {
  const cat = categoryOf(p), chain = p.chains[0] || 'Unknown', days = ageDays(asOf, p.listed_at);
  const age = ageCell(asOf, p), tvl = p.tvl_usd < 50_000_000 ? 'lt50m' : p.tvl_usd < 250_000_000 ? '50-250m' : p.tvl_usd < 1_000_000_000 ? '250m-1b' : p.tvl_usd < 5_000_000_000 ? '1-5b' : '5b+';
  const rawGrowth = p.change_7d, growth = rawGrowth === null ? 'missing' : rawGrowth < -10 ? 'falling' : rawGrowth < 10 ? 'flat' : rawGrowth < 50 ? 'rising' : 'surging';
  return {
    numeric: [Math.log(Math.max(1, p.tvl_usd)), days === null ? 0 : Math.log1p(days), days === null ? 1 : 0,
      rawGrowth === null ? 0 : Math.max(-50, Math.min(100, rawGrowth)), rawGrowth === null ? 1 : 0],
    groups: [cat, chain, tvl, age, growth, `${cat}|${age}`, `${cat}|${tvl}`, `${cat}|${growth}`],
    label: tokenRecorded(p) ? 1 : 0,
  };
}
function oddsVector(f: OddsFeatures, model: Pick<OddsModel, 'means' | 'scales' | 'levels'>): number[] {
  const out = [1];
  for (let i = 0; i < f.numeric.length; i++) out.push((f.numeric[i]! - model.means[i]!) / model.scales[i]!);
  for (let g = 0; g < f.groups.length; g++) {
    const value = model.levels[g]!.includes(f.groups[g]!) ? f.groups[g]! : model.levels[g]!.includes('__other__') ? '__other__' : '';
    for (const level of model.levels[g]!) out.push(value !== '' && value === level ? 1 : 0);
  }
  return out;
}
function oddsLoss(rows: number[][], labels: number[], beta: number[], lambda: number): number {
  let loss = 0;
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i]!; let z = 0; for (let j = 0; j < beta.length; j++) z += x[j]! * beta[j]!;
    loss += Math.max(z, 0) - labels[i]! * z + Math.log1p(Math.exp(-Math.abs(z)));
  }
  for (let j = 1; j < beta.length; j++) loss += 0.5 * lambda * beta[j]! * beta[j]!;
  return loss / rows.length;
}
function fitOddsModel(protocols: SnapshotProtocol[], asOf: string, c = 0.3): OddsModel {
  const features = protocols.map((p) => oddsFeatures(p, asOf)), n = features.length, width = features[0]?.numeric.length ?? 5;
  const means = Array.from({ length: width }, (_, j) => features.reduce((s, f) => s + f.numeric[j]!, 0) / Math.max(1, n));
  const scales = Array.from({ length: width }, (_, j) => {
    const variance = features.reduce((s, f) => s + (f.numeric[j]! - means[j]!) ** 2, 0) / Math.max(1, n);
    return variance > 1e-12 ? Math.sqrt(variance) : 1;
  });
  const levels = Array.from({ length: features[0]?.groups.length ?? 8 }, (_, g) => {
    const counts = new Map<string, number>(); for (const f of features) counts.set(f.groups[g]!, (counts.get(f.groups[g]!) ?? 0) + 1);
    const common = [...counts].filter(([, count]) => count >= 5).map(([value]) => value).sort();
    if ([...counts.values()].some((count) => count < 5)) common.push('__other__');
    return common;
  });
  const shell = { means, scales, levels }, rows = features.map((f) => oddsVector(f, shell)), labels = features.map((f) => f.label);
  const lambda = 1 / (c * Math.max(1, n));
  const dim = rows[0]?.length ?? 1, positives = labels.reduce((s, y) => s + y, 0), prevalence = (positives + 1) / (n + 2);
  let beta = new Array<number>(dim).fill(0); beta[0] = Math.log(prevalence / (1 - prevalence));
  for (let iteration = 0; iteration < 500; iteration++) {
    const gradient = new Array<number>(dim).fill(0);
    for (let i = 0; i < n; i++) {
      const x = rows[i]!; let z = 0; for (let j = 0; j < dim; j++) z += x[j]! * beta[j]!;
      const probability = z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)), error = probability - labels[i]!;
      for (let j = 0; j < dim; j++) gradient[j] += error * x[j]! / n;
    }
    for (let j = 1; j < dim; j++) gradient[j] += lambda * beta[j]!;
    const norm = Math.sqrt(gradient.reduce((s, g) => s + g * g, 0));
    if (norm < 1e-7) break;
    const current = oddsLoss(rows, labels, beta, lambda), square = norm * norm; let stepSize = 1, candidate = beta;
    for (let search = 0; search < 24; search++) {
      candidate = beta.map((b, j) => b - stepSize * gradient[j]!);
      if (oddsLoss(rows, labels, candidate, lambda) <= current - 1e-4 * stepSize * square) break;
      stepSize *= 0.5;
    }
    beta = candidate;
    if (stepSize < 1e-7) break;
  }
  return { ...shell, coefficients: beta };
}
function predictOdds(model: OddsModel, p: SnapshotProtocol, asOf: string): number {
  const x = oddsVector(oddsFeatures(p, asOf), model); let z = 0;
  for (let j = 0; j < x.length; j++) z += x[j]! * model.coefficients[j]!;
  return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
}
function auc(actual: number[], predicted: number[]): number | null {
  if (actual.length !== predicted.length || actual.length < 3 || actual.every((x) => x === actual[0])) return null;
  const ranks = ranked(predicted);
  const positiveCount = actual.reduce((s, x) => s + x, 0), negativeCount = actual.length - positiveCount;
  const positiveRankSum = actual.reduce((s, x, i) => s + (x ? ranks[i]! : 0), 0);
  return round4((positiveRankSum - positiveCount * (positiveCount + 1) / 2) / (positiveCount * negativeCount));
}
function tokenFold(slug: string, folds: number): number {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i++) hash = Math.imul(hash ^ slug.charCodeAt(i), 16777619) >>> 0;
  return hash % folds;
}
function fitOddsValidation(protocols: SnapshotProtocol[], asOf: string): { report: OddsValidation; crossfitRates: Map<string, number> } {
  const folds = 5, actual: number[] = [];
  const crossfitRates = new Map<string, number>();
  const foldBaseBrier: number[] = [], foldPeerBrier: number[] = [], foldBaseAuc: number[] = [], foldPeerAuc: number[] = [], chosenC: number[] = [];
  for (let fold = 0; fold < folds; fold++) {
    const train = protocols.filter((p) => tokenFold(p.slug, folds) !== fold);
    const test = protocols.filter((p) => tokenFold(p.slug, folds) === fold);
    if (train.length < 2 || !test.length) continue;
    let selected = ODDS_CANDIDATES[0]!, bestLoss = Infinity;
    for (const c of ODDS_CANDIDATES) {
      let loss = 0, count = 0;
      for (let inner = 0; inner < 3; inner++) {
        const fit = train.filter((p) => tokenFold(p.slug, 3) !== inner), valid = train.filter((p) => tokenFold(p.slug, 3) === inner);
        if (fit.length < 2 || !valid.length) continue;
        const candidate = fitOddsModel(fit, asOf, c);
        for (const held of valid) { const error = predictOdds(candidate, held, asOf) - (tokenRecorded(held) ? 1 : 0); loss += error * error; count++; }
      }
      if (count && loss / count < bestLoss) { bestLoss = loss / count; selected = c; }
    }
    chosenC.push(selected);
    const globalRate = (train.filter(tokenRecorded).length + 1) / (train.length + 2), odds = fitOddsModel(train, asOf, selected);
    const foldY: number[] = [], foldBase: number[] = [], foldPeer: number[] = [];
    for (const held of test) {
      const y = tokenRecorded(held) ? 1 : 0, prediction = predictOdds(odds, held, asOf);
      actual.push(y);
      crossfitRates.set(held.slug, prediction);
      foldY.push(y); foldBase.push(globalRate); foldPeer.push(prediction);
    }
    foldBaseBrier.push(foldY.reduce((s, y, i) => s + (foldBase[i]! - y) ** 2, 0) / foldY.length);
    foldPeerBrier.push(foldY.reduce((s, y, i) => s + (foldPeer[i]! - y) ** 2, 0) / foldY.length);
    const ab = auc(foldY, foldBase), ap = auc(foldY, foldPeer);
    if (ab !== null) foldBaseAuc.push(ab); if (ap !== null) foldPeerAuc.push(ap);
  }
  const mean = (xs: number[]) => xs.length ? round4(xs.reduce((s, x) => s + x, 0) / xs.length) : null;
  const baseBrier = mean(foldBaseBrier), peerBrier = mean(foldPeerBrier);
  return {
    crossfitRates,
    report: {
      sample_size: actual.length, folds: foldBaseBrier.length, tokenized_count: actual.reduce((s, x) => s + x, 0),
      brier_global: baseBrier, brier_peer: peerBrier, auc_global: mean(foldBaseAuc), auc_peer: mean(foldPeerAuc),
      peer_brier_improved: baseBrier !== null && peerBrier !== null ? peerBrier < baseBrier : null,
      selected_c: median(chosenC.slice().sort((a, b) => a - b)),
    },
  };
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  if (p.tvl_usd >= 10_000_000) return 50;
  return 25;
}
function farmEconomics(p: SnapshotProtocol, age: number | null): { capital: number; fees: number; days: number } {
  const category = (p.category ?? '').toLowerCase(), gas = gasPerTx(p.chains[0] || '');
  let transactions = 4;
  if (/dex|exchange|perpetual|derivative|futures/.test(category)) transactions = 5;
  else if (/rwa|real.world/.test(category)) transactions = 3;
  return { capital: capitalFor(p), fees: round4(gas * transactions), days: age !== null && age < 180 ? 30 : 21 };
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
  const foldActual: number[] = [], foldPred0: number[] = [], foldPred1: number[] = [];
  const nestedActual: number[] = [], nestedPred: number[] = [], selectedScales: number[] = [];
  const scaleCandidates = [0, 0.25, 0.5, 0.75, 1];
  for (let fold = 0; fold < 5; fold++) {
    const train = records.filter((r) => tokenFold(r.p.slug, 5) !== fold), test = subjects.filter((r) => tokenFold(r.p.slug, 5) === fold);
    if (train.length < 3 || !test.length) continue;
    const peers = makePeerData(train), ageFit = fitAge(train);
    for (const held of test) {
      foldActual.push(held.p.mcap_usd!);
      foldPred0.push(scoreValue(held.p, peers, ageFit, model, asOf, false).implied);
      foldPred1.push(scoreValue(held.p, peers, ageFit, model, asOf, true).implied);
    }
    let selectedScale = scaleCandidates[0]!, selectedError = Infinity;
    for (const scale of scaleCandidates) {
      const innerActual: number[] = [], innerPredicted: number[] = [];
      for (let inner = 0; inner < 3; inner++) {
        const fit = train.filter((r) => tokenFold(r.p.slug, 3) !== inner), valid = train.filter((r) => tokenFold(r.p.slug, 3) === inner && r.days !== null);
        if (fit.length < 3 || !valid.length) continue;
        const innerPeers = makePeerData(fit), innerAge = fitAge(fit, scale);
        for (const held of valid) {
          innerActual.push(held.p.mcap_usd!);
          innerPredicted.push(scoreValue(held.p, innerPeers, innerAge, model, asOf, true).implied);
        }
      }
      const errors = innerActual.map((truth, i) => Math.abs(innerPredicted[i]! / truth - 1) * 100).sort((a, b) => a - b);
      const error = errors.length ? median(errors) : Infinity;
      if (error < selectedError) { selectedError = error; selectedScale = scale; }
    }
    selectedScales.push(selectedScale);
    const nestedAgeFit = fitAge(train, selectedScale);
    for (const held of test) {
      nestedActual.push(held.p.mcap_usd!);
      nestedPred.push(scoreValue(held.p, peers, nestedAgeFit, model, asOf, true).implied);
    }
  }
  const foldErrors0 = foldActual.map((truth, i) => Math.abs(foldPred0[i]! / truth - 1) * 100).sort((a, b) => a - b);
  const foldErrors1 = foldActual.map((truth, i) => Math.abs(foldPred1[i]! / truth - 1) * 100).sort((a, b) => a - b);
  const nestedErrors = nestedActual.map((truth, i) => Math.abs(nestedPred[i]! / truth - 1) * 100).sort((a, b) => a - b);
  const scaleCounts = Object.fromEntries(scaleCandidates.map((scale) => [scale.toFixed(2), selectedScales.filter((x) => x === scale).length]));
  return {
    sample_size: actual.length,
    median_abs_error_pct_no_age: errors0.length ? round4(median(errors0.slice().sort((a, b) => a - b))) : null,
    median_abs_error_pct_with_age: errors1.length ? round4(median(errors1.slice().sort((a, b) => a - b))) : null,
    spearman_no_age: spearman(actual, pred0), spearman_with_age: spearman(actual, pred1),
    age_improved_median_error: errors0.length ? median(errors1.slice().sort((a, b) => a - b)) < median(errors0.slice().sort((a, b) => a - b)) : null,
    age_improved_rank_correlation: spearman(actual, pred1) !== null && spearman(actual, pred0) !== null ? spearman(actual, pred1)! > spearman(actual, pred0)! : null,
    nested_age: {
      folds: selectedScales.length,
      selected_shrinkage: selectedScales.length ? median(selectedScales.slice().sort((a, b) => a - b)) : 1,
      selection_counts: scaleCounts, median_abs_error_pct: nestedErrors.length ? round4(median(nestedErrors)) : null,
      spearman: spearman(nestedActual, nestedPred),
    },
    fivefold: {
      sample_size: foldActual.length,
      median_abs_error_pct_no_age: foldErrors0.length ? round4(median(foldErrors0)) : null,
      median_abs_error_pct_with_age: foldErrors1.length ? round4(median(foldErrors1)) : null,
      spearman_no_age: spearman(foldActual, foldPred0), spearman_with_age: spearman(foldActual, foldPred1),
    },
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
function rankBootstrap(protocols: SnapshotProtocol[], records: PeerRecord[], tokenRates: Map<string, number>, model: ModelConstants, asOf: string, ageShrinkage: number): { ranges: Map<string, [number, number]>; seed: string } {
  const seed = `token-radar|${asOf}|rank-bootstrap-v2`;
  const random = seeded(seed), ranks = new Map(protocols.map((p) => [p.slug, [] as number[]]));
  if (!records.length) return { ranges: new Map(protocols.map((p) => [p.slug, [1, protocols.length]])), seed: '00000000' };
  for (let sample = 0; sample < model.bootstrap_replicates; sample++) {
    const boot = Array.from({ length: records.length }, () => records[Math.floor(random() * records.length)]!);
    const peers = makePeerData(boot), ageFit = fitAge(boot, ageShrinkage);
    const order = protocols.map((p) => ({ p, value: scoreValue(p, peers, ageFit, model, asOf, true).implied * tokenRates.get(p.slug)! }))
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
  const watchlist = new Set(snapshot.watchlist), records = peerRecords(snapshot), peers = makePeerData(records);
  const ageValidation = fitValidation(records, model, snapshot.as_of), ageFit = fitAge(records, ageValidation.nested_age.selected_shrinkage);
  const oddsFit = fitOddsValidation(snapshot.protocols, snapshot.as_of), tokenRates = oddsFit.crossfitRates;
  if (tokenRates.size !== snapshot.protocols.length) throw new Error(`token-record cross-fit produced ${tokenRates.size} rates for ${snapshot.protocols.length} protocols`);
  const estimateOne = (p: SnapshotProtocol) => ({
    p,
    model: estimate(p, peers, ageFit, model, snapshot.as_of, tokenRates.get(p.slug)!),
  });
  const included = new Map<string, ReturnType<typeof estimateOne>>();
  for (const slug of snapshot.watchlist) { const p = index.get(slug); if (p) included.set(slug, estimateOne(p)); }
  const early = snapshot.protocols.filter((p) => !watchlist.has(p.slug) && isCandidate(p))
    .map(estimateOne).sort((a, b) => comparator({ value: a.model.implied_value_usd, p: a.p }, { value: b.model.implied_value_usd, p: b.p }))
    .slice(0, model.early_rows);
  for (const item of early) included.set(item.p.slug, item);
  const ranked = [...included.values()].sort((a, b) => comparator({ value: a.model.implied_value_usd, p: a.p }, { value: b.model.implied_value_usd, p: b.p }));
  const bootstrap = rankBootstrap(ranked.map((x) => x.p), records, tokenRates, model, snapshot.as_of, ageFit.shrinkage);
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
  const tokenRecordedCount = snapshot.protocols.filter(tokenRecorded).length;
  const noTokenSetAside = snapshot.protocols.filter((p) => recordsNoToken(p) && !included.has(p.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model, model_version: MODEL_VERSION,
    accounting: { snapshot_protocols: snapshot.protocols.length, token_recorded: tokenRecordedCount, ranked_no_token: board.length, no_token_set_aside: noTokenSetAside },
    watchlist_size: snapshot.watchlist.length, board_size: board.length, early_size: early.length, live_size: live.length,
    peer_count: peers.global.values.length, global_multiple: round4(peers.global.median), category_peer_counts: categoryPeerCounts,
    size_fit: peers.sizeFit, age_fit: ageFit, age_validation: ageValidation,
    odds_validation: oddsFit.report,
    bootstrap: { replicates: model.bootstrap_replicates, seed: bootstrap.seed, interval_percent: model.bootstrap_interval * 100 },
    gas_estimates: GAS_ESTIMATES,
    rows: board.map((r) => {
      const p = index.get(r.slug)!;
      const farm = farmEconomics(p, r.days_since_listed);
      return {
      rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvl_usd: r.tvl_usd,
      change_7d: r.change_7d, mcap_usd: r.mcap_usd, listed_at: r.listed_at, age_days: r.age_days,
      days_since_listed: r.days_since_listed, implied_value_usd: r.implied_value_usd,
      implied_low_usd: r.model.implied_low_usd, implied_high_usd: r.model.implied_high_usd,
      conditional_launch_value_usd: r.model.conditional_launch_value_usd, peer_token_rate: r.model.peer_token_rate,
      peer_multiple: r.model.selected_multiple, peer_count: r.model.peers_used, peer_basis: r.model.peer_basis,
      confidence: r.model.confidence, rank_low: r.model.bootstrap_rank_low, rank_high: r.model.bootstrap_rank_high,
      age_multiplier: r.model.age_multiplier, is_watchlist: watchlist.has(r.slug), farm_steps: r.farm_steps,
      farm_working_capital_usd: farm.capital, farm_fee_estimate_usd: farm.fees, farm_days: farm.days,
    }; }), live,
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

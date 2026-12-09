# Signal / Token Radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

An offline, filterable radar for protocols whose DefiLlama snapshot records no token. It covers the complete watchlist and ranks other eligible candidates above or below the watchlist TVL floor; the floor is not a ceiling.

## Model

For each candidate, the conditional market-cap estimate and board value are:

```text
conditional cap = Huber size curve(TVL) * category residual * fitted age * modest 7-day momentum
board value = conditional cap * smoothed category-and-age token-record rate
```

The size curve is a Huber fit of log market cap against log TVL on tokenized protocols, with category residual medians shrunk toward the pooled curve. The age coefficient is an ordinary least-squares fit of log(market-cap / TVL) against log(1 + days since listed) on tokenized peers and is centered at the peer median age. Seven-day TVL change has a capped 12% weight.

On 64 leave-one-out token peers, median absolute percentage error is 78.20% without age and 76.70% with age. Spearman rank correlation is 0.5067 without age and 0.4732 with age. Age improves the median error but lowers rank correlation on this snapshot. The dashboard reports both results rather than claiming the age term uniformly helps.

The peer token-record rate is a smoothed category-by-listed-age prevalence from the same snapshot. It is an observational ranking input, not a forecast that a protocol will issue a token or when. In five-fold held-out checks across all 758 protocols (416 with a token recorded), Brier error is 0.2476 for a constant global rate and 0.2172 for the category-age peer rate; AUC is 0.500 and 0.7078 respectively. These metrics describe whether similar protocols carry a token record in this snapshot, not future issuance odds.

Each row shows its conditional cap estimate, peer token-record rate, odds-adjusted board value, days since `listed_at`, and an 80% seeded-bootstrap rank band. The bootstrap resamples frozen peers and the protocol record with a fixed seed derived from the snapshot date; it uses no clock or unseeded randomness. The band describes model sensitivity to this sample, not a probability interval for future rank.

This is a cross-sectional proxy, not a token launch or price prediction. A recorded null means DefiLlama's entry carries no token identifier or symbol; it does not prove the protocol has no token. The snapshot has no revenue, fees, unlocks or token supply, so this model cannot value those fundamentals.

## Farm research

Each row includes a total working-capital-plus-fee budget, a duration, and category-specific steps for lending, DEX liquidity, perps, yield, RWA and other protocols. Every step includes an estimated dollar cost and time. Capital scales by TVL tier; network-fee assumptions vary by chain and are shown in the dashboard. The offline field-plan builder combines selected protocols, capital, static fee estimates and longest duration against a budget you set. It does not connect a wallet or execute transactions. Fees are not live quotes, and no reward or airdrop is promised.

## Run

With Node 22 or later:

```powershell
node main.ts --input ..\token-radar-01-kit\input\snapshot.json --output .\out
```

The program writes `board.json`, `data.js`, a static `dashboard/`, screenshots and a deterministic `dossier.json` to the output directory. Its self-check re-reads the generated board, dashboard and screenshots and exits non-zero when the gate checks fail. The dashboard uses no network requests.

## Snapshot

The board is generated from the competition's frozen snapshot at `2026-11-14`. The live-token view is separate from the pre-token ranking and shows recorded market caps as snapshot data.

## License

MIT. See [LICENSE](LICENSE).

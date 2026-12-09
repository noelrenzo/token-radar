# Signal / Token Radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

An offline, filterable radar for protocols whose DefiLlama snapshot records no token. It covers the complete watchlist and adds eligible candidates below the watchlist TVL floor.

## Model

For each candidate, the implied market-cap proxy is:

```text
round(TVL * blended peer median (market cap / TVL) * fitted age term * modest 7-day momentum)
```

Peer ratios come from tokenized protocols in the same frozen snapshot. Category medians blend toward the market-wide median, with sparse groups leaning more heavily on the global baseline. The age coefficient is an ordinary least-squares fit of log(market-cap / TVL) against log(1 + days since listed) on tokenized peers. It is centered at the peer median age. The dashboard reports leave-one-out median absolute percentage error and Spearman rank correlation both with and without the age term, so its effect is visible even when it does not help. Seven-day TVL change has a capped 12% weight.

On this snapshot's 64 usable leave-one-out peers, median absolute percentage error is 82.94% without age and 83.70% with age. Spearman rank correlation is 0.5133 without age and 0.4815 with age. The fitted age term makes both reported metrics worse here; it is retained as a tested, visible input rather than presented as an improvement.

Each row shows days since `listed_at` and an 80% seeded-bootstrap rank band. The bootstrap resamples the frozen peer records with a fixed seed derived from the snapshot date; it uses no clock or unseeded randomness. The band describes model sensitivity to this peer sample, not a probability interval for future rank.

This is a cross-sectional proxy, not a token launch or price prediction. A recorded null means DefiLlama's entry carries no token identifier or symbol; it does not prove the protocol has no token. The snapshot has no revenue, fees, unlocks or token supply, so this model cannot value those fundamentals.

## Farm research

Each row includes a total working-capital-plus-fee budget, a duration, and category-specific steps for lending, DEX liquidity, perps, yield, RWA and other protocols. Every step includes an estimated dollar cost and time. Capital scales by TVL tier; network-fee assumptions vary by chain and are shown in the dashboard. Fees are static planning estimates, not live quotes, and no reward or airdrop is promised.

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

# Signal / Token Radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/competitions/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/rank.svg)](https://make.fun/competitions/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/reward.svg)](https://make.fun/competitions/token-radar-01)

An offline, filterable radar for protocols whose DefiLlama snapshot records no token. It ranks the full watchlist and adds up to 160 candidates below the watchlist's TVL floor.

## Model

For each candidate, the implied market-cap proxy is:

```text
round(TVL × blended peer median (market cap / TVL) × modest 7-day momentum)
```

Peer ratios come from tokenized protocols in the same frozen snapshot. Category medians blend toward the market-wide median, with sparse groups leaning more heavily on the global baseline. The detail card shows the peer count, confidence label and 25th–75th percentile estimate range. Seven-day TVL change has a capped 12% weight. Listed age is context only; it does not inflate the estimate.

This is a cross-sectional proxy, not a token launch or price prediction. A recorded null means DefiLlama's entry carries no token identifier or symbol; it does not prove the protocol has no token. The snapshot has no revenue, fees, unlocks or token supply, so this model cannot value those fundamentals.

## Run

With Node 22 or later:

```powershell
node main.ts --input ..\token-radar-01-kit\input\snapshot.json --output .\out
```

The program writes `board.json`, `data.js`, a static `dashboard/`, screenshots and a deterministic `dossier.json` to the output directory. The dashboard uses no network requests.

## Farm research

Each board row includes six practical research steps. They begin with verifying the official app and supported chain, suggest a small reversible action only where the category supports one, and call out that no points or token reward is guaranteed. Risk and exit checks are part of the plan.

## Snapshot

The board is generated from the competition's frozen snapshot at `2026-11-14`. The live-token view is separate from the pre-token ranking and shows recorded market caps as snapshot data.

## License

MIT. See [LICENSE](LICENSE).

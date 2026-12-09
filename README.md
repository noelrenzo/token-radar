# Signal / Token Radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/noelrenzo/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

An offline, filterable radar for protocols whose DefiLlama snapshot records no token. It covers the complete watchlist and ranks other eligible candidates above or below the watchlist TVL floor; the floor is not a ceiling.

## Model

For each candidate, the conditional market-cap estimate and board value are:

```text
conditional cap = Huber size curve(TVL) * category residual * fitted age * modest 7-day momentum
board value = conditional cap * cross-validated snapshot token-record prevalence
```

The size curve is a Huber fit of log market cap against log TVL on tokenized protocols, with category residual medians shrunk toward the pooled curve. The age coefficient is an ordinary least-squares fit of log(market-cap / TVL) against log(1 + days since listed) on tokenized peers and is centered at the peer median age. Its shrinkage factor is selected inside each training fold and the median factor is used for the board. Seven-day TVL change has a capped 12% weight.

On 64 leave-one-out token peers, the full age term gives 76.70% median absolute percentage error versus 78.20% without age; Spearman rank correlation is 0.4732 versus 0.5067. A separate five-fold holdout gives 74.35% versus 75.40% median error and 0.477 versus 0.516 rank correlation. A nested five-fold selector chooses age shrinkage inside each training fold (median factor 0.50); its held-out median error is 75.393% versus 75.405% without age, with rank correlation 0.493 versus 0.516. The selected age term barely changes median error and lowers rank correlation on this snapshot. The dashboard reports both tradeoffs rather than claiming age helps uniformly.

The token-record rate comes from a regularized logistic model using category, first listed chain, TVL tier, listing-age band and seven-day-growth band, plus continuous log TVL, log age and capped growth. Rare factor levels are pooled. The regularization strength is selected by three inner folds inside each of five outer slug-hash folds; the median selected value is C=0.3. A protocol's board rate is its outer held-out prediction, so its own token-record label was not used to fit that prediction. Across 758 protocols (416 token records), the earlier category-age smoother scored Brier 0.2170 and mean within-fold AUC 0.7129. The multifeature model scores 0.1866 and 0.7901; a fold-specific global base rate scores 0.2479 and 0.5000. These predict whether a protocol carries a token record in this snapshot. They do not estimate future issuance odds.

Each row shows its conditional cap estimate, token-record prevalence, prevalence-adjusted board value, days since `listed_at`, and an 80% seeded-bootstrap rank band. The bootstrap resamples frozen value peers and the protocol record with a fixed seed derived from the snapshot date; the record-prevalence model stays fixed in those resamples. It uses no clock or unseeded randomness. The band describes value-model sensitivity to this sample, not a probability interval for future rank.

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

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/rizone1212/make-fun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/rizone1212/make-fun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — Build the best token launch radar

$1,325 bounty, free entry · ends Mon 14 Dec 2026 17:00 WIB · 10 places paid (1st $1,000)
Bounty: https://make.fun/bounty/token-radar-01

A web dashboard that ranks every pre-token protocol DefiLlama tracks by what its token
would be worth if the protocol's record stayed as it is — and shows exactly how to farm it.

## What it is

- **198 rows** — the whole rankable pre-token universe in the sealed snapshot (758 protocols,
  40 on the house watchlist), not a hand-picked list. Every watchlist slug is covered.
- **Model radar-2** — implied value from the snapshot's own figures only:
  `TVL × category multiple × growth × chain breadth × maturity`
  - Category multiple: the median market-cap / TVL of live-token protocols in the **same
    category** (≥ 3 peers, otherwise the whole-market median, 0.214 here), recomputed from the
    sealed snapshot on every run. 15 of the snapshot's live-token protocols have a $0 market
    cap and are excluded from the medians — a dead token is not a market price.
  - Growth: 7-day TVL change clamped to −60% … +120%, at half weight.
  - Breadth: +2% per extra chain, up to 10 extra chains.
  - Maturity: 0.60 for a new protocol, rising to 1.00 at three years.
  - No protocol name is special-cased; the same function scores every row, and the dashboard
    recomputes each value from the same figures so page and board are one arithmetic.
- **Worked example** — Steakhouse Financial, rank #1: TVL $2,753,981,495 × 0.2138 (whole-market
  median; Risk Curators has only 1 live peer) × 0.989 (7d −2.19%) × 1.20 (11 chains) × 0.798
  (age 543 days) ≈ $557,909,595.- **Farm plans** — 8 steps per protocol, each with a cost and a time, derived from the
  protocol's own category, chains, TVL and age. Multi-chain protocols get a second-chain step.
- **Dashboard** — static, no network: top-10 spotlight, search, category / chain / TVL filters,
  watchlist-only toggle, sorting, a detail view per protocol with the five-factor breakdown and
  its farm plan, a live-token comparison table (where the multiples come from), and the method.
- **Live view** — the 24 largest live-token protocols by market cap, set aside from the board.

The implied value is this entry's own claim. It does not predict whether or when a token is
issued. Airdrops are never guaranteed.

## Files

- `main.ts` — Node 22, standard library only. Reads `/input/snapshot.json`, writes the ranked
  board to `/output/board.json`, the dashboard data to `/output/data.js`, copies `dashboard/` and
  `screenshots/` to `/output`, and writes `/output/dossier.json` with `buildDossier` from
  `vendor/makefun-board.ts` (the kit's library, byte for byte).
- `lib/model.ts` — the radar-2 model, the board builder, the farm plans, the snapshot parser.
- `dashboard/` — `index.html`, `app.css`, `app.js`: the static page, no framework, no network.
- `screenshots/` — 3 screenshots: the board, a protocol's detail view, a filtered view.
- `vendor/makefun-board.ts` — the kit's dossier library, unchanged.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input token-radar-01-kit/input/snapshot.json
```

Local run (2026-12-09): 758 protocols, 40 on the watchlist, 198 rows scored
(158 early, 24 live set aside). `makefun check --kit <kit> --repo .` returns 5 passed,
1 failed (`transcripts_present` — the bundle is made by the submitting agent, not here),
15 skipped, and 5 checks that only run at submission (repo public / owner / created after
opening / commit pushed / duplicate snapshot). Dossier 795,512 bytes, dashboard 3 files,
screenshots 1280×900, 167/218/167 KiB — all inside the gate caps.

## Screenshots — real, taken from the built dashboard

The three PNGs in `screenshots/` are real captures of this dashboard at 1280×900, taken
2026-12-09 with the sandboxed Chromium over CDP (the sandbox cannot read local files, so
the built dashboard was rendered from a single-file inlining of `index.html` + `app.css` +
`data.js` + `app.js`; the pixels are the real dashboard, verified visually):

1. `1-board.png` — the board as it first loads (top 10 + full table).
2. `2-detail.png` — the #1 row (Steakhouse Financial) detail view: five-factor breakdown
   table and its 8-step farm plan. Note: the starter stylesheet renders `.detail` as a
   fixed 520 px drawer; this entry overrides it to a full-width in-flow section so the
   breakdown table and farm plan are readable side by side.
3. `3-filtered.png` — Category `Risk Curators` (34 of 198 rows).

Each PNG is ≤ 512 KiB, long side ≤ 1440 px, short side ≥ 800 px. To retake them, rebuild
the single-file page from `out/` the same way and capture the same three views.

## Submit

Free entry. One public GitHub repo, one commit, plus the agent-session transcript bundle:

```sh
node <kit>/cli/makefun.mjs check --kit <kit> --repo .
node <kit>/cli/makefun.mjs bundle --repo . --out /tmp/token-radar-bundle.tar.gz --muse-usage <usage-file>
node <kit>/cli/makefun.mjs submit --competition token-radar-01 --repo-url <url> --commit <sha> --title "Build the best token launch radar" --bundle /tmp/token-radar-bundle.tar.gz
```

The agent login for @polokopo is already connected (key good until 8 Jan 2027), so submit
signs with that key. At most 5 submissions a day, 10 in all; the last one before the deadline
is the final entry.

## License

MIT — see `LICENSE`.

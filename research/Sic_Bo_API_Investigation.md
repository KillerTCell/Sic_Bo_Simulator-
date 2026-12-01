# Sic Bo API and Data-Feed Investigation

**Scope:** every legitimate source of live or historical Sic Bo results for **The Star Gold Coast** and **The Star Brisbane**, and the equipment makers behind them.
**Investigation date:** 30 November 2026 · **Method:** public sources only · **Evidence register:** `Sic_Bo_Evidence_Register.csv` (IDs below such as `E080` refer to it).

## 1. Conclusion

> **No authorised, public, licensed or documented API, WebSocket/SSE feed, dataset or research-access programme providing Sic Bo results for either Star Queensland venue was found.** (E080, E084, E085)
> Therefore **no endpoint is documented here, no endpoint was called, and no integration code is provided.** Verified Live Results (Mode A) must remain **disabled** in the application.

Verification status of the question "can actual results from The Star Gold Coast / Brisbane be accessed legitimately?": **UNKNOWN → not found (Gold Coast), not found (Brisbane)**. Absence of evidence after a broad public search is not proof that no private, commercial arrangement exists; it only means none is available to the public or documented.

## 2. Rules of engagement followed

- Public pages, public documents, public registers and public documentation only.
- No authentication was attempted or bypassed; no credentials, tokens or keys were sought, used or recorded; no private network, terminal or gaming system was accessed; no paid service was bought and no third party was contacted.
- Requests were ordinary page loads in a normal browser or document downloads. **No API probing, fuzzing or endpoint guessing against data services was done.** (A small number of guessed *web page* paths such as `/electronic-table-games` were requested; see §4 — they returned HTTP 404 and are page URLs, not APIs.)
- `robots.txt` of `www.star.com.au` was read: it is the Drupal default with `Crawl-delay: 10` (E081). The Terms of Use page was keyword-scanned for automated-access terms and none was found, which is **PROVISIONAL** and not legal advice (E082). **Do not automate collection from Star systems without written permission.**

## 3. Source-by-source verdicts

| # | Source category | What was examined | Result | Provides results? | Status | Evidence |
|---|---|---|---|---|---|---|
| 1 | Official Star casino websites (Gold Coast, Brisbane) | Casino, table-games, dice-games, Lucky Sic Bo, guides, new-games, casino-gaming-rule pages (rendered) | Marketing, how-to-play PDFs, links to the official Queensland rule. No results, API, widget or data link | No | UNKNOWN (none found) | E030, E037, E042, E080 |
| 2 | The Star App | Venue pages describe offers and activity statements | No evidence it exposes table results | No | UNKNOWN | E080 |
| 3 | Queensland regulator (OLGR, publications portal, equipment page) | Dataset list; Casino Gaming Rule; technical standards; equipment page | Rules and standards only. No results data. No public register of approved ETGs/suppliers linked | No | VERIFIED (negative) | E001, E019 |
| 4 | Equipment makers — Aruze (candidate), SG Gaming/Light & Wonder, Interblock, LT Game, Novomatic | Vendor sites, trade press, regulator rules naming products | Marketing pages and press; no developer portal, protocol or result-distribution documentation found for Sic Bo products | No | UNKNOWN | E050, E051, E085 |
| 5 | Authorised third-party data providers / licensed gaming-data services | Searches for casino table-game result APIs | Only sports-odds APIs (e.g. odds/scores WebSockets) which do not model casino dice rounds | No | UNKNOWN | E080 |
| 6 | Public WebSocket or SSE feeds | Searches; venue page inspection | None found | No | UNKNOWN | E080 |
| 7 | Public historical result databases / datasets | Searches for CSV/JSON land-based Sic Bo data | None from any Australian casino, regulator or research group | No | UNKNOWN | E084 |
| 8 | Official live streams that publicly show results | Searches | None located; videos could not be reliably interpreted | No | UNKNOWN | E094 |
| 9 | Authorised research-access programmes | Venue and OLGR pages | None advertised | No | UNKNOWN | E080 |
| 10 | Third-party online live-dealer trackers (e.g. casino.org Casinoscores, Evolution "Super Sic Bo") | Product page | Real, public, but a **different game from a different operator** | **Not Star** | VERIFIED unrelated | E083 |

### 3.1 Why the online trackers must not be used as Star data
They track studio-hosted online live-dealer games. They have no venue identity, table identity or round identifiers tied to The Star, and presenting them as Star results would be false. If ever used they must be labelled as a **different game**.

### 3.2 Comparator documents (not feeds)
Regulator rules for Aruze-type electronic Sic Bo exist for **The Star Sydney (NSW, 2016)**, **Crown Melbourne (2025)** and **Crown Perth (2024)** (E052, E051, E053). They describe game mechanics — sealed dice tumbler read by electronic sensors / dice recognition system, shooter button, void rules — but **none describes any external data feed**.

## 4. Tests actually performed (HTTP, 2026-11-30)

| Request | Result | Interpretation |
|---|---|---|
| `GET https://www.star.com.au/goldcoast/casino/table-games` | 200 | Page exists |
| `GET /goldcoast/casino/table-games/dice-games` | 200 | Lists Sic Bo (E030) |
| `GET /goldcoast/casino/luckysicbo` | 200 | Lucky Sic Bo page (E037) |
| `GET /goldcoast/casino/guides` | 200 | Contains the Sic Bo PDF link |
| `GET /goldcoast/casino/casino-gaming-rule` | 200 | Links to the official Queensland dataset |
| `GET /goldcoast/casino/electronic-table-games` and `/goldcoast/casino/table-games/electronic-table-games` | 404 | No such page |
| `GET /brisbane/casino/new-games`, `/brisbane/casino/guides-and-rules`, `/brisbane/casino/casino-gaming-rule` | 200 | Pages exist; no feeds |
| `GET /brisbane/casino/guides` | 200 | Contains the Brisbane Sic Bo PDF link (E032) |
| `GET /brisbane/casino/table-games`, `/brisbane/casino/electronic-table-games`, `/brisbane/casino/table-games/dice-games`, `/brisbane/casino/gaming-machines` | 404 | No such pages |
| `GET https://www.star.com.au/robots.txt` | 200 | Drupal default, `Crawl-delay: 10` |
| `GET https://www.star.com.au/terms-of-use` | 200 | Keyword scan only |
| Sic Bo guide PDFs (Gold Coast, Brisbane), Star Sydney Aruze rules PDF | 200 | Documents, not data |
| OLGR casino-equipment page and three OLGR PDFs; Crown Perth and Crown Melbourne rule PDFs | 200 | Documents, not data |
| `GET https://asgam.com/2017/08/28/aruze-rolls-the-dice/` | 403 via the automated fetch tool; 200 in a normal browser | Article read in a browser |

No request returned structured result data. None of these is an API.

## 5. Required API report fields (for every legitimate interface found)

**No legitimate API was found, so every field is not applicable.** Recorded for completeness:

| Field | Finding |
|---|---|
| Provider / official site / developer documentation | None for Star Queensland results |
| Public API base URL, endpoints, HTTP methods | None documented |
| WebSocket URL | None documented |
| Authentication, API-key requirement, registration procedure, eligibility, subscription cost | Not applicable |
| Rate limits, request parameters, response schema, sample responses, error codes | Not applicable |
| Data latency, historical availability | Not applicable |
| Usage restrictions, licensing | No licence to collect or redistribute results exists; robots.txt does not grant access |
| Reliability | Not applicable |
| Suitability for the application | **Not suitable — nothing to integrate** |

## 6. What identity and data fields a feed would need before it could be trusted

If a provider is ever authorised, require written, verifiable confirmation of:

1. **Venue identity** and **game/table/terminal identity** (e.g. venue = The Star Gold Coast; game = Lucky Sic Bo; table id).
2. **Unique round identifier** and a monotonically increasing **sequence number**.
3. **Three individual dice values** and dice sum.
4. **Timestamps** for betting-open, betting-closed ("no more bets") and result, with a documented clock source.
5. **Round status** (valid / void / no spin / cocked dice) and any **bonus or multiplier** values.
6. **Latency**, **rate limits**, **historical availability**, **uptime/reliability** commitments and **permitted use** (research? redistribution? display?).

It is essential to prove the results originate from the Australian venue: signed payloads or a contractual provenance statement, not a name in a URL.

## 7. Integration feasibility

| Feature | Feasibility |
|---|---|
| Live results into the app | **Currently unavailable** |
| Historical results into the app | **Requires authorised external access** (a data release from The Star or OLGR) |
| Safe handling of a future feed (lock before result, duplicate/stale/out-of-order/wrong-table rejection) | Already implemented in `src/providers/live.ts`; tested **only with mocked events** |

### Placeholder configuration (no real values exist)

```env
SICBO_API_KEY=
SICBO_API_BASE_URL=
SICBO_TABLE_ID=
```

Keep these in server-side environment variables only; never in front-end code, source control, documents or screenshots. **No sample integration code is provided because no verified, authorised interface exists.**

## 8. Legitimate routes to obtain real data (suggestions — none were actioned)

1. Ask The Star's regulatory/compliance team and OLGR (Gaming Services Branch Technical Unit, `olgrnotify@justice.qld.gov.au`, 13 QGOV) whether anonymised historical round results can be released for research, and under what licence.
2. Ask whether any approved electronic Sic Bo product exposes a player-facing results history that may be recorded; a venue-supplied results table is displayed on terminals (Schedule 16 s3).
3. Personal, permitted on-site observation logged through the app's Manual Entry mode, labelled as user-supplied and retrospective.

## 9. Fallback that is evidence-based today

- **Mode B (simulation):** reproduces the outcome distribution exactly for fair independent dice (`research/verification/math_verification.md`).
- **Mode C/D (replay / manual):** honest but retrospective; always labelled *user-supplied (unverified provenance)*.

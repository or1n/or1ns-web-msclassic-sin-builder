# MSClassic Sin Builder (or1ns-web-msclassic-sin-builder)

**Plans the cheapest gear for an assassin's damage target in MapleStory Classic**

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- showcase:begin -->

[![Open repo](https://img.shields.io/badge/Open%20repo-or1ns--web--msclassic--sin--builder-2ea043?style=for-the-badge&logo=github)](https://github.com/or1n/or1ns-web-msclassic-sin-builder)

**MSClassic:** [Hub (Wiki)](https://github.com/or1n/or1ns-web-msclassic-hub) · [Sin Builder](https://github.com/or1n/or1ns-web-msclassic-sin-builder) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [Market](https://github.com/or1n/or1ns-web-msclassic-market) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)  
**Personal:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Resume Builder](https://github.com/or1n/or1ns-web-personal-resume) · [Invoices](https://github.com/or1n/or1ns-web-personal-invoices) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter) · [App Inventory](https://github.com/or1n/or1ns-web-personal-app-inventory) · [Tray](https://github.com/or1n/or1ns-web-personal-tray)  
**Monoframe:** [Monoframe site](https://github.com/or1n/or1ns-web-monoframe)  
**Shared base:** [Shared UI/UX library](https://github.com/or1n/or1ns-web-shared)

**Theme.** The pixel-art MapleStory style, used only by the MapleStory Classic web apps, MWatch and the Chrome extension. It has a pixel loading bar with percent and time left.

### How Sin Builder works

![How Sin Builder works](docs/diagrams/how-it-works.svg)

### Screenshots

**Stack.** Front end: plain ES modules drawn with lit-html (Trusted Types and a strict CSP). Back end: the MSClassic hub (Node 26, `node:http`, `node:sqlite`) on port 8770, which owns the data and the maths; the page only sorts, filters and draws. The character preview comes from maplestory.io.

#### Character builder: equips, inventory, stats

Equipment slots, inventory and stats, with the character preview drawn from the equipped items.

<img src="docs/screenshots/01-builder.png" width="900" alt="Character builder: equips, inventory, stats">

#### Bargain finder

Items that give the most damage per meso at today's prices.

<img src="docs/screenshots/02-bargains.png" width="900" alt="Bargain finder">

#### Budget and builder

The cheapest gear that reaches a damage target within a budget.

<img src="docs/screenshots/03-budget.png" width="900" alt="Budget and builder">

#### Every way to add damage, slot by slot

Every upgrade for every slot, ranked by damage gained.

<img src="docs/screenshots/04-damage-per-slot.png" width="900" alt="Every way to add damage, slot by slot">

#### Light theme

The same page in the light theme.

<img src="docs/screenshots/99-light.png" width="900" alt="Light theme">

Dark theme, transparent PNG, one isolated element, rounded corners, tight crop; one light-theme shot per repo.

<!-- showcase:end -->

<!-- credits:begin -->

## Thanks and credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). The game art and data used here were extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026), with our own extractor, `msclassic/apps/hub/tools/wz` (a PKG1 `.wz` reader and an encrypted `.ms` pack reader; `ms-file.mjs` is ported from [WzComparerR2](https://github.com/Kagamia/WzComparerR2), MIT), by or1n. Used non-commercially; all rights belong to Nexon.

Open source, and no credit is taken for any dataset. Only what the game client does not hold comes from players' sites, which belong to their makers: prices, price history, sold lists, player-gathered drops and formulas from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/), [meowdb](https://meowdb.com/msclassic), [ClassicRank](https://classicrank.com/), [g2g.com](https://www.g2g.com/) and [henesys.gg](https://henesys.gg/) (a guide used in the Sin workbook). Thank you.
<!-- credits:end -->

Plan Assassin gear, damage and budget: equip a character, see real stats and damage, pick skills and buffs, and find upgrades by price. Shown with an empty demo character.

![Sin Builder](docs/screenshots/01-hero.webp)

## Features

### Character builder

![Character builder](docs/screenshots/01-hero.webp)

Equip list, equip inventory and a live character preview with stats.

### Stats and damage

![Stats and damage](docs/screenshots/02-character-stats.webp)

Base stats, gear totals, Lucky Seven damage, crit and citizenship, all computed by the hub.

### Skills and buffs

![Skills and buffs](docs/screenshots/03-skills-and-buffs.webp)

Skill points per job with their effects, and one buff per kind to include in the maths.

### Items to scan

![Items to scan](docs/screenshots/04-items-to-scan.webp)

Pick which items to read prices for; filter by type, class, stats and level.

### Loader

![Loader](docs/screenshots/05-loader.webp)

A staged progress loader shows each request while the page starts.

## How it is built

- **Stack**: vanilla JavaScript drawn with lit-html, the shared design system, and the MSClassic hub (Node 26, built-ins only, `node:sqlite`) for data and maths.
- **Data flow**: the extension and the game extract feed the hub; the app only asks and draws.

```mermaid
flowchart LR
  X[Chrome extension] -->|captures| H[(Hub: node:sqlite)]
  G[Game extract] --> H
  H -->|memoised JSON, ETag| A[Sin Builder]
  A -->|lit-html + shared design| U[You]
```

- **Security**: answers only on this PC and to its own pages; the shared guard adds rate limits and blocking, a strict Content-Security-Policy with Trusted Types (pages draw only through lit-html), and no secrets in code. Personal data stays in the user's data folder and is never committed.
- **Caching and speed**: app files are fingerprinted (`?v=`) and cached for a year, pages revalidate with ETag and answer 304; responses are gzip/brotli compressed; the hub memoises heavy endpoints.
- **Testing**: unit tests sit next to the code; `node scripts/check.mjs` runs tests, types, lint, raw-HTML, secret and docs checks.
- **Performance (measured)**: DOM ready in about 0.5 s (measured).

## How it works with the rest

- **Hub** (`msclassic/apps/hub`, port 8770): owns the database, the API and all game maths. Sin Builder only asks for field groups, paged and capped, and draws the answers.
- **Chrome extension** (`msclassic-market`): reads market pages in the user's own browser and posts what it saw to the hub; the apps then show the fresh data.
- **Shared** (`shared/`): one design system (tokens, tables, charts, steppers, loader, menu), the lit-html view helper and the server guard, imported by path so every app changes together.

> Plans an Assassin's gear, scrolls and stars for a budget: damage per throw, what each upgrade adds per million meso, and the cheapest next buy.

Part of [or1n's web apps](https://github.com/or1n/or1ns-web-apps) · repo `or1ns-web-msclassic-sin-builder` · app

## What it does

- Character builder: equips, item stats (clean against scrolled and the maximum), look picker (skin, hair, face), buffs, presets that follow your changes.
- Budget kept separate from gear you already own; selling replaced gear adds to the budget.
- Planner with expected costs, NPC shop prices against market prices, and the numbers behind every plan: what +1 of each stat adds to damage for your character (LUK, DEX, STR, W.ATK, crit rate, crit damage).
- Best build for your budget: the whole build searched at once (`apps/hub/formulas/sin/optimize.mjs`): every listed piece with scrolls of the best types, an overall or a top and a bottom, star sets, gear you own and replace sold at the market price less the fee. Gives the most damage for any budget (3 to 6% more than taking the best next step again and again), the damage you can count on 9 times in 10, and the cheapest build for each damage level.
- Every way to add damage, worked out for your character from the market of the last 6 hours: swap to any listed piece (clean, pre-scrolled, finished), one more scroll, use up all open slots, buy a piece and scroll it to the end, and star sets. Each way shows its cost, the damage it adds, damage per meso and exactly which stats change.

## Run

Served by the hub: start the hub, open http://127.0.0.1:8770/sin-builder/

## Built with

Vanilla JavaScript drawn with lit-html (`js/app/`: `main`, `planner-view`, `ways`, `avatar`, `catalog`, `craft`, `data`). The damage, build, ranking and whole-build search maths is not in the app: it lives in the hub (`apps/hub/formulas/sin/`: `damage`, `build`, `optimize`, `ranking`, `skills`, with tests beside them) and is imported from `/formulas/`. The bargain hunt runs on the hub's shared hunt engine (`/api/hunt`). Reads items, stats, NPC shops, looks, buffs and listings from the hub with explicit limits and in parallel behind the loader overlay; presets and characters are kept in the hub prefs. Item names are matched exactly and male and female pieces stay separate (stats keyed `name#id`). Edits run inside `keepPosition`; a stat change redraws only the stat window and item stats.

## Related repos

| Repo | Relation |
| --- | --- |
| [or1ns-web-apps](https://github.com/or1n/or1ns-web-apps) | umbrella: links every repo as a submodule |
| [or1ns-web-shared](https://github.com/or1n/or1ns-web-shared) | used by this repo |
| [or1ns-web-msclassic-hub](https://github.com/or1n/or1ns-web-msclassic-hub) | used by this repo |

## Data and privacy

This repo holds methods (code, algorithms, parsers, tests). Personal data (saved profiles, holdings, databases, downloaded copies of other sites) stays on the PC and is never committed.

## Saving changes

From the umbrella repo: `node scripts/sync.mjs "what changed"` checks only the changed files, runs the tests (`node scripts/check.mjs`), refuses private-looking files, commits and pushes.

## What changed (December 2026)
- Build: the view no longer redraws whole on a stat change; only the stat window, item stats and the plan's "out of date" note are redrawn. An out-of-date plan stays on screen under a notice (Build again).
- Stars: "Stars wanted in total" (2000 by default); the plan picks the star type by cost per star (Wooden Top and Mokbi before Icicle).
- A "What changes: gear set" table after clicking a plan cell: old vs new piece with its own icon, key stats, and the whole plan's damage per 1M meso.
- Bargain finder and planner: scrolls only for gear a Sin wears (no two-handed blunt weapons).
- Presets and characters kept by the hub are added back if this browser lacks them.
- "Unavailable" marks a listing gone for good (kept out of the plan).
- Listings show "Ch X · Room Y" (the "Free Market <n>" place is dropped).

## Staying in place

Edits (add, change, remove, reload) are wrapped in `keepPosition` from `shared/js/keep-position.mjs`, so the row or box you worked on stays at the same spot in the window: no scroll jump, focus and caret kept. See `shared/UI-DATABASE.md`.

## Load speed

index.html lists the whole static module graph as `modulepreload` links (plain URLs, `data-type="module"` on /shared/js ones so the server does not add ?v=). Without them the 66 modules loaded one import level at a time (DOM ready about 940 ms); with them they load in parallel (about 540 ms). When main.mjs gains or loses a static import, update the list. The live-reload build check now starts after the page has loaded, so it no longer competes with the first requests.

## Security and licence

- Your data stays on your computer: the data folder, databases, logs, tokens and exports are git-ignored and never committed. Report a problem privately through GitHub security advisories.
- Code is (c) or1n under the Attribution License in [LICENSE](LICENSE). MapleStory names and artwork belong to Nexon and Wizet; they appear here only as screenshots and credit.

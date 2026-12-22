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

<img src="docs/screenshots/00-app.png" width="900" alt="Sin Builder: the whole page">

Plan Assassin gear, damage and budget: equip a character, see real stats and damage, pick skills and buffs, and find upgrades by price. The page is shown with a demo character.

**Stack.** Front end: plain ES modules drawn with lit-html (Trusted Types, strict CSP) and the shared design system. Back end: the MSClassic hub (Node 26, `node:http`, `node:sqlite`, port 8770), which owns the data and all damage maths; this app only asks and draws.

**Coding methods.** Every number comes from hub routes (`POST /api/sin/state`, a knowledge base cached by SHA-256 so it is uploaded once); in-flight calls are aborted when a newer one replaces them; one suite loader shows progress, time left and the back-end step.

## Screenshots

Dark theme, menu on the left, 1440 x 900. Personal data is covered with black boxes.

Sin Builder: the character builder with equips and prices. Character name and look are covered.

<img src="docs/screenshots/sin-builder.png" width="900" alt="Sin Builder">

Wide screens: the same page at 2560 and 3840 wide.

<img src="docs/screenshots/sin-builder-2560.png" width="900" alt="Sin Builder at 2560 wide">

<img src="docs/screenshots/sin-builder-3840.png" width="900" alt="Sin Builder at 3840 wide">

## Features

### Equips

Every thief piece that can be worn, filtered by job, level range and slot, searched by name and sorted by level, name or price. The hub supplies the items, their stats and the newest saved price.

<img src="docs/screenshots/f1-equips.png" width="382" alt="Equips">

### Equip inventory

The pieces you own. Replacing a piece adds its sale price to the budget, kept apart from gear you already have.

<img src="docs/screenshots/f2-equip-inventory.png" width="318" alt="Equip inventory">

### Item stats

The selected piece with its needs, and its stats clean, scrolled and at the maximum, with the upgrade slots left.

<img src="docs/screenshots/f3-item-stats.png" width="382" alt="Item stats">

### Clean variants

Clean listings of the selected piece, compared against the average of what has been listed.

<img src="docs/screenshots/f4-clean-variants.png" width="382" alt="Clean variants">

### Character and stats

Level, AP, base stats, gear totals, speed and jump, average damage, Lucky Seven range, crit rate and crit damage, with the mob level, defence and HP you train against. The hub does all the maths; the page only draws the answers.

<img src="docs/screenshots/f5-character-stats.png" width="300" alt="Character and stats">

### Citizenship and crafting

Citizenship town, grade and discount, and the crafting levels that change what a plan costs.

<img src="docs/screenshots/f6-citizenship.png" width="300" alt="Citizenship and crafting">

### Skills

Skill points per job at your level, with each skill's effect, maximum level and buff length. The skill pages come from meowdb through the hub.

<img src="docs/screenshots/f7-skills.png" width="900" alt="Skills">

### Buffs

One buff per kind (attack, crit, accuracy, avoid, speed, jump, defence) to include in the damage maths. A clash between two buffs of one kind is shown.

<img src="docs/screenshots/f8-buffs.png" width="900" alt="Buffs">

### Bargain finder

The cheapest thief gear by one stat in the hub's saved listings, with what each piece would do to your damage. It filters the scan already saved: it loads no new pages.

<img src="docs/screenshots/f9-bargains.png" width="900" alt="Bargain finder">

### Budget and builder

Set a budget in meso (1K to 100M) and the planner works out the whole build for it: pieces, scrolls and stars, what is spent and what is left.

<img src="docs/screenshots/f10-budget.png" width="900" alt="Budget and builder">

### Every way to add damage

Every upgrade for every slot, worked out for your character from the last 6 hours of the market and ranked by damage gained per meso.

<img src="docs/screenshots/f11-damage-ways.png" width="900" alt="Every way to add damage">

### Items to scan

Pick the items whose prices the extension should read next; filter by type, class, stats and level.

<img src="docs/screenshots/f12-items-to-scan.png" width="900" alt="Items to scan">

### Where you train

Choose the map and monster you train against; the damage maths uses its level, defence and HP.

<img src="docs/screenshots/f13-where-you-train.png" width="900" alt="Where you train">

### Math and logic

The equations behind every number, written out so each result can be checked by hand.

<img src="docs/screenshots/f14-math.png" width="900" alt="Math and logic">

### Loader

A ring with the percent, the time left, the page title and what is being read while the page starts.

<img src="docs/screenshots/f15-loader.png" width="218" alt="Loader">

## How it works

![How Sin Builder works](docs/diagrams/how-it-works.svg)

- **Hub** (`msclassic/apps/hub`, port 8770): owns the database, the API and all game maths. Sin Builder asks for field groups, paged and capped, and draws the answers.
- **Chrome extension** (`msclassic-market`): reads market pages in your own browser and posts what it saw to the hub; the page then shows the fresh data.
- **Shared** (`shared/`): the design system, the lit-html view helper and the server guard, imported by path so every app changes together.

## Run

Served by the hub: start the hub, then open http://127.0.0.1:8770/sin-builder/

## Built with

Vanilla JavaScript drawn with lit-html (`js/app/`: `main`, `planner-view`, `ways`, `avatar`, `catalog`, `craft`, `data`). The damage, build, ranking and whole-build search maths is not in the app: it lives in the hub (`apps/hub/formulas/sin/`: `damage`, `build`, `optimize`, `ranking`, `skills`, with tests beside them) and is imported from `/formulas/`. The bargain hunt runs on the hub's shared hunt engine (`/api/hunt`). Reads items, stats, NPC shops, looks, buffs and listings from the hub with explicit limits and in parallel behind the loader overlay; presets and characters are kept in the hub prefs. Item names are matched exactly and male and female pieces stay separate (stats keyed `name#id`). Edits run inside `keepPosition`; a stat change redraws only the stat window and item stats.

## Related repos

| Repo | Relation |
| --- | --- |
| [or1ns-web-apps](https://github.com/or1n/or1ns-web-apps) | umbrella: links every repo as a submodule |
| [or1ns-web-shared](https://github.com/or1n/or1ns-web-shared) | used by this repo |
| [or1ns-web-msclassic-hub](https://github.com/or1n/or1ns-web-msclassic-hub) | used by this repo |

## Security and licence

- Your data stays on your computer: the data folder, databases, logs, tokens and exports are git-ignored and never committed. Report a problem privately through GitHub security advisories.
- Code is (c) or1n under the Attribution License in [LICENSE](LICENSE). MapleStory names and artwork belong to Nexon and Wizet; they appear here only as screenshots and credit.

<!-- credits:begin -->

## Thanks and credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). The game art and data used here were extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026), with our own extractor, `msclassic/apps/hub/tools/wz` (a PKG1 `.wz` reader and an encrypted `.ms` pack reader; `ms-file.mjs` is ported from [WzComparerR2](https://github.com/Kagamia/WzComparerR2), MIT), by or1n. Used non-commercially; all rights belong to Nexon.

Open source, and no credit is taken for any dataset. What the game client does not hold comes from players' sites, which belong to their makers. Item prices come from [cozy.markets](https://cozy.markets/) and [meso.watch](https://meso.watch/), skill pages from [meowdb](https://meowdb.com/msclassic), looks from [msclassicfashion.com](https://msclassicfashion.com/), and the Sin workbook guide from [henesys.gg](https://henesys.gg/), all through the hub. Thank you.
<!-- credits:end -->

## Rules for changes
Sections, front end, back end, database and safety follow [`shared/UI-RULES.md`](../../../shared/UI-RULES.md); this app's own rules are in its `AGENTS.md`.

Startup and loading: the page is usable in about 1 to 2 seconds; "Items to scan" and "Where you train" load in the background and from a cache, with a percentage and time left, and the pre-scrolled item prices arrive after first paint.

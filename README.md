# Sin Builder

**Plans the cheapest gear for an assassin's damage target in MapleStory Classic**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![lit-html](https://img.shields.io/badge/lit--html-324FFF?style=flat-square&logo=lit&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/sin-builder.png" width="900" alt="Sin Builder">

## What it does

- Equips a character and shows its real stats and damage.
- Picks skills and buffs, and finds upgrades by price.
- Lists what to scan and where to train.

Screenshots use a demo character; names are covered; dark theme.

### More screenshots

Wide screens: the same page at 2560 and 3840 wide.

<img src="docs/screenshots/sin-builder-2560.png" width="900" alt="Sin Builder">

<img src="docs/screenshots/sin-builder-3840.png" width="900" alt="Sin Builder">

## Features

| Feature | What you get |
| --- | --- |
| **Character preview** | Your character wearing the chosen pieces, with skin, hair, face and colours, drawn by the hub from the extracted game files. Without the extract a note says what to run (`node tools/wz/extract-sprites.mjs --only=character,items` in the hub). |
| **Equips** | Every thief piece that can be worn, filtered by job, level range and slot, searched by name and sorted by level, name or price. The hub supplies the items, their stats and the newest saved price. |
| **Equip inventory** | The pieces you own. Replacing a piece adds its sale price to the budget, kept apart from gear you already have. |
| **Item stats** | The selected piece with its needs, and its stats clean, scrolled and at the maximum, with the upgrade slots left. |
| **Clean variants** | Clean listings of the selected piece, compared against the average of what has been listed. |
| **Character and stats** | Level, AP, base stats, gear totals, speed and jump, average damage, Lucky Seven range, crit rate and crit damage, with the mob level, defence and HP you train against. The hub does all the maths; the page only draws the answers. |
| **Citizenship and crafting** | Citizenship town, grade and discount, and the crafting levels that change what a plan costs. |
| **Skills** | Skill points per job at your level, with each skill's effect, maximum level and buff length. The skills come from the game files through the hub. |
| **Buffs** | One buff per kind (attack, crit, accuracy, avoid, speed, jump, defence) to include in the damage maths. A clash between two buffs of one kind is shown. |
| **Bargain finder** | The cheapest thief gear by one stat in the hub's saved listings, with what each piece would do to your damage. It filters the scan already saved: it loads no new pages. |
| **Budget and builder** | Set a budget in meso (1K to 100M) and the planner works out the whole build for it: pieces, scrolls and stars, what is spent and what is left. |
| **Every way to add damage** | Every upgrade for every slot, worked out for your character from the last 6 hours of the market and ranked by damage gained per meso. |
| **Items to scan** | Pick the items whose prices the extension should read next; filter by type, class, stats and level. |
| **Where you train** | Choose the map and monster you train against; the damage maths uses its level, defence and HP. |
| **Math and logic** | The equations behind every number, written out so each result can be checked by hand. |
| **Loader** | A ring with the percent, the time left, the page title and what is being read while the page starts. |
### Feature screenshots

<table>
<tr>
<td valign="top"><b>Equips</b><br><br><img src="docs/screenshots/f1-equips.png" width="228" alt="Equips"></td>
<td valign="top"><b>Equip inventory</b><br><br><img src="docs/screenshots/f2-equip-inventory.png" width="191" alt="Equip inventory"></td>
<td valign="top"><b>Item stats</b><br><br><img src="docs/screenshots/f3-item-stats.png" width="228" alt="Item stats"></td>
</tr>
</table>

<table>
<tr>
<td valign="top"><b>Clean variants</b><br><br><img src="docs/screenshots/f4-clean-variants.png" width="228" alt="Clean variants"></td>
<td valign="top"><b>Character and stats</b><br><br><img src="docs/screenshots/f5-character-stats.png" width="190" alt="Character and stats"></td>
<td valign="top"><b>Citizenship and crafting</b><br><br><img src="docs/screenshots/f6-citizenship.png" width="215" alt="Citizenship and crafting"></td>
</tr>
</table>

**Skills**

<img src="docs/screenshots/f7-skills.png" width="605" alt="Skills">

**Buffs**

<img src="docs/screenshots/f8-buffs.png" width="605" alt="Buffs">

**Bargain finder**

<img src="docs/screenshots/f9-bargains.png" width="626" alt="Bargain finder">

**Budget and builder**

<img src="docs/screenshots/f10-budget.png" width="626" alt="Budget and builder">

**Every way to add damage**

<img src="docs/screenshots/f11-damage-ways.png" width="582" alt="Every way to add damage">

**Items to scan**

<img src="docs/screenshots/f12-items-to-scan.png" width="626" alt="Items to scan">

**Where you train**

<img src="docs/screenshots/f13-where-you-train.png" width="601" alt="Where you train">

**Math and logic**

<img src="docs/screenshots/f14-math.png" width="713" alt="Math and logic">

**Loader**

<img src="docs/screenshots/f15-loader.png" width="122" alt="Loader">

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Sin Builder works">

| Layer | How |
| --- | --- |
| **Front end** | Plain ES modules drawn with lit-html; Trusted Types and a strict Content-Security-Policy; styling from the shared library only; pixel theme |
| **Back end** | Local MSClassic hub (`node:http`), which owns the data and all maths; the page asks, then sorts and draws |
| **Data** | SQLite through `node:sqlite` on the hub (WAL mode, bound parameters, declared fields only, paged and capped) |
| **Speed** | Fingerprinted files cached for a year, ETag revalidation (304), gzip and brotli; heavy answers are memoised on the hub |
| **Safety** | Shared server guard: security headers, cross-site write check, rate limit with timed blocks; personal data stays in the user data folder |
| **Quality** | `node:test` files next to the code; type check, lint, raw-HTML and secret scan before every release |

### Coding notes

- All damage, build, ranking and search maths lives on the hub (`formulas/sin/`), tested beside the code.
- A knowledge base is cached by SHA-256, so it is uploaded once; a newer request aborts the one it replaces.
- The page is usable in about 1 to 2 seconds; the two slow lists load in the background with percent and time left.

## Run

Needs **Node 26** and the [web apps checkout](https://github.com/or1n/or1ns-web-apps) with its submodules.

Start the hub, then open `http://localhost:<port>/sin-builder/`:

```powershell
node msclassic/apps/hub/server.mjs
```

## Security

Runs on your own PC and answers only there. No accounts, no secrets in code; your character and budget are never committed. The character picture, and the skin, hair and face pictures, are drawn by the hub from your own game files: no other website is asked for them.

Report a problem privately through this repository's GitHub security advisories.

## Related

**MSClassic suite:** [Hub](https://github.com/or1n/or1ns-web-msclassic-hub) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [Market](https://github.com/or1n/or1ns-web-msclassic-market) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Maple Watch](https://github.com/or1n/or1ns-web-msclassic-maple-watch) · [MWatch](https://github.com/or1n/or1ns-web-msclassic-mwatch) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)

[All repositories](https://github.com/or1n/or1ns-web-apps) · [Shared UI library](https://github.com/or1n/or1ns-web-shared)

## Credits and licence

MapleStory and its art, sprites, icons and game data are by **Nexon** (originally Wizet). Used non-commercially, as a fan project not affiliated with or endorsed by Nexon.

Community data comes from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/), [meowdb](https://meowdb.com/msclassic), [msclassicfashion.com](https://msclassicfashion.com/), [henesys.gg](https://henesys.gg/) and belongs to its makers. Thank you.

Code and design by or1n, under the [Apache License 2.0](LICENSE) ([NOTICE](NOTICE)). Third-party material is listed in [CREDITS.md](CREDITS.md) and keeps its own terms.

<!-- shared:begin -->
> [!NOTE]
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself.
<!-- shared:end -->

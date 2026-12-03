# To do: MSClassic funding hub (A to Z)

Status key: [x] done · [~] started · [ ] not started · [!] blocked (reason given)

## 0. Rules that limit the work
- [!] meowdb.com: no fetching, no scraping. Use its data only after permission (contact@meowdb.com) and with credit.
- [!] meso.watch: blocks automated fetches and its terms forbid crawling. Use only data the user exports.
- [!] cozy.markets: no crawling. Data comes from the Chrome extension, run by the user on pages they open.
- [ ] henesys.gg (guides, damage, accuracy, scrollsim, crafting): read pages slowly (at least 100 ms apart, one page at a time), cite each page, and check its terms first.
- [ ] maplescroller.com, trial.scrollsim.com, maplestory.io: check terms and robots.txt before any reading. Record the result here.

## 1. Data sources and collection
- [~] 1.1 Workbook import (Assassin_damage_planner.xlsx) → `data/assassin-workbook.json`. Done.
- [x] 1.2 Research conversation findings → `data/assassin-findings.json` with source and status. Done.
- [ ] 1.3 Chrome extension: capture listings on cozy.markets/items/<id> for the chosen window (24h), each row with time, stats, price per item, and whether stats are shown. Skip rows without stats. Export as JSON or CSV, and copy to clipboard.
  - [ ] 1.3.a Add a "24h" and "sort by listed" check, read from the page.
  - [ ] 1.3.b Add a "Copy" button and a CSV download.
  - [ ] 1.3.c Add stat parsing: W.Att, slots used/total, upgrades left.
  - [ ] 1.3.d Import into the planner (Market tab), keep the timestamp, show age in days.
- [ ] 1.4 meso.watch: the user exports the price-by-W.ATT list (clean, scrolled, partial) by hand. Parse with `shared/js/csv.mjs`.
- [ ] 1.5 Item list for thief/sin, levels 1–50 (tops, bottoms, overalls, gloves, capes, earrings, claws, stars, shoes, hats, pet equip). Source: henesys.gg items (slow reads, cited) and the user's own checks in game.
- [ ] 1.6 Stat ranges per equip (how far up and down). Source: the same, plus in-game checks.
- [ ] 1.7 Scroll data: success, gain, price, sales, last sold date, "readily available" flag (a scroll sold fewer than N times in 30 days is excluded). Source: market export and crafting data.
- [ ] 1.8 Crafting data (henesys.gg crafting guide) with recipe, fee, and profession level.
- [ ] 1.9 Monsters, accuracy and damage formulas (henesys.gg damage and accuracy pages). Cite each formula.
- [ ] 1.10 Your character: level, LUK, DEX, STR, crit rate, crit damage, accuracy, speed, jump (from the stat window, see §4).

## 2. Model
- [x] 2.1 Damage formula per star throw (workbook formula), checked to 6 decimal places against the workbook. Done.
- [x] 2.2 Base DEX rule (50 claw, 40 clothes). Done.
- [x] 2.3 Scroll expected value, retry until success, resale fraction (assumption, 80%). Done in the workbook.
- [ ] 2.4 Replace the resale fraction with a measured value (user sells one failed item and reports the price).
- [ ] 2.5 Speed and jump: model the speed cap and jump cap, and when jump scrolls beat speed.
- [ ] 2.6 Shoes: add shoe stats and scroll options (shoes not modelled yet).
- [ ] 2.7 Accuracy limit per monster level, from henesys.gg accuracy page.
- [ ] 2.8 Clean vs pre-scrolled vs scroll-yourself per slot, from the market export, using both average and below-average listings.
- [ ] 2.9 Star sets: cost per star (not per set), with 4 sets minimum for recharge time.
- [ ] 2.10 Budget per 1M, from 1M to 30M, each step showing damage gain and gain per meso.

## 3. Pages and UI
- [x] 3.1 Equipment window, vector grid from the Equip tab (`shared/js/equip-window.mjs`). Stars panel sits where the shield is. Done for the planner.
- [x] 3.2 Vertical section menu (`.app-shell`, `.app-nav`) in shared CSS. Not applied to any page yet.
- [ ] 3.3 Apply the shell to the planner, workbook and pot checker, so each tool is one section (portfolio, funding guide, potion calculator, scroll calculator).
- [ ] 3.4 Item picker at the top, with the scroll chosen below it (like henesys.gg scrollsim), without building a simulator.
- [ ] 3.5 Light and dark themes for the equip window and the shell (tokens are in place; check contrast).
- [ ] 3.6 Stat window (Character stat) styled as in the game: name, job, level, HP/MP, STR/DEX/INT/LUK, attack, crit rate, crit damage, speed, jump, accuracy, evasion.
- [ ] 3.7 Item inventory with icons (use only icons the user is allowed to use; check the terms of maplestory.io first).
- [ ] 3.8 Charts for damage per budget, spend per slot, and price history (existing `shared/js/chart.mjs`).
- [ ] 3.9 Footer on every page: sources, GitHub, links to the other apps (done for the planner and workbook; apply to the rest).

## 4. Reference images you sent
- Equip tab layout: hat (top centre), ear (right of hat), cape (left), top, weapon, shield (right), gloves, bottom, shoes, pet equip (bottom right). Used for §3.1.
- Stat window: Skid, Thief Assassin, level 47, ATK 5–7, accuracy 99, crit rate 20%, crit damage 158%, speed 105%, jump 104%, STR 6 (4+2), DEX 34 (28+6), INT 6, LUK 223 (219+4). Use as a test case for §3.6.
- Use inventory: meso 2,256,310. Used for the funding inputs.

## 5. Checks
- [ ] 5.1 Tests for every new maths module (`npm test`).
- [ ] 5.2 Browser check of each page at phone width, dark and light.
- [ ] 5.3 Every number in the UI has a source or is marked assumption or user data.

## 6. Open questions for the user
- Confirm the "readily available" threshold (suggestion: 5+ sales in the last 30 days).
- Send one sold or listed price for a failed scrolled Steel Slain.
- Send the export from cozy.markets (24h, Steel Slain) so the extension format can be tested.
- Confirm whether henesys.gg pages may be read slowly (100 ms apart) for the guides and calculators.

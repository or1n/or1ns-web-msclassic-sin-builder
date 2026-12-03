# Assassin (Sin) level 50: items to collect

Scope: a level 50 thief (Sin) with a claw. Items a level 50 character can wear, plus level 1 to 50 items for the slots that matter. Sources are listed per row. Status: **have data** (in the workbook or a market export), **need** (not yet collected), **excluded** (with reason).

Source keys:
- **WB** = your workbook Assassin_damage_planner.xlsx (imported to data/assassin-workbook.json)
- **FIND** = research conversation (data/assassin-findings.json)
- **M699** = cozy.markets export for item 699, Steel Slain (data/market/item-699.json)
- **MW** = meso.watch (your own CSV exports only)
- **CZ** = cozy.markets (your own extension exports only)
- **MEOW** = meowdb.com: no fetching; use only with permission and credit
- **HG** = henesys.gg: read slowly, cite each page (not yet collected)
- **MS** = maplescroller.com (not yet collected; check its terms)

## Claw
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Steel Slain (clean and scrolled, W.Att 30 to 48) | W.Att, 7 slots | have data (W.Att 31 to 48) | M699, WB |
| Other claws at level 50 or lower | W.Att | need | CZ |
| Claw Attack Lesser (100%, +1) | scroll | have price 60K at El Moth | FIND (MEOW cited) |
| Claw Attack Intermediate (60%, +2) and Greater (10%, +4) | scroll | have price | WB |

## Gloves
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Dark Cleave | LUK 4, crit 2%, 5 slots | have price (40K); recheck | WB |
| Other gloves level 50 or lower (ATT, LUK, DEX, crit) | | need | CZ, MW |
| Gloves ATT scrolls (Lesser, Intermediate, Greater) | | have prices | WB, user |
| Gloves Crit Rate Lesser (crafted, Arcforge 9) | +1 crit | have recipe | FIND (MEOW cited), HG crafting (need) |

## Cape
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Green Napoleon | DEX 3, 5 slots | have price (68.8K) | WB |
| Black Napoleon | LUK 3 | excluded: not in the final plan | WB |
| Cape DEX scrolls (Lesser, Intermediate, Greater) | | have prices | WB |

## Earring
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Pansy Lv45 | crit damage 3%, 5 slots (check in game) | have price 35K; unverified stat | WB, FIND |
| Emerald | crit damage 2% | need price | WB note |
| Faded Maple Leaf | | need | user list |
| Red-Hearted | crit damage | excluded: 11 sales | WB |
| Skull | | excluded: 149 sales (under the 200 rule) | WB |
| Earring DEX / LUK / STR / Crit Dmg scrolls | | have prices | user screenshots |

## Body (top and bottom)
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Green China top and pants | DEX 5 each | have price | WB |
| Brown China top and pants | LUK 5 each | have price, never chosen | WB |
| Red China top and pants | STR | excluded: stats not verified | WB |
| Brown Moon top and pants | LUK 5 each (inferred) | excluded from final; needs check | FIND |
| Sauna Robe | | need prices | user |
| Overall (level 50) | | need | CZ |

## Hat
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Green Sonata | DEX 5 (inferred from colour) | have price 189K; unverified | WB |
| Brown Sonata | LUK 5 | have price 710K; unverified | WB |
| Red Sonata | STR 5 | need | FIND |

Note: the Chief Stan hat is not on Classic (per your correction). Do not add it.

## Shoes (level 50 or lower)
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Green Goni Shoes | DEX +5 (per sixpath.wiki, cited by WB) | need prices and stats check | WB note |
| All other shoes | | need | CZ, HG |
| Shoe scrolls (DEX, speed, jump) | | need | CZ |

## Pet equipment
| Item | Stats | Status | Source |
| --- | --- | --- | --- |
| Pet equip (speed, jump) | | need | your screenshots show the slot; data needed |

## Stars (sets)
| Set | Stars per set | W.ATK | Price | Status | Source |
| --- | --- | --- | --- | --- | --- |
| Wolbi | 500 | 17 | 1,499 per set (5 sets = 2,500 stars) | have | WB |
| Mokbi | | 19 | 233K | have | WB |
| Wooden Top | 800 (3 sets = 2,400) | 19 | 245K | have | WB |
| Kumbi | | 21 | 792K | have | WB |
| Icicle | 800 (3 sets = 2,400) | 21 | 1M | have | WB |
| Tobi | | 23 | 3.95M | have | WB |
| Steely | | | excluded: 37 sales | | WB |

Check: the per-star price (cost ÷ stars) decides, not the per-set price.

## Weapon scrolls and claw bases
Steel Slain is the only claw bought clean and scrolled in the plan (see §Claw). Sapphire Slain is not available to you.

## Potions and buffs
| Item | Status | Source |
| --- | --- | --- |
| Warrior Potion (+10 attack power) | assumed in the workbook | WB |
| Cider (attack power +5, accuracy −5) | have effect, price needed | WB, FIND |
| Haste and speed potion | need | user |

## Stats the model needs (per item)
- W.Att, LUK, DEX, STR, INT, crit rate, crit damage, slots (used and total), speed, jump.
- Each stat's normal range (how far it can roll up and down). Need: HG or in-game checks.

## Excluded (with reason)
- Chaos scrolls: destroy the item on failure; excluded from the model.
- Overall Lesser scrolls: 3 to 5 sales.
- Items under 200 total sales (your filter), unless craftable at a known level.
- NPC-only items your character cannot buy yet (citizenship shop, until about Jan to Feb 2027).

## Price rule
- Prices under 10% of the median of their W.Att group are dropped (fake or accidental listings).
- Counts: at least 1 listing in 1 day, 7 in 7 days, 30 in 30 days before a price is trusted. The 24h export only fills the first.

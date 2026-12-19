# Notes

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

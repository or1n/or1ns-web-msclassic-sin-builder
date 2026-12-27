// Page rules with no DOM and no imports, so they can be tested in node (tests/logic.test.mjs).

/** Run counter: next() starts a run; isCurrent(n) is false once a newer one started. */
export function makeSeq() {
  let n = 0;
  return { next: () => ++n, isCurrent: (m) => m === n };
}

/** Is this piece already the one worn in that slot? (Wearing it again must not sell it or reset it.) */
export const isWorn = (equips, slot, id) => equips?.[slot]?.item === id;

/** What a budget plan depends on. */
export const planSig = (S, gender) => JSON.stringify([gender, S.pieceJob, S.starsTarget, S.equips, S.stars, S.character, S.buffs, S.budget, S.credit, S.planBudget, S.starsCustom]);

/** Run a market read again: nothing read yet, its inputs changed, or it is older than maxAge ms. */
export const needsRun = (prev, sig, now, maxAge = 60000) => !prev || prev.sig !== sig || now - prev.at > maxAge;

/** The saved filter list once the hub answered: the hub is the truth; local-only entries are merged only while they still wait to be uploaded. */
export const savedFromHub = (hubSaved, uploaded, merge) => (uploaded ? hubSaved : merge());

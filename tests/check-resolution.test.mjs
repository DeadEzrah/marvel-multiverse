import test from "node:test";
import assert from "node:assert/strict";
import { applyCheckDifficulty, applyOpposedCheck, parseCheckTotal, resolveCheckOutcome, resolveOpposedOutcome } from "../lib/check-resolution.mjs";

test("check totals reject blanks, nonnumeric values, and fractions without rejecting zero", () => {
  for (const value of [undefined, null, "", "  ", true, false, [], {}, NaN, Infinity, "abc", 1.5, "1.5"]) {
    assert.equal(parseCheckTotal(value), null);
    assert.equal(resolveCheckOutcome({ rollTotal: 10, difficulty: value }), "unresolved");
    assert.equal(resolveOpposedOutcome({ rollTotal: 10, opponentTotal: value }), "unresolved");
  }
  assert.equal(parseCheckTotal(0), 0);
  assert.equal(parseCheckTotal("0"), 0);
  assert.equal(parseCheckTotal(" 15 "), 15);
  assert.equal(parseCheckTotal(-1), -1);
});

test("invalid resolution input never persists success-shaped difficulty zero", async () => {
  const message = { update() { assert.fail("Invalid input must not update the message"); } };
  for (const value of ["", " ", null, undefined, false, 1.5]) {
    const fixed = await applyCheckDifficulty(message, { difficulty: value });
    const opposed = await applyOpposedCheck(message, { opponentTotal: value });
    assert.equal(fixed.success, false);
    assert.equal(fixed.issues[0].code, "CHECK_DIFFICULTY_INVALID");
    assert.equal(opposed.success, false);
    assert.equal(opposed.issues[0].code, "CHECK_OPPONENT_TOTAL_INVALID");
  }
});

test("Marvel M contributes to the total but Fantastic does not turn a failed check into success", () => {
  assert.equal(resolveCheckOutcome({ rollTotal: 16, difficulty: 16, isFantastic: false }), "success");
  assert.equal(resolveCheckOutcome({ rollTotal: 16, difficulty: 16, isFantastic: true }), "fantastic-success");
  assert.equal(resolveCheckOutcome({ rollTotal: 16, difficulty: 17, isFantastic: true }), "fantastic-failure");
  assert.equal(resolveOpposedOutcome({ rollTotal: 16, opponentTotal: 16, isFantastic: true }), "tie");
});

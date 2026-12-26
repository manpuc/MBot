const assert = require("node:assert/strict");
const { test } = require("node:test");
const { safeEvaluate } = require("../utils/mathParser");

test("safeEvaluate handles operator precedence, parentheses, unary operators, decimals, modulo, and exponent", () => {
  assert.equal(safeEvaluate("1 + 2 * 3"), 7);
  assert.equal(safeEvaluate("(1 + 2) * 3"), 9);
  assert.equal(safeEvaluate("-5 + +2"), -3);
  assert.equal(safeEvaluate("-(2 + 3) * 2"), -10);
  assert.equal(safeEvaluate("10 % 3"), 1);
  assert.equal(safeEvaluate("2 ^ 10"), 1024);
  assert.equal(safeEvaluate("2.5 * 4"), 10);
  assert.equal(safeEvaluate("２＋３×（４＋１）÷５"), 5);
  assert.equal(safeEvaluate("10ー3"), 7);
  assert.equal(safeEvaluate("  1  +　2 "), 3);
});

test("safeEvaluate enforces 200-character normalized length boundary", () => {
  const maxValid = "1+".repeat(99) + "1"; // 199 chars
  assert.equal(maxValid.length, 199);
  assert.equal(safeEvaluate(maxValid), 100);

  const len200 = "0" + "+1".repeat(99) + "0"; // 1 + 198 + 1 = 200 chars -> 0+1*98+10
  assert.equal(len200.length, 200);
  assert.equal(safeEvaluate(len200), 108);

  const len201 = "1" + "+1".repeat(100); // 201 chars
  assert.equal(len201.length, 201);
  assert.throws(() => safeEvaluate(len201), /200文字/);
});

test("safeEvaluate rejects invalid inputs, syntax errors, zero division/modulo, overflow, and NaN", () => {
  const cases = [
    ["", /入力されていません/],
    [null, /入力されていません/],
    [undefined, /入力されていません/],
    [123, /入力されていません/],
    ["   　 ", /空です/],
    ["1 + a", /使用できない文字/],
    ["1; process.exit()", /使用できない文字/],
    ["1.2.3", /無効な数値/],
    [".", /無効な数値/],
    ["1 / 0", /0で除算/],
    ["1 % 0", /0で剰余/],
    ["1 + 2)", /余分な文字/],
    ["(1 + 2", /数式が途中で終了/],
    ["1 +", /式が不完全/],
    ["10 ^ 1000", /無限大または無効/],
    ["(-1) ^ 0.5", /無限大または無効/],
  ];

  for (const [formula, pattern] of cases) {
    assert.throws(() => safeEvaluate(formula), pattern, `Expected ${String(formula)} to throw ${pattern}`);
  }
});

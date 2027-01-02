const assert = require("node:assert/strict");
const { test } = require("node:test");
const calc = require("../commands/calc");

async function runCalc(formula) {
  const replies = [];
  await calc.execute({
    options: {
      getString(name) {
        assert.equal(name, "formula");
        return formula;
      },
    },
    async reply(message) {
      replies.push(message);
    },
  });
  assert.equal(replies.length, 1);
  const [reply] = replies;
  assert.equal(reply.embeds.length, 1);
  return { reply, embed: reply.embeds[0].toJSON() };
}

test("/calc accepts full-width input and honors operator precedence", async () => {
  const { embed } = await runCalc("２＋３×（４＋１）");
  assert.equal(embed.title, "計算結果");
  assert.deepEqual(embed.fields, [
    { name: "数式", value: "`２＋３×（４＋１）`" },
    { name: "結果", value: "`17`" },
  ]);
});

test("/calc reports division by zero as an ephemeral error", async () => {
  const { reply, embed } = await runCalc("10÷（３ー３）");
  assert.equal(reply.ephemeral, true);
  assert.equal(embed.title, "計算エラー");
  assert.equal(embed.description, "0で除算することはできません。");
  assert.equal(embed.color, 0xff0000);
});

test("/calc trims and bounds whitespace-padded >1024-char formulas safely", async () => {
  const { embed } = await runCalc(" ".repeat(1100) + "1+2" + " ".repeat(50));
  assert.equal(embed.title, "計算結果");
  assert.equal(embed.fields[0].value, "`1+2`");
  assert.ok(embed.fields[0].value.length <= 1024);
  assert.equal(embed.fields[1].value, "`3`");
});

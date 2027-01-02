const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { test } = require("node:test");
const { PermissionFlagsBits, PermissionsBitField } = require("discord.js");
const axios = require("axios");

const timeoutCmd = require("../commands/timeout");
const banList = require("../commands/ban-list");
const clear = require("../commands/clear");
const janken = require("../commands/janken");
const lottery = require("../commands/lottery");
const firstWord = require("../commands/first-word");
const randomCmd = require("../commands/random");
const count = require("../commands/count");
const memo = require("../commands/memo");
const help = require("../commands/help");

function makeMockInteraction(overrides = {}) {
  const calls = { replies: [], edits: [], sent: [], deferred: false };
  const interaction = {
    deferred: false,
    replied: false,
    inGuild: () => true,
    client: { user: { id: "bot-id" } },
    user: { id: "u1", tag: "tester#0001", username: "tester" },
    guild: { id: "g1", ownerId: "owner-id" },
    options: {
      getUser: () => null,
      getInteger: () => null,
      getString: () => null,
      getAttachment: () => null,
    },
    async deferReply() {
      interaction.deferred = true;
      calls.deferred = true;
    },
    async reply(msg) {
      interaction.replied = true;
      calls.replies.push(msg);
      return msg;
    },
    async editReply(msg) {
      calls.edits.push(msg);
      return msg;
    },
    ...overrides,
  };
  return { interaction, calls };
}

function makeFakeCollector() {
  const collector = new EventEmitter();
  collector.stoppedReasons = [];
  collector.stop = (reason = "user") => {
    collector.stoppedReasons.push(reason);
    collector.emit("end", new Map(), reason);
  };
  return collector;
}

function makePerms(bits = []) {
  return new PermissionsBitField(bits);
}

test("/timeout enforces permissions, hierarchy, bounds, and truncates long reasons", async () => {
  const baseTarget = {
    id: "target-id",
    user: { tag: "victim#0001" },
    roles: { highest: { position: 5 } },
    moderatable: true,
    calls: [],
    async timeout(ms, reason) {
      this.calls.push({ ms, reason });
    },
  };

  // DM rejected
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await timeoutCmd.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  // Executor missing permission
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([]), roles: { highest: { position: 10 } } },
    });
    await timeoutCmd.execute(interaction);
    assert.equal(calls.replies[0].embeds[0].toJSON().title, "権限エラー");
  }

  // botMember null
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 10 } } },
      guild: { id: "g1", ownerId: "owner-id", members: { me: null } },
    });
    await timeoutCmd.execute(interaction);
    assert.equal(calls.replies[0].embeds[0].toJSON().title, "Bot権限エラー");
  }

  // Invalid duration bounds
  for (const badDur of [0, -1, 2419201]) {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 10 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: { me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 20 } } } },
      },
      options: { getUser: () => ({ id: "target-id" }), getInteger: () => badDur, getString: () => "reason" },
    });
    await timeoutCmd.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /28日間/);
  }

  // Self, bot, and owner targets rejected
  for (const specialId of ["u1", "bot-id", "owner-id"]) {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 10 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: {
          me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 20 } } },
          fetch: async () => ({ ...baseTarget, id: specialId }),
        },
      },
      options: { getUser: () => ({ id: specialId }), getInteger: () => 60, getString: () => "test" },
    });
    await timeoutCmd.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  // Non-owner equal role rejected
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 5 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: {
          me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 20 } } },
          fetch: async () => ({ ...baseTarget, calls: [] }),
        },
      },
      options: { getUser: () => ({ id: "target-id" }), getInteger: () => 60, getString: () => "test" },
    });
    await timeoutCmd.execute(interaction);
    assert.match(calls.replies[0].content, /同等以上/);
  }

  // Bot role lower rejected
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 10 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: {
          me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 5 } } },
          fetch: async () => ({ ...baseTarget, calls: [] }),
        },
      },
      options: { getUser: () => ({ id: "target-id" }), getInteger: () => 60, getString: () => "test" },
    });
    await timeoutCmd.execute(interaction);
    assert.match(calls.replies[0].content, /Botのロール/);
  }

  // Not moderatable rejected
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 10 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: {
          me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 20 } } },
          fetch: async () => ({ ...baseTarget, moderatable: false, calls: [] }),
        },
      },
      options: { getUser: () => ({ id: "target-id" }), getInteger: () => 60, getString: () => "test" },
    });
    await timeoutCmd.execute(interaction);
    assert.match(calls.replies[0].content, /権限制限/);
  }

  // Guild owner bypasses role check and long reason is truncated for Audit Log and Embed
  {
    const target = { ...baseTarget, calls: [] };
    const longReason = "R".repeat(2000);
    const { interaction, calls } = makeMockInteraction({
      user: { id: "owner-id", tag: "owner#0001" },
      member: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 1 } } },
      guild: {
        id: "g1",
        ownerId: "owner-id",
        members: {
          me: { permissions: makePerms([PermissionFlagsBits.ModerateMembers]), roles: { highest: { position: 20 } } },
          fetch: async () => target,
        },
      },
      options: { getUser: () => ({ id: "target-id" }), getInteger: () => 60, getString: () => longReason },
    });
    await timeoutCmd.execute(interaction);
    assert.equal(target.calls.length, 1);
    assert.equal(target.calls[0].ms, 60000);
    assert.ok(target.calls[0].reason.length <= 512);
    const embed = calls.replies[0].embeds[0].toJSON();
    assert.equal(embed.title, "メンバーをタイムアウトしました");
    assert.ok(embed.fields[3].value.length <= 1024);
    assert.ok(embed.fields[3].value.endsWith("..."));
  }
});

test("/ban-list checks guild/permission, handles empty, truncates >3800 chars, and handles errors", async () => {
  const origError = console.error;
  console.error = () => {};
  try {
    {
      const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
      await banList.execute(interaction);
      assert.equal(calls.replies[0].ephemeral, true);
    }
    {
      const { interaction, calls } = makeMockInteraction({
        member: { permissions: makePerms([]) },
      });
      await banList.execute(interaction);
      assert.equal(calls.replies[0].ephemeral, true);
      assert.match(calls.replies[0].content, /権限/);
    }
    {
      const { interaction, calls } = makeMockInteraction({
        member: { permissions: makePerms([PermissionFlagsBits.BanMembers]) },
        guild: { bans: { fetch: async () => new Map() } },
      });
      await banList.execute(interaction);
      assert.match(calls.edits[0].content, /いません/);
    }
    {
      const bans = new Map();
      for (let i = 0; i < 60; i++) {
        bans.set(String(i), { user: { id: `id-${i}`, tag: `user${i}#0` }, reason: "x".repeat(100) });
      }
      const { interaction, calls } = makeMockInteraction({
        member: { permissions: makePerms([PermissionFlagsBits.BanMembers]) },
        guild: { bans: { fetch: async () => bans } },
      });
      await banList.execute(interaction);
      const embed = calls.edits[0].embeds[0].toJSON();
      assert.match(embed.title, /60人/);
      assert.match(embed.description, /...他 \d+ 人のBANメンバーがいます。/);
      assert.ok(embed.description.length <= 4096);
    }
    {
      const { interaction, calls } = makeMockInteraction({
        member: { permissions: makePerms([PermissionFlagsBits.BanMembers]) },
        guild: {
          bans: {
            fetch: async () => {
              throw new Error("missing access");
            },
          },
        },
      });
      await banList.execute(interaction);
      assert.match(calls.edits[0].content, /取得できません/);
    }
  } finally {
    console.error = origError;
  }
});

test("/clear checks permissions, botMember, bounds, and filters bulkDelete by user", async () => {
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await clear.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([]) },
    });
    await clear.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ManageMessages]) },
      guild: { members: { me: null } },
    });
    await clear.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ManageMessages]) },
      guild: {
        members: {
          me: { permissionsIn: () => makePerms([PermissionFlagsBits.ManageMessages]) },
        },
      },
      options: { getInteger: () => 101, getUser: () => null },
    });
    await clear.execute(interaction);
    assert.match(calls.replies[0].content, /1〜100/);
  }
  {
    let bulkDeleted = null;
    const msgs = [
      { id: "1", author: { id: "target" } },
      { id: "2", author: { id: "other" } },
    ];
    msgs.filter = Array.prototype.filter.bind(msgs);
    const { interaction, calls } = makeMockInteraction({
      member: { permissions: makePerms([PermissionFlagsBits.ManageMessages]) },
      guild: {
        members: {
          me: { permissionsIn: () => makePerms([PermissionFlagsBits.ManageMessages]) },
        },
      },
      channel: {
        messages: { fetch: async () => msgs },
        async bulkDelete(target) {
          bulkDeleted = target;
          return { size: target.length };
        },
      },
      options: { getInteger: () => 2, getUser: () => ({ id: "target", toString: () => "<@target>" }) },
    });
    await clear.execute(interaction);
    assert.equal(bulkDeleted.length, 1);
    assert.equal(bulkDeleted[0].id, "1");
    assert.match(calls.edits[0].embeds[0].toJSON().description, /\*\*1\*\* 件/);
  }
});

test("/janken handles win, 10 consecutive ties, and timeout after ties", async () => {
  const origRandom = Math.random;
  try {
    // Win case: user=ぐー, bot=ちょき (index 1)
    Math.random = () => 0.4;
    {
      const collector = makeFakeCollector();
      const { interaction } = makeMockInteraction({
        async reply() {
          return { createMessageComponentCollector: () => collector, edit: async () => {} };
        },
      });
      await janken.execute(interaction);
      const updates = [];
      collector.emit("collect", {
        customId: "ぐー",
        async update(msg) {
          updates.push(msg);
        },
      });
      await new Promise((r) => setImmediate(r));
      assert.equal(updates.length, 1);
      assert.match(updates[0].embeds[0].toJSON().fields[2].value, /勝ち/);
      assert.deepEqual(collector.stoppedReasons, ["user"]);
    }

    // 10 consecutive ties: user=ぐー, bot=ぐー (index 0)
    Math.random = () => 0.0;
    {
      const collector = makeFakeCollector();
      const { interaction } = makeMockInteraction({
        async reply() {
          return { createMessageComponentCollector: () => collector, edit: async () => {} };
        },
      });
      await janken.execute(interaction);
      const updates = [];
      for (let i = 0; i < 10; i++) {
        collector.emit("collect", {
          customId: "ぐー",
          async update(msg) {
            updates.push(msg);
          },
        });
        await new Promise((r) => setImmediate(r));
      }
      assert.equal(updates.length, 10);
      assert.match(updates[9].embeds[0].toJSON().description, /10回連続あいこ/);
      assert.deepEqual(updates[9].components, []);
      assert.deepEqual(collector.stoppedReasons, ["user"]);
    }

    // Timeout AFTER a tie still clears buttons and shows timeout message
    {
      const collector = makeFakeCollector();
      const edited = [];
      const { interaction } = makeMockInteraction({
        async reply() {
          return {
            createMessageComponentCollector: () => collector,
            async edit(msg) {
              edited.push(msg);
            },
          };
        },
      });
      await janken.execute(interaction);
      const collected = new Map([["m1", { customId: "ぐー" }]]);
      collector.emit("end", collected, "time");
      await new Promise((r) => setImmediate(r));
      assert.equal(edited.length, 1);
      assert.match(edited[0].embeds[0].toJSON().description, /タイムアウト/);
      assert.deepEqual(edited[0].components, []);
    }
  } finally {
    Math.random = origRandom;
  }
});

test("/lottery enforces schema bounds, guards channel/time, truncates text, and disables mentions", async () => {
  assert.equal(lottery.data.options[2].min_value, 1);
  assert.equal(lottery.data.options[2].max_value, 1440);

  for (const badTime of [null, 0, 1441]) {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: () => "t",
        getInteger: () => badTime,
      },
    });
    await lottery.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  {
    const { interaction, calls } = makeMockInteraction({
      channel: null,
      options: {
        getString: () => "t",
        getInteger: () => 5,
      },
    });
    await lottery.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /開始できません/);
  }

  const origSetTimeout = global.setTimeout;
  const scheduled = [];
  global.setTimeout = (fn, ms) => {
    scheduled.push({ fn, ms });
    return 0;
  };
  try {
    const { interaction, calls } = makeMockInteraction({
      channel: {
        id: "c1",
        async send(payload) {
          calls.sent.push(payload);
          return { id: "poll-1", async react() {} };
        },
      },
      options: {
        getString: (name) => (name === "title" ? "T".repeat(300) : "E".repeat(4000)),
        getInteger: () => 10,
      },
    });
    await lottery.execute(interaction);
    assert.equal(calls.sent.length, 1);
    assert.deepEqual(calls.sent[0].allowedMentions, { parse: [] });
    const embed = calls.sent[0].embeds[0].toJSON();
    assert.ok(embed.title.length <= 256);
    assert.ok(embed.description.length <= 4096);
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].ms, 10 * 60 * 1000);
  } finally {
    global.setTimeout = origSetTimeout;
  }
});

test("/lottery timeout callback truncates >256-char result embed titles and resolves #FF0000 color", async () => {
  const origSetTimeout = global.setTimeout;
  const scheduled = [];
  global.setTimeout = (fn, ms) => {
    scheduled.push({ fn, ms });
    return 0;
  };
  try {
    const runWithParticipants = async (participants) => {
      scheduled.length = 0;
      const replies = [];
      const pollMsg = {
        id: "poll-long",
        async react() {},
        reactions: {
          cache: new Map([
            [
              "🎫",
              {
                users: {
                  fetch: async () => ({
                    filter: (pred) => {
                      const kept = participants.filter(pred);
                      return { size: kept.length, random: () => kept[0] };
                    },
                  }),
                },
              },
            ],
          ]),
        },
        async reply(payload) {
          replies.push(payload);
        },
      };
      const { interaction } = makeMockInteraction({
        channel: {
          id: "c1",
          async send() {
            return pollMsg;
          },
          messages: {
            fetch: async () => pollMsg,
          },
        },
        options: {
          getString: (name) => (name === "title" ? "L".repeat(300) : "desc"),
          getInteger: () => 5,
        },
      });
      await lottery.execute(interaction);
      assert.equal(scheduled.length, 1);
      await scheduled[0].fn();
      assert.equal(replies.length, 1);
      return replies[0].embeds[0].toJSON();
    };

    const noWinner = await runWithParticipants([{ id: "b1", bot: true }]);
    assert.ok(noWinner.title.length <= 256);
    assert.equal(noWinner.color, 0xff0000);

    const winner = await runWithParticipants([{ id: "u9", bot: false, toString: () => "<@u9>" }]);
    assert.ok(winner.title.length <= 256);
    assert.match(winner.description, /<@u9>/);
  } finally {
    global.setTimeout = origSetTimeout;
  }
});

test("/first-word guards guild, null/non-text channel, empty messages, and builds valid link", async () => {
  {
    const { interaction, calls } = makeMockInteraction({ guild: null });
    await firstWord.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({ channel: null });
    await firstWord.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({ channel: { isTextBased: () => false } });
    await firstWord.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      channel: {
        id: "c1",
        isTextBased: () => true,
        messages: { fetch: async () => ({ first: () => null }) },
      },
    });
    await firstWord.execute(interaction);
    assert.match(calls.replies[0].content, /まだ送信されていません/);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      channel: {
        id: "c1",
        isTextBased: () => true,
        messages: {
          fetch: async () => ({
            first: () => ({ id: "m1", author: { tag: "alice#0001" }, createdAt: new Date("2026-01-01T00:00:00Z") }),
          }),
        },
      },
    });
    await firstWord.execute(interaction);
    const embed = calls.replies[0].embeds[0].toJSON();
    assert.match(embed.description, /https:\/\/discord\.com\/channels\/g1\/c1\/m1/);
  }
});

test("/random truncates long titles and long single choices within Embed limits", async () => {
  const { interaction, calls } = makeMockInteraction({
    options: {
      getString: (name) => (name === "title" ? "Z".repeat(300) : `${"A".repeat(1200)} ${"B".repeat(1200)}`),
    },
  });
  await randomCmd.execute(interaction);
  const embed = calls.replies[0].embeds[0].toJSON();
  assert.ok(embed.title.length <= 256);
  assert.ok(embed.fields[0].value.length <= 1024);
  assert.ok(embed.fields[1].value.length <= 1024);
});

test("/count handles empty input, non-txt rejection, download failure, and counts text/file", async () => {
  {
    const { interaction, calls } = makeMockInteraction();
    await count.execute(interaction);
    assert.match(calls.edits[0], /テキストを入力/);
  }
  {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: () => null,
        getAttachment: () => ({ name: "notes.pdf", size: 10, url: "https://example.test/notes.pdf" }),
      },
    });
    await count.execute(interaction);
    assert.match(calls.edits[0], /\.txt/);
  }
  const origGet = axios.get;
  try {
    axios.get = async () => {
      throw new Error("network");
    };
    const fail = makeMockInteraction({
      options: {
        getString: () => null,
        getAttachment: () => ({ name: "notes.txt", size: 10, url: "https://example.test/notes.txt" }),
      },
    });
    await count.execute(fail.interaction);
    assert.match(fail.calls.edits[0], /読み込みに失敗/);

    axios.get = async () => ({ data: "ab c\ndef" });
    const okFile = makeMockInteraction({
      options: {
        getString: () => null,
        getAttachment: () => ({ name: "notes.txt", size: 8, url: "https://example.test/notes.txt" }),
      },
    });
    await count.execute(okFile.interaction);
    const fields = okFile.calls.edits[0].embeds[0].toJSON().fields;
    assert.equal(fields[0].value, "**8** 文字");
    assert.equal(fields[1].value, "**6** 文字");
    assert.equal(fields[2].value, "**2** 行");
  } finally {
    axios.get = origGet;
  }
});

test("/memo handles DM failure, collects messages until 'end', and truncates >4096 chars", async () => {
  // DM blocked
  {
    const { interaction, calls } = makeMockInteraction({
      user: {
        id: "u1",
        async send() {
          throw new Error("DM closed");
        },
      },
    });
    await memo.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /DMを送信できません/);
  }

  // Message collection + truncation
  const sent = [];
  const collector = makeFakeCollector();
  const { interaction } = makeMockInteraction({
    user: {
      id: "u1",
      async send(msg) {
        sent.push(msg);
        return { channel: { createMessageCollector: () => collector } };
      },
    },
  });
  await memo.execute(interaction);
  collector.emit("collect", { author: { id: "u1" }, content: "m".repeat(4200) });
  collector.emit("collect", { author: { id: "u1" }, content: "END" });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(collector.stoppedReasons, ["user_ended"]);
  assert.equal(sent.length, 2);
  const summaryEmbed = sent[1].embeds[0].toJSON();
  assert.ok(summaryEmbed.description.length <= 4096);
  assert.match(summaryEmbed.description, /長すぎるため省略/);
});

test("/help renders overview, blocks other users, switches categories, falls back, and clears components", async () => {
  const collector = makeFakeCollector();
  const { interaction, calls } = makeMockInteraction({
    async reply(msg) {
      calls.replies.push(msg);
      return { createMessageComponentCollector: () => collector };
    },
  });
  await help.execute(interaction);
  assert.equal(calls.replies[0].ephemeral, true);
  assert.equal(calls.replies[0].embeds[0].toJSON().title, "MBot コマンドヘルプ");

  const otherReplies = [];
  collector.emit("collect", {
    user: { id: "u2" },
    values: ["tools"],
    async reply(msg) {
      otherReplies.push(msg);
    },
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(otherReplies.length, 1);
  assert.equal(otherReplies[0].ephemeral, true);

  const updates = [];
  collector.emit("collect", {
    user: { id: "u1" },
    values: ["tools"],
    async update(msg) {
      updates.push(msg);
    },
  });
  collector.emit("collect", {
    user: { id: "u1" },
    values: ["unknown-category"],
    async update(msg) {
      updates.push(msg);
    },
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(updates[0].embeds[0].toJSON().title, "実用・便利ツール コマンド");
  assert.equal(updates[1].embeds[0].toJSON().title, "MBot コマンドヘルプ");

  collector.emit("end");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls.edits[0].components, []);
});

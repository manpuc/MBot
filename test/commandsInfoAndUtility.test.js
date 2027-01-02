const assert = require("node:assert/strict");
const { test } = require("node:test");
const { ChannelType, Collection, PermissionsBitField } = require("discord.js");

const avatar = require("../commands/avatar");
const myInfo = require("../commands/my-info");
const rolecount = require("../commands/rolecount");
const serverIcon = require("../commands/server-icon");
const serverInfo = require("../commands/server-info");
const timestamp = require("../commands/timestamp");
const userInfo = require("../commands/user-info");
const uuid = require("../commands/uuid");

function makeMockInteraction(overrides = {}) {
  const calls = { replies: [], edits: [] };
  const interaction = {
    deferred: false,
    replied: false,
    inGuild: () => true,
    user: {
      id: "u1",
      username: "tester",
      tag: "tester#0",
      bot: false,
      createdTimestamp: Date.UTC(2023, 0, 1),
      displayAvatarURL: () => "https://cdn.example.com/global.png",
    },
    guild: { id: "g1", name: "Test Guild", ownerId: "owner-1" },
    options: {
      getUser: () => null,
      getBoolean: () => null,
      getString: () => null,
      getInteger: () => null,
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

test("/avatar handles default user, target user, server avatar preference, DM, fetch failure, and omits deprecated dynamic option", async () => {
  const seenOptions = [];
  const targetUser = {
    id: "u2",
    username: "alice",
    displayAvatarURL(opts) {
      seenOptions.push({ fn: "displayAvatarURL", opts });
      return "https://cdn.example.com/alice-global.png";
    },
  };
  const memberWithServerAvatar = {
    avatarURL(opts) {
      seenOptions.push({ fn: "avatarURL", opts });
      return "https://cdn.example.com/alice-server.png";
    },
  };

  // Default: prefer server avatar (true)
  {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getUser: () => targetUser,
        getBoolean: () => null,
      },
      guild: {
        members: { fetch: async () => memberWithServerAvatar },
      },
    });
    await avatar.execute(interaction);
    const reply = calls.replies[0];
    const embed = reply.embeds[0].toJSON();
    assert.equal(embed.title, "alice のアバター");
    assert.equal(embed.description, "サーバー限定アバターを表示中");
    assert.equal(embed.image.url, "https://cdn.example.com/alice-server.png");
    assert.equal(reply.components[0].toJSON().components.length, 2);
  }

  // server_avatar: false prefers global avatar and still links server avatar
  {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getUser: () => targetUser,
        getBoolean: () => false,
      },
      guild: {
        members: { fetch: async () => memberWithServerAvatar },
      },
    });
    await avatar.execute(interaction);
    const reply = calls.replies[0];
    const embed = reply.embeds[0].toJSON();
    assert.equal(embed.description, "グローバルアバターを表示中");
    assert.equal(embed.image.url, "https://cdn.example.com/alice-global.png");
    assert.equal(reply.components[0].toJSON().components.length, 2);
  }

  // members.fetch failure falls back to global avatar
  {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getUser: () => targetUser,
        getBoolean: () => true,
      },
      guild: {
        members: { fetch: async () => { throw new Error("not found"); } },
      },
    });
    await avatar.execute(interaction);
    const reply = calls.replies[0];
    const embed = reply.embeds[0].toJSON();
    assert.equal(embed.description, "グローバルアバターを表示中");
    assert.equal(reply.components[0].toJSON().components.length, 1);
  }

  // DM uses interaction.user
  {
    const { interaction, calls } = makeMockInteraction({
      inGuild: () => false,
      user: {
        id: "self",
        username: "selfuser",
        displayAvatarURL(opts) {
          seenOptions.push({ fn: "dmDisplayAvatarURL", opts });
          return "https://cdn.example.com/self.png";
        },
      },
    });
    await avatar.execute(interaction);
    assert.equal(calls.replies[0].embeds[0].toJSON().title, "selfuser のアバター");
  }

  assert.ok(seenOptions.length >= 4);
  for (const call of seenOptions) {
    assert.equal(Object.hasOwn(call.opts, "dynamic"), false, `${call.fn} must not pass deprecated dynamic option`);
  }
});

test("/my-info enforces guild-only, sorts roles, truncates long fields, handles null joinedAt, strips #0, and catches errors", async () => {
  // DM rejected
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await myInfo.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /サーバー内/);
  }

  // Normal + sorting + truncation + joinedAt null + #0 stripped
  {
    const roles = new Collection([
      ["0", { name: "@everyone", position: 0 }],
      ["1", { name: "B".repeat(600), position: 1 }],
      ["2", { name: "A".repeat(600), position: 5 }],
    ]);
    const allPerms = new PermissionsBitField(
      Object.values(PermissionsBitField.Flags)
    );
    const { interaction, calls } = makeMockInteraction({
      guild: {
        name: "G".repeat(1200),
        members: {
          fetch: async () => ({
            roles: { cache: roles },
            permissions: allPerms,
            joinedAt: null,
            nickname: null,
          }),
        },
      },
      options: {
        getBoolean: () => false,
      },
    });
    await myInfo.execute(interaction);
    const reply = calls.replies[0];
    assert.equal(reply.ephemeral, false);
    const embed = reply.embeds[0].toJSON();
    const fieldMap = new Map(embed.fields.map((f) => [f.name, f.value]));
    assert.ok(fieldMap.get("サーバー名").length <= 1000);
    assert.equal(fieldMap.get("ユーザータグ"), "tester");
    assert.equal(fieldMap.get("サーバー参加日時"), "取得不可");
    assert.equal(fieldMap.get("ニックネーム"), "なし");
    assert.ok(fieldMap.get("所持ロール").startsWith("AAA"));
    assert.ok(fieldMap.get("所持ロール").length <= 1000);
    assert.ok(fieldMap.get("付与権限").length <= 1000);
  }

  // Error handling
  {
    const origErr = console.error;
    console.error = () => {};
    try {
      const { interaction, calls } = makeMockInteraction({
        guild: {
          name: "Test Guild",
          members: { fetch: async () => { throw new Error("boom"); } },
        },
      });
      await myInfo.execute(interaction);
      assert.equal(calls.replies[0].ephemeral, true);
      assert.equal(calls.replies[0].embeds[0].toJSON().title, "エラー");
    } finally {
      console.error = origErr;
    }
  }
});

test("/rolecount enforces guild-only, handles empty custom roles, sorts descending, and truncates >3800 chars", async () => {
  // DM rejected
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await rolecount.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  // Only @everyone
  {
    const { interaction, calls } = makeMockInteraction({
      guild: {
        roles: { cache: new Collection([["0", { name: "@everyone", members: { size: 10 } }]]) },
      },
    });
    await rolecount.execute(interaction);
    assert.match(calls.replies[0].content, /カスタムロールが存在しません/);
  }

  // Sorting & truncation
  {
    const entries = [["0", { name: "@everyone", members: { size: 1000 } }]];
    for (let i = 1; i <= 150; i++) {
      entries.push([String(i), { name: `Role-${i}-${"x".repeat(25)}`, members: { size: i } }]);
    }
    const { interaction, calls } = makeMockInteraction({
      guild: { roles: { cache: new Collection(entries) } },
    });
    await rolecount.execute(interaction);
    const embed = calls.replies[0].embeds[0].toJSON();
    assert.equal(embed.title, "ロール別人数集計");
    assert.ok(embed.description.startsWith("**Role-150-"));
    assert.match(embed.description, /\.\.\.他 \d+ 個のロールがあります。/);
    assert.ok(embed.description.length <= 4096);
    assert.equal(embed.footer.text, "総ロール数: 150");
  }
});

test("/server-icon enforces guild-only, handles missing icon, and returns 1024px link button", async () => {
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await serverIcon.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  {
    const { interaction, calls } = makeMockInteraction({
      guild: { name: "No Icon", iconURL: () => null },
    });
    await serverIcon.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /アイコンが設定されていません/);
  }

  {
    const { interaction, calls } = makeMockInteraction({
      guild: { name: "With Icon", iconURL: () => "https://cdn.example.com/icon.png?size=1024" },
    });
    await serverIcon.execute(interaction);
    const reply = calls.replies[0];
    assert.equal(reply.embeds[0].toJSON().title, "With Icon のサーバーアイコン");
    assert.equal(reply.components[0].toJSON().components[0].url, "https://cdn.example.com/icon.png?size=1024");
  }
});

test("/server-info enforces guild-only, counts channel types, handles null icon, and omits deprecated dynamic option", async () => {
  {
    const { interaction, calls } = makeMockInteraction({ inGuild: () => false });
    await serverInfo.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  let seenOpts = null;
  const channels = new Collection([
    ["c1", { type: ChannelType.GuildText }],
    ["c2", { type: ChannelType.GuildText }],
    ["c3", { type: ChannelType.GuildVoice }],
    ["c4", { type: ChannelType.GuildCategory }],
  ]);
  const { interaction, calls } = makeMockInteraction({
    guild: {
      id: "g42",
      name: "Info Guild",
      ownerId: "owner-42",
      createdTimestamp: Date.UTC(2022, 5, 1),
      memberCount: 1234,
      channels: { cache: channels },
      roles: { cache: new Collection([["r1", {}], ["r2", {}]]) },
      emojis: { cache: new Collection([["e1", {}]]) },
      iconURL(opts) {
        seenOpts = opts;
        return null;
      },
    },
  });
  await serverInfo.execute(interaction);
  const embed = calls.replies[0].embeds[0].toJSON();
  const fieldMap = new Map(embed.fields.map((f) => [f.name, f.value]));
  assert.equal(embed.title, "Info Guild のサーバー情報");
  assert.equal(embed.thumbnail, undefined);
  assert.equal(fieldMap.get("チャンネル構成"), "テキスト: 2 / ボイス: 1 / カテゴリ: 1");
  assert.equal(Object.hasOwn(seenOpts, "dynamic"), false);
});

test("/timestamp returns ephemeral embed with UNIX sec, ms, and Discord timestamp tags", async () => {
  const { interaction, calls } = makeMockInteraction();
  await timestamp.execute(interaction);
  const reply = calls.replies[0];
  assert.equal(reply.ephemeral, true);
  const embed = reply.embeds[0].toJSON();
  const fieldMap = new Map(embed.fields.map((f) => [f.name, f.value]));
  assert.match(fieldMap.get("UNIX秒"), /^`\d+`$/);
  assert.match(fieldMap.get("UNIXミリ秒"), /^`\d+`$/);
  assert.match(fieldMap.get("Discord表記タグ"), /<t:\d+:F>/);
  assert.match(fieldMap.get("Discord表記タグ"), /<t:\d+:R>/);
});

test("/user-info handles DM, null joinedTimestamp, missing member, item-boundary role truncation, and omits dynamic option", async () => {
  const seenOptions = [];
  const targetUser = {
    id: "u9",
    username: "bob",
    tag: "bob#0",
    bot: false,
    createdTimestamp: Date.UTC(2021, 0, 1),
    displayAvatarURL(opts) {
      seenOptions.push(opts);
      return "https://cdn.example.com/bob.png";
    },
  };

  // DM usage
  {
    const { interaction, calls } = makeMockInteraction({
      inGuild: () => false,
      options: { getUser: () => targetUser },
    });
    await userInfo.execute(interaction);
    const embed = calls.replies[0].embeds[0].toJSON();
    assert.equal(embed.title, "bob のユーザー情報");
    assert.equal(embed.fields.length, 4);
    assert.equal(embed.fields[0].value, "bob");
  }

  // Guild member with null joinedTimestamp and many roles (mention truncation must not split <@&...>)
  {
    const roleEntries = [["0", { name: "@everyone", position: 0, toString: () => "@everyone" }]];
    for (let i = 1; i <= 60; i++) {
      const id = (100000000000000000n + BigInt(i)).toString();
      roleEntries.push([id, { name: `r${i}`, position: i, toString: () => `<@&${id}>` }]);
    }
    const { interaction, calls } = makeMockInteraction({
      options: { getUser: () => targetUser },
      guild: {
        members: {
          fetch: async () => ({
            joinedTimestamp: null,
            nickname: null,
            roles: {
              highest: { toString: () => "<@&100000000000000060>" },
              cache: new Collection(roleEntries),
            },
          }),
        },
      },
    });
    await userInfo.execute(interaction);
    const embed = calls.replies[0].embeds[0].toJSON();
    const fieldMap = new Map(embed.fields.map((f) => [f.name, f.value]));
    assert.equal(fieldMap.get("サーバー参加日"), "取得不可");
    assert.doesNotMatch(fieldMap.get("サーバー参加日"), /<t:0:/);
    const roleList = fieldMap.get("ロール一覧 (60)");
    assert.ok(roleList.length <= 1024);
    assert.match(roleList, /\.\.\.他 \d+件$/);
    const mentionsOnly = roleList.replace(/\.\.\.他 \d+件$/, "");
    for (const part of mentionsOnly.split(", ")) {
      assert.match(part, /^<@&\d+>$/, `Role mention was truncated mid-tag: ${part}`);
    }
  }

  // Member not in guild
  {
    const { interaction, calls } = makeMockInteraction({
      options: { getUser: () => targetUser },
      guild: {
        members: { fetch: async () => { throw new Error("unknown member"); } },
      },
    });
    await userInfo.execute(interaction);
    const embed = calls.replies[0].embeds[0].toJSON();
    assert.match(embed.footer.text, /現在サーバーに参加していません/);
  }

  assert.equal(seenOptions.length, 3);
  for (const opts of seenOptions) {
    assert.equal(Object.hasOwn(opts, "dynamic"), false);
  }
});

test("/uuid returns ephemeral embed with valid UUID v4", async () => {
  const { interaction, calls } = makeMockInteraction();
  await uuid.execute(interaction);
  const reply = calls.replies[0];
  assert.equal(reply.ephemeral, true);
  const desc = reply.embeds[0].toJSON().description;
  const rawId = desc.slice(1, -1);
  assert.match(rawId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

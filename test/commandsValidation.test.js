const assert = require("node:assert/strict");
const { test } = require("node:test");
const axios = require("axios");
const timer = require("../commands/timer");
const remind = require("../commands/remind");
const pagespeed = require("../commands/pagespeed");
const bmi = require("../commands/bmi");
const clear = require("../commands/clear");
const dice = require("../commands/dice");
const slowmode = require("../commands/slowmode");
const count = require("../commands/count");
const outageCheck = require("../commands/outage-check");
const iss = require("../commands/iss");

function makeMockInteraction(overrides = {}) {
  const calls = { replies: [], edits: [], deferred: false };
  const interaction = {
    deferred: false,
    replied: false,
    user: { id: "u1", tag: "tester#0001" },
    options: {
      getInteger: () => null,
      getNumber: () => null,
      getString: () => null,
      getAttachment: () => null,
      getChannel: () => null,
      getUser: () => null,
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

test("/timer rejects negative, zero, and >15m durations", async () => {
  for (const [m, s] of [
    [-1, 30],
    [0, 0],
    [15, 1],
    [0, 60],
  ]) {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getInteger: (name) => (name === "minutes" ? m : s),
      },
    });
    await timer.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
  }
});

test("/remind parseDuration anchors full string and rejects >1000 char messages", async () => {
  assert.equal(remind.parseDuration("10m"), 600);
  assert.equal(remind.parseDuration("1h30m"), 5400);
  assert.equal(remind.parseDuration("15"), 900);
  assert.equal(remind.parseDuration("10minutes"), null);
  assert.equal(remind.parseDuration("abc 5s"), null);

  const { interaction, calls } = makeMockInteraction({
    options: {
      getString: (name) => (name === "time" ? "1m" : "a".repeat(1001)),
    },
  });
  await remind.execute(interaction);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].ephemeral, true);
});

test("/pagespeed rejects malformed http-prefixed URL before calling API", async () => {
  const prevKey = process.env.PAGESPEED_API_KEY;
  process.env.PAGESPEED_API_KEY = "dummy-key";
  try {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: () => "httpinvalid",
      },
    });
    await pagespeed.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.equal(calls.deferred, false);
  } finally {
    if (prevKey === undefined) delete process.env.PAGESPEED_API_KEY;
    else process.env.PAGESPEED_API_KEY = prevKey;
  }
});

test("raw command schemas use snake_case bounds and /bmi rejects out-of-range values", async () => {
  for (const mod of [bmi, clear, dice, slowmode]) {
    for (const opt of mod.data.options) {
      assert.equal("minValue" in opt, false, `${mod.data.name}.${opt.name} should not use minValue`);
      assert.equal("maxValue" in opt, false, `${mod.data.name}.${opt.name} should not use maxValue`);
      assert.equal("channelTypes" in opt, false, `${mod.data.name}.${opt.name} should not use channelTypes`);
    }
  }
  assert.equal(bmi.data.options[0].min_value, 10);
  assert.equal(bmi.data.options[0].max_value, 500);
  assert.equal(clear.data.options[0].min_value, 1);
  assert.equal(clear.data.options[0].max_value, 100);
  assert.equal(dice.data.options[0].min_value, 2);
  assert.equal(slowmode.data.options[1].channel_types.length, 3);

  const { interaction, calls } = makeMockInteraction({
    options: {
      getNumber: (name) => (name === "weight" ? 60 : 0),
    },
  });
  await bmi.execute(interaction);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].ephemeral, true);
});

test("/count rejects oversized .TXT attachments", async () => {
  const { interaction, calls } = makeMockInteraction({
    options: {
      getString: () => null,
      getAttachment: () => ({
        name: "large.TXT",
        size: 1024 * 1024 + 1,
        url: "https://example.com/large.TXT",
      }),
    },
  });
  await count.execute(interaction);
  assert.equal(calls.edits.length, 1);
  assert.match(calls.edits[0], /1MB/);
});

test("/outage-check blocks redirect to cloud metadata IP", async () => {
  const originalGet = axios.get;
  let destroyed = false;
  let requestCount = 0;
  axios.get = async (url, config) => {
    requestCount++;
    assert.equal(config.maxRedirects, 0);
    return {
      status: 302,
      statusText: "Found",
      headers: { location: "http://169.254.169.254/latest/meta-data/" },
      data: { destroy() { destroyed = true; } },
    };
  };
  try {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: () => "http://8.8.8.8/",
      },
    });
    await outageCheck.execute(interaction);
    assert.equal(requestCount, 1);
    assert.equal(destroyed, true);
    const embed = calls.edits[0].embeds[0].toJSON();
    assert.equal(embed.color, 0xff0000);
    assert.match(embed.fields[2].value, /プライベートIP/);
  } finally {
    axios.get = originalGet;
  }
});

test("/iss attaches Geoapify static map without leaking API key in Embed JSON", async () => {
  const originalGet = axios.get;
  const prevKey = process.env.GEOAPIFY_API_KEY;
  const fakeSecret = "GEOAPIFY_TEST_SECRET_KEY";
  process.env.GEOAPIFY_API_KEY = fakeSecret;

  axios.get = async (url) => {
    if (url.includes("wheretheiss.at")) {
      return { data: { latitude: 35.68, longitude: 139.76, altitude: 410, velocity: 27600 } };
    }
    if (url.includes("geoapify.com")) {
      return { data: Buffer.from("fake-png-bytes") };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const { interaction, calls } = makeMockInteraction();
    await iss.execute(interaction);
    assert.equal(calls.edits.length, 1);
    const payload = calls.edits[0];
    const embedJson = JSON.stringify(payload.embeds[0].toJSON());
    assert.equal(payload.embeds[0].toJSON().image.url, "attachment://iss-map.png");
    assert.equal(payload.files.length, 1);
    assert.equal(payload.files[0].name, "iss-map.png");
    assert.ok(!embedJson.includes(fakeSecret));
  } finally {
    axios.get = originalGet;
    if (prevKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = prevKey;
  }
});

test("/remind parseDuration handles zero/null/max boundaries and execute rejects >7d and invalid formats", async () => {
  assert.equal(remind.parseDuration("0"), null);
  assert.equal(remind.parseDuration("0s"), null);
  assert.equal(remind.parseDuration(null), null);
  assert.equal(remind.parseDuration(123), null);
  assert.equal(remind.parseDuration("1d2h3m4s"), 93784);
  assert.equal(remind.parseDuration("7d"), 604800);

  for (const rawTime of ["7d1s", "invalid", "0"]) {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: (name) => (name === "time" ? rawTime : "test reminder"),
      },
    });
    await remind.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
  }
});

test("/outage-check trims input, rejects unsupported schemes, and stops after MAX_REDIRECTS", async () => {
  const originalGet = axios.get;
  let requestCount = 0;
  axios.get = async () => {
    requestCount++;
    return {
      status: 302,
      statusText: "Found",
      headers: { location: "http://8.8.8.8/next" },
      data: { destroy() {} },
    };
  };
  try {
    for (const badUrl of ["ftp://example.com", "file:///etc/passwd"]) {
      const { interaction, calls } = makeMockInteraction({
        options: { getString: () => badUrl },
      });
      await outageCheck.execute(interaction);
      assert.equal(calls.edits.length, 1);
      assert.equal(calls.edits[0].embeds[0].toJSON().title, "入力エラー");
      assert.equal(requestCount, 0);
    }

    const { interaction, calls } = makeMockInteraction({
      options: { getString: () => "  http://8.8.8.8/start  " },
    });
    await outageCheck.execute(interaction);
    assert.equal(requestCount, 4); // initial + 3 redirects max
    const embed = calls.edits[0].embeds[0].toJSON();
    assert.equal(embed.color, 0xff0000);
    assert.match(embed.fields[2].value, /リダイレクト回数/);
  } finally {
    axios.get = originalGet;
  }
});

test("/shorten validates URL before API call and handles success and missing result_url", async () => {
  const shorten = require("../commands/shorten");
  const originalPost = axios.post;
  let postCount = 0;
  axios.post = async (url, body) => {
    postCount++;
    assert.equal(url, "https://cleanuri.com/api/v1/shorten");
    if (body.url.includes("empty")) return { data: {} };
    return { data: { result_url: "https://cleanuri.com/abc123" } };
  };
  const origErr = console.error;
  console.error = () => {};
  try {
    for (const badUrl of ["ftp://example.com", "http://", "http://bad url"]) {
      const { interaction, calls } = makeMockInteraction({
        options: { getString: () => badUrl },
      });
      await shorten.execute(interaction);
      assert.equal(calls.replies.length, 1);
      assert.equal(calls.replies[0].ephemeral, true);
      assert.equal(postCount, 0);
    }

    const ok = makeMockInteraction({
      options: { getString: () => "  https://example.com/long/path  " },
    });
    await shorten.execute(ok.interaction);
    assert.equal(postCount, 1);
    assert.match(ok.calls.edits[0].embeds[0].toJSON().fields[1].value, /cleanuri\.com\/abc123/);

    const empty = makeMockInteraction({
      options: { getString: () => "https://example.com/empty" },
    });
    await shorten.execute(empty.interaction);
    assert.equal(empty.calls.edits[0].embeds[0].toJSON().title, "エラー");
  } finally {
    axios.post = originalPost;
    console.error = origErr;
  }
});

test("/youtube-info helpers and execute handle edge cases and missing thumbnails", async () => {
  const youtubeInfo = require("../commands/youtube-info");
  assert.equal(youtubeInfo.getVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeInfo.getVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeInfo.getVideoId("https://example.com/video"), null);

  assert.equal(youtubeInfo.parseDuration("PT1H2M3S"), "1時間2分3秒");
  assert.equal(youtubeInfo.parseDuration("PT5M"), "5分0秒");
  assert.equal(youtubeInfo.parseDuration("PT0S"), "0分0秒");
  assert.equal(youtubeInfo.parseDuration("P0D"), "不明");
  assert.equal(youtubeInfo.parseDuration(null), "不明");

  const prevKey = process.env.YOUTUBE_API_KEY;
  const originalGet = axios.get;
  try {
    delete process.env.YOUTUBE_API_KEY;
    const bad = makeMockInteraction({
      options: { getString: () => "https://example.com/not-yt" },
    });
    await youtubeInfo.execute(bad.interaction);
    assert.equal(bad.calls.replies[0].ephemeral, true);

    const noKey = makeMockInteraction({
      options: { getString: () => "https://youtu.be/dQw4w9WgXcQ" },
    });
    await youtubeInfo.execute(noKey.interaction);
    assert.match(noKey.calls.replies[0].content, /YOUTUBE_API_KEY/);

    process.env.YOUTUBE_API_KEY = "dummy-yt-key";
    axios.get = async () => ({
      data: {
        items: [
          {
            snippet: {
              title: "Test Video",
              channelTitle: "Test Channel",
              publishedAt: "2026-01-01T00:00:00Z",
              description: "desc",
            },
            contentDetails: { duration: "P0D" },
          },
        ],
      },
    });
    const ok = makeMockInteraction({
      options: { getString: () => "https://youtu.be/dQw4w9WgXcQ" },
    });
    await youtubeInfo.execute(ok.interaction);
    const embed = ok.calls.edits[0].embeds[0].toJSON();
    assert.equal(embed.title, "Test Video");
    assert.equal(embed.thumbnail, undefined);
    assert.equal(embed.fields[2].value, "不明");
  } finally {
    axios.get = originalGet;
    if (prevKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = prevKey;
  }
});

test("/whois rejects internal/private targets and handles success===false without message", async () => {
  const whois = require("../commands/whois");
  const originalGet = axios.get;
  const origErr = console.error;
  console.error = () => {};
  try {
    for (const target of ["localhost", "sub.localhost", "127.0.0.1", "[::1]"]) {
      const { interaction, calls } = makeMockInteraction({
        options: { getString: () => target },
      });
      await whois.execute(interaction);
      assert.equal(calls.edits.length, 1);
      assert.equal(typeof calls.edits[0], "string");
    }

    axios.get = async () => ({ data: { success: false } });
    const fail = makeMockInteraction({
      options: { getString: () => "8.8.8.8" },
    });
    await whois.execute(fail.interaction);
    const embed = fail.calls.edits[0].embeds[0].toJSON();
    assert.equal(embed.title, "エラー");
    assert.match(embed.description, /Whois情報を取得できませんでした/);
  } finally {
    axios.get = originalGet;
    console.error = origErr;
  }
});

test("/outage-check truncates >1024-char URLs, /shorten rejects non-http result_url, and /whois truncates >256-char titles", async () => {
  const shorten = require("../commands/shorten");
  const whois = require("../commands/whois");
  const origGet = axios.get;
  const origPost = axios.post;
  const origErr = console.error;
  console.error = () => {};
  try {
    // /outage-check URL field <= 1024
    const longUrl = `http://8.8.8.8/${"a".repeat(1200)}`;
    axios.get = async (url) => {
      if (url.startsWith("https://ipwhois.app/")) {
        return { data: { success: true, ip: "8.8.8.8", country: "US", country_code: "US" } };
      }
      return { status: 200, statusText: "OK", headers: {}, data: { destroy() {} } };
    };
    {
      const { interaction, calls } = makeMockInteraction({ options: { getString: () => longUrl } });
      await outageCheck.execute(interaction);
      const urlField = calls.edits[0].embeds[0].toJSON().fields[0].value;
      assert.ok(urlField.length <= 1024);
      assert.ok(urlField.endsWith("..."));
    }

    // /shorten rejects javascript: result_url
    axios.post = async () => ({ data: { result_url: "javascript:alert(1)" } });
    {
      const { interaction, calls } = makeMockInteraction({
        options: { getString: () => "https://example.com/long" },
      });
      await shorten.execute(interaction);
      assert.equal(calls.edits[0].embeds[0].toJSON().title, "エラー");
    }

    // /whois truncates title > 256
    {
      const longHost = `${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(30)}.example.com`;
      const { interaction, calls } = makeMockInteraction({ options: { getString: () => longHost } });
      await whois.execute(interaction);
      const embed = calls.edits[0].embeds[0].toJSON();
      assert.ok(embed.title.length <= 256);
      assert.ok(embed.title.endsWith("..."));
    }
  } finally {
    axios.get = origGet;
    axios.post = origPost;
    console.error = origErr;
  }
});

test("/say validates content bounds and disables mentions", async () => {
  const say = require("../commands/say");
  for (const bad of ["   ", "x".repeat(2001)]) {
    const { interaction, calls } = makeMockInteraction({
      options: { getString: () => bad },
    });
    await say.execute(interaction);
    assert.equal(calls.replies[0].ephemeral, true);
  }

  let sent = null;
  const { interaction, calls } = makeMockInteraction({
    options: { getString: () => "@everyone hello" },
    channel: {
      async send(payload) {
        sent = payload;
      },
    },
  });
  await say.execute(interaction);
  assert.deepEqual(sent, { content: "@everyone hello", allowedMentions: { parse: [] } });
  assert.equal(calls.replies[0].ephemeral, true);
});

test("/random, /dice, /slowmode, /clear, and /lottery reject invalid inputs", async () => {
  const randomCmd = require("../commands/random");
  const r = makeMockInteraction({ options: { getString: () => "onlyone" } });
  await randomCmd.execute(r.interaction);
  assert.equal(r.calls.replies[0].ephemeral, true);

  for (const [sides, countVal] of [
    [1, 1],
    [1001, 1],
    [6, 0],
    [6, 21],
  ]) {
    const d = makeMockInteraction({
      options: { getInteger: (name) => (name === "sides" ? sides : countVal) },
    });
    await dice.execute(d.interaction);
    assert.equal(d.calls.replies[0].ephemeral, true);
  }

  const smNoGuild = makeMockInteraction({ inGuild: () => false });
  await slowmode.execute(smNoGuild.interaction);
  assert.equal(smNoGuild.calls.replies[0].ephemeral, true);

  for (const sec of [-1, 21601]) {
    const smBad = makeMockInteraction({
      inGuild: () => true,
      options: { getChannel: () => ({}), getInteger: () => sec },
    });
    await slowmode.execute(smBad.interaction);
    assert.equal(smBad.calls.replies[0].ephemeral, true);
  }

  const smNoFn = makeMockInteraction({
    inGuild: () => true,
    channel: {},
    options: { getChannel: () => null, getInteger: () => 5 },
  });
  await slowmode.execute(smNoFn.interaction);
  assert.equal(smNoFn.calls.replies[0].ephemeral, true);

  const clrNoGuild = makeMockInteraction({ inGuild: () => false });
  await clear.execute(clrNoGuild.interaction);
  assert.equal(clrNoGuild.calls.replies[0].ephemeral, true);

  const clrNoUserPerm = makeMockInteraction({
    inGuild: () => true,
    member: { permissions: { has: () => false } },
  });
  await clear.execute(clrNoUserPerm.interaction);
  assert.equal(clrNoUserPerm.calls.replies[0].ephemeral, true);

  const clrNoBotPerm = makeMockInteraction({
    inGuild: () => true,
    member: { permissions: { has: () => true } },
    guild: { members: { me: { permissionsIn: () => ({ has: () => false }) } } },
  });
  await clear.execute(clrNoBotPerm.interaction);
  assert.equal(clrNoBotPerm.calls.replies[0].ephemeral, true);

  for (const amount of [0, 101]) {
    const clrBad = makeMockInteraction({
      inGuild: () => true,
      member: { permissions: { has: () => true } },
      guild: { members: { me: { permissionsIn: () => ({ has: () => true }) } } },
      options: { getInteger: () => amount, getUser: () => null },
    });
    await clear.execute(clrBad.interaction);
    assert.equal(clrBad.calls.replies[0].ephemeral, true);
  }

  const lottery = require("../commands/lottery");
  for (const time of [0, -5, 1441]) {
    const lot = makeMockInteraction({
      options: {
        getString: (name) => (name === "title" ? "Prize" : "Desc"),
        getInteger: () => time,
      },
    });
    await lottery.execute(lot.interaction);
    assert.equal(lot.calls.replies[0].ephemeral, true);
  }
});

test("/lucky computes Round 32 clear probability as 1 / 2^32", async () => {
  const { EventEmitter } = require("node:events");
  const lucky = require("../commands/lucky");
  const originalRandom = Math.random;
  Math.random = () => 0.1; // always "0"

  const collector = new EventEmitter();
  collector.stop = () => collector.emit("end");

  try {
    const { interaction } = makeMockInteraction({
      async editReply() {
        return {
          createMessageComponentCollector() {
            return collector;
          },
        };
      },
    });

    await lucky.execute(interaction);

    let lastEmbed = null;
    for (let r = 1; r <= 32; r++) {
      const btn = {
        user: { id: "u1" },
        customId: "0",
        async update(payload) {
          lastEmbed = payload.embeds[0].toJSON();
        },
        async reply() {},
      };
      for (const listener of collector.listeners("collect")) {
        await listener(btn);
      }
    }

    assert.ok(lastEmbed);
    assert.match(lastEmbed.title, /完全制覇/);
    assert.match(lastEmbed.description, /2\.33 × 10\^-8 %/);
  } finally {
    collector.stop();
    Math.random = originalRandom;
  }
});

test("/coinflip and /ping use interaction.t when provided and fall back to Japanese", async () => {
  const coinflip = require("../commands/coinflip");
  const ping = require("../commands/ping");
  const { t } = require("../utils/i18n");

  const cfEn = makeMockInteraction({ t: (key, params) => t("en-US", key, params) });
  await coinflip.execute(cfEn.interaction);
  const cfEnEmbed = cfEn.calls.replies[0].embeds[0].toJSON();
  assert.equal(cfEnEmbed.title, "Flip a coin (Heads or Tails)");
  assert.match(cfEnEmbed.description, /^Result: \*\*(Heads|Tails)\*\*$/);

  const cfJa = makeMockInteraction();
  await coinflip.execute(cfJa.interaction);
  const cfJaEmbed = cfJa.calls.replies[0].embeds[0].toJSON();
  assert.equal(cfJaEmbed.title, "コイントス");
  assert.match(cfJaEmbed.description, /^結果: \*\*(表 \(Heads\)|裏 \(Tails\))\*\*$/);

  const pingEn = makeMockInteraction({
    createdTimestamp: 1000,
    client: { ws: { ping: 42 } },
    t: (key, params) => t("en-US", key, params),
    async reply(msg) {
      pingEn.calls.replies.push(msg);
      return { createdTimestamp: 1050 };
    },
  });
  await ping.execute(pingEn.interaction);
  assert.equal(pingEn.calls.replies[0].content, "Measuring...");
  assert.deepEqual(pingEn.calls.edits[0].embeds[0].toJSON().fields, [
    { name: "Roundtrip Latency", value: "`50 ms`", inline: true },
    { name: "WebSocket Ping", value: "`42 ms`", inline: true },
  ]);

  const pingJa = makeMockInteraction({
    createdTimestamp: 1000,
    client: { ws: { ping: 42 } },
    async reply(msg) {
      pingJa.calls.replies.push(msg);
      return { createdTimestamp: 1050 };
    },
  });
  await ping.execute(pingJa.interaction);
  assert.equal(pingJa.calls.replies[0].content, "測定中...");
  assert.equal(pingJa.calls.edits[0].embeds[0].toJSON().fields[0].name, "往復レイテンシ");
});

test("/pagespeed escalates consecutive failures and resets count on success", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const errorCountsPath = path.join(__dirname, "../data/error_counts.json");
  const repoLogsDir = path.join(__dirname, "../logs");
  const originalCounts = fs.readFileSync(errorCountsPath, "utf8");
  const logsExisted = fs.existsSync(repoLogsDir);
  const originalGet = axios.get;
  const origErr = console.error;
  const prevKey = process.env.PAGESPEED_API_KEY;
  process.env.PAGESPEED_API_KEY = "dummy-ps-key";
  console.error = () => {};

  const { resetErrorCount } = require("../middleware/errorHandler");

  try {
    resetErrorCount("pagespeed");
    axios.get = async () => {
      throw new Error("simulated network failure");
    };

    const titles = [];
    for (let i = 0; i < 3; i++) {
      const { interaction, calls } = makeMockInteraction({
        options: { getString: () => "https://example.com" },
      });
      await pagespeed.execute(interaction);
      titles.push(calls.edits[0].embeds[0].toJSON().title);
    }
    assert.deepEqual(titles, ["⚠️ 一時的エラー", "⚠️ サービス制限中", "❌ サービス障害中"]);

    axios.get = async () => ({
      data: {
        lighthouseResult: {
          categories: {
            performance: { score: 0.95, auditRefs: [] },
            accessibility: { score: 0.9, auditRefs: [] },
            seo: { score: 1, auditRefs: [] },
          },
          audits: {},
        },
      },
    });
    const ok = makeMockInteraction({
      options: { getString: () => "https://example.com" },
    });
    await pagespeed.execute(ok.interaction);
    assert.match(ok.calls.edits[0].embeds[0].toJSON().title, /PageSpeed 分析結果/);

    axios.get = async () => {
      throw new Error("failure after reset");
    };
    const afterReset = makeMockInteraction({
      options: { getString: () => "https://example.com" },
    });
    await pagespeed.execute(afterReset.interaction);
    assert.equal(afterReset.calls.edits[0].embeds[0].toJSON().title, "⚠️ 一時的エラー");
  } finally {
    axios.get = originalGet;
    console.error = origErr;
    if (prevKey === undefined) delete process.env.PAGESPEED_API_KEY;
    else process.env.PAGESPEED_API_KEY = prevKey;
    fs.writeFileSync(errorCountsPath, originalCounts, "utf8");
    if (!logsExisted && fs.existsSync(repoLogsDir)) {
      fs.rmSync(repoLogsDir, { recursive: true, force: true });
    }
  }
});

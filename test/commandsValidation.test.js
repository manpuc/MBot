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

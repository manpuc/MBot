const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { test } = require("node:test");
const axios = require("axios");

const guessr = require("../commands/guessr");
const iss = require("../commands/iss");
const animal = require("../commands/animal");
const cat = require("../commands/cat");
const dog = require("../commands/dog");
const shareMedia = require("../commands/share-media");
const qr = require("../commands/qr");

function makeMockInteraction(overrides = {}) {
  const calls = { replies: [], edits: [], sent: [], deferred: false };
  const interaction = {
    deferred: false,
    replied: false,
    user: {
      id: "u1",
      tag: "tester#0001",
      username: "tester",
      displayAvatarURL: () => "https://example.test/avatar.png",
    },
    options: {
      getString: () => null,
      getBoolean: () => null,
      getInteger: () => null,
    },
    channel: {
      async send(payload) {
        calls.sent.push(payload);
        return payload;
      },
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

async function withEnv(vars, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

async function withMockedAxiosAndLogs(mockGet, fn) {
  const origGet = axios.get;
  const origError = console.error;
  const logs = [];
  axios.get = mockGet;
  console.error = (...args) => logs.push(args.map(String).join(" "));
  try {
    return await fn(logs);
  } finally {
    axios.get = origGet;
    console.error = origError;
  }
}

test("/guessr requires GMAPS_KEY, redacts key in error logs, and handles button flow", async () => {
  await withEnv({ GMAPS_KEY: undefined }, async () => {
    const { interaction, calls } = makeMockInteraction();
    await guessr.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /GMAPS_KEY/);
  });

  const dummySecret = "DUMMY_GMAPS_SECRET";
  await withEnv({ GMAPS_KEY: dummySecret }, async () => {
    await withMockedAxiosAndLogs(
      async () => {
        throw new Error(`Request failed https://maps.googleapis.com/maps/api/streetview?key=${dummySecret}`);
      },
      async (logs) => {
        const { interaction, calls } = makeMockInteraction();
        await guessr.execute(interaction);
        assert.equal(calls.edits.length, 1);
        assert.match(calls.edits[0], /取得に失敗/);
        assert.equal(logs.some((l) => l.includes(dummySecret)), false);
        assert.equal(logs.some((l) => l.includes("key=[REDACTED]")), true);
      }
    );

    await withMockedAxiosAndLogs(
      async () => ({ data: Buffer.from("fake-jpg") }),
      async () => {
        const collector = makeFakeCollector();
        const { interaction, calls } = makeMockInteraction({
          async editReply(msg) {
            calls.edits.push(msg);
            return {
              createMessageComponentCollector: () => collector,
            };
          },
        });
        await guessr.execute(interaction);
        assert.equal(calls.edits.length, 1);

        const rowJson = calls.edits[0].components[0].toJSON();
        assert.equal(rowJson.components.length, 3);

        // Other user click is rejected
        const otherReplies = [];
        collector.emit("collect", {
          user: { id: "u2" },
          customId: rowJson.components[0].custom_id,
          async reply(msg) {
            otherReplies.push(msg);
          },
        });
        await new Promise((r) => setImmediate(r));
        assert.equal(otherReplies.length, 1);
        assert.equal(otherReplies[0].ephemeral, true);

        // Owner answer stops collector and updates embed
        const updates = [];
        collector.emit("collect", {
          user: { id: "u1" },
          customId: rowJson.components[0].custom_id,
          async update(msg) {
            updates.push(msg);
          },
        });
        await new Promise((r) => setImmediate(r));
        assert.equal(updates.length, 1);
        assert.deepEqual(updates[0].components, []);
        assert.deepEqual(collector.stoppedReasons, ["answered"]);

        // Timeout flow edits reply and clears components
        const timeoutCollector = makeFakeCollector();
        const timeoutMock = makeMockInteraction({
          async editReply(msg) {
            timeoutMock.calls.edits.push(msg);
            return {
              createMessageComponentCollector: () => timeoutCollector,
            };
          },
        });
        await guessr.execute(timeoutMock.interaction);
        timeoutCollector.emit("end", new Map(), "time");
        await new Promise((r) => setImmediate(r));
        assert.equal(timeoutMock.calls.edits.length, 2);
        assert.match(timeoutMock.calls.edits[1].content, /時間切れ/);
        assert.deepEqual(timeoutMock.calls.edits[1].components, []);
      }
    );
  });
});

test("/iss rejects invalid payload and redacts GEOAPIFY_API_KEY when map fetch fails", async () => {
  await withEnv({ GEOAPIFY_API_KEY: undefined }, async () => {
    for (const badData of [null, { latitude: "35.6", longitude: 139.7 }, { latitude: 35.6 }]) {
      await withMockedAxiosAndLogs(
        async () => ({ data: badData }),
        async () => {
          const { interaction, calls } = makeMockInteraction();
          await iss.execute(interaction);
          assert.equal(calls.edits.length, 1);
          assert.equal(calls.edits[0].embeds[0].toJSON().title, "エラー");
        }
      );
    }
  });

  const dummySecret = "DUMMY_GEOAPIFY_SECRET";
  await withEnv({ GEOAPIFY_API_KEY: dummySecret }, async () => {
    await withMockedAxiosAndLogs(
      async (url) => {
        if (url.includes("wheretheiss.at")) {
          return { data: { latitude: 35.68, longitude: 139.76, altitude: 410, velocity: 27600 } };
        }
        throw new Error(`Map failed https://maps.geoapify.com/v1/staticmap?apiKey=${dummySecret}`);
      },
      async (logs) => {
        const { interaction, calls } = makeMockInteraction();
        await iss.execute(interaction);
        assert.equal(calls.edits.length, 1);
        assert.equal(calls.edits[0].files.length, 0);
        assert.equal(calls.edits[0].embeds[0].toJSON().title, "国際宇宙ステーション (ISS) の現在位置");
        assert.equal(logs.some((l) => l.includes(dummySecret)), false);
        assert.equal(logs.some((l) => l.includes("apiKey=[REDACTED]")), true);
      }
    );
  });
});

test("/animal guards missing key, partial responses, and redacts error logs", async () => {
  await withEnv({ UNSPLASH_KEY: undefined }, async () => {
    const { interaction, calls } = makeMockInteraction();
    await animal.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].content, /UNSPLASH_KEY/);
  });

  const dummySecret = "DUMMY_UNSPLASH_SECRET";
  await withEnv({ UNSPLASH_KEY: dummySecret }, async () => {
    await withMockedAxiosAndLogs(
      async () => ({ data: { urls: {} } }),
      async () => {
        const { interaction, calls } = makeMockInteraction();
        await animal.execute(interaction);
        assert.equal(calls.edits.length, 1);
        assert.match(calls.edits[0], /見つかりません/);
      }
    );

    await withMockedAxiosAndLogs(
      async () => ({ data: { urls: { regular: "https://example.test/animal.jpg" } } }),
      async () => {
        const { interaction, calls } = makeMockInteraction();
        await animal.execute(interaction);
        const embed = calls.edits[0].embeds[0].toJSON();
        assert.equal(embed.image.url, "https://example.test/animal.jpg");
        assert.match(embed.footer.text, /Unknown/);
        assert.equal(embed.url, undefined);
      }
    );

    await withMockedAxiosAndLogs(
      async () => {
        throw new Error(`Authorization: Client-ID ${dummySecret}`);
      },
      async (logs) => {
        const { interaction, calls } = makeMockInteraction();
        await animal.execute(interaction);
        assert.equal(calls.edits[0].embeds[0].toJSON().title, "エラー");
        assert.equal(logs.some((l) => l.includes(dummySecret)), false);
        assert.equal(logs.some((l) => l.includes("Client-ID [REDACTED]")), true);
      }
    );
  });
});

test("/cat guards non-array/empty/missing-url responses and redacts error logs", async () => {
  for (const badData of [{ message: "error" }, [], [{}]]) {
    await withMockedAxiosAndLogs(
      async () => ({ data: badData }),
      async () => {
        const { interaction, calls } = makeMockInteraction();
        await cat.execute(interaction);
        assert.equal(calls.edits.length, 1);
        assert.match(calls.edits[0], /見つかりません/);
      }
    );
  }

  const dummySecret = "DUMMY_CAT_SECRET";
  await withMockedAxiosAndLogs(
    async () => {
      throw new Error(`x-api-key: ${dummySecret}`);
    },
    async (logs) => {
      const { interaction, calls } = makeMockInteraction();
      await cat.execute(interaction);
      assert.equal(calls.deferred, true);
      assert.equal(calls.edits[0].embeds[0].toJSON().title, "エラー");
      assert.equal(logs.some((l) => l.includes(dummySecret)), false);
      assert.equal(logs.some((l) => l.includes("x-api-key: [REDACTED]")), true);
    }
  );

  // When deferReply fails before deferring, falls back to ephemeral reply
  await withMockedAxiosAndLogs(
    async () => ({ data: [] }),
    async () => {
      const { interaction, calls } = makeMockInteraction({
        async deferReply() {
          throw new Error(`defer failed x-api-key: ${dummySecret}`);
        },
      });
      await cat.execute(interaction);
      assert.equal(calls.replies.length, 1);
      assert.equal(calls.replies[0].ephemeral, true);
      assert.equal(calls.replies[0].embeds[0].toJSON().title, "エラー");
    }
  );
});

test("/dog rejects non-URL message and missing data, and redacts error logs", async () => {
  for (const badData of [null, {}, { message: "Breed not found" }, { message: "javascript:alert(1)" }]) {
    await withMockedAxiosAndLogs(
      async () => ({ data: badData }),
      async () => {
        const { interaction, calls } = makeMockInteraction();
        await dog.execute(interaction);
        assert.equal(calls.edits.length, 1);
        assert.match(calls.edits[0], /見つかりません/);
      }
    );
  }

  const dummySecret = "DUMMY_DOG_SECRET";
  await withMockedAxiosAndLogs(
    async () => {
      throw new Error(`Dog fetch failed https://dog.ceo/api?api_key=${dummySecret}`);
    },
    async (logs) => {
      const { interaction, calls } = makeMockInteraction();
      await dog.execute(interaction);
      assert.equal(calls.edits[0].embeds[0].toJSON().title, "エラー");
      assert.equal(logs.some((l) => l.includes(dummySecret)), false);
      assert.equal(logs.some((l) => l.includes("api_key=[REDACTED]")), true);
    }
  );
});

test("/share-media validates URLs, handles YouTube missing thumbnails, truncates description, and guards channel", async () => {
  for (const badUrl of ["javascript:alert(1)", "file:///etc/passwd", "not-a-url", "   "]) {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: (name) => (name === "url" ? badUrl : null),
        getBoolean: () => false,
      },
    });
    await shareMedia.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.equal(calls.replies[0].embeds[0].toJSON().title, "エラー");
  }

  // Missing YouTube thumbnails + trimmed URL + long description
  await withEnv({ YOUTUBE_API_KEY: "DUMMY_YT_KEY" }, async () => {
    await withMockedAxiosAndLogs(
      async () => ({
        data: {
          items: [
            {
              snippet: {
                channelTitle: "Sample Channel",
                title: "Sample Video",
              },
            },
          ],
        },
      }),
      async () => {
        const { interaction, calls } = makeMockInteraction({
          options: {
            getString: (name) => (name === "url" ? "  https://youtu.be/dQw4w9WgXcQ  " : "d".repeat(4200)),
            getBoolean: () => true,
          },
        });
        await shareMedia.execute(interaction);
        assert.equal(calls.deferred, true);
        assert.equal(calls.edits.length, 1);
        const embed = calls.edits[0].embeds[0].toJSON();
        assert.equal(embed.title, "Sample Channel");
        assert.equal(embed.image, undefined);
        assert.equal(embed.description.length, 4096);
        assert.equal(embed.footer, undefined);
      }
    );
  });

  // Channel null guard
  {
    const { interaction, calls } = makeMockInteraction({
      channel: null,
      options: {
        getString: (name) => (name === "url" ? "https://example.test/pic.png" : null),
        getBoolean: () => false,
      },
    });
    await shareMedia.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.match(calls.replies[0].embeds[0].toJSON().description, /送信できません/);
  }

  // Normal image share disables mentions and respects anonymous: false
  {
    const { interaction, calls } = makeMockInteraction({
      options: {
        getString: (name) => (name === "url" ? " https://example.test/pic.png " : "hello @everyone"),
        getBoolean: () => false,
      },
    });
    await shareMedia.execute(interaction);
    assert.equal(calls.sent.length, 1);
    assert.deepEqual(calls.sent[0].allowedMentions, { parse: [] });
    const embed = calls.sent[0].embeds[0].toJSON();
    assert.equal(embed.image.url, "https://example.test/pic.png");
    assert.match(embed.footer.text, /tester#0001/);
    assert.equal(calls.replies[0].ephemeral, true);
  }
});

test("/qr rejects empty and >2048-char QR URLs and encodes normal URLs", async () => {
  for (const bad of ["   ", "", "https://example.test/" + "a".repeat(2050)]) {
    const { interaction, calls } = makeMockInteraction({
      options: { getString: () => bad },
    });
    await qr.execute(interaction);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].ephemeral, true);
    assert.equal(calls.replies[0].embeds, undefined);
  }

  const target = "https://example.test/hello?a=1&b=2";
  const { interaction, calls } = makeMockInteraction({
    options: { getString: () => `  ${target}  ` },
  });
  await qr.execute(interaction);
  const embed = calls.replies[0].embeds[0].toJSON();
  assert.equal(calls.replies[0].ephemeral, true);
  assert.ok(embed.image.url.endsWith(encodeURIComponent(target)));
  assert.ok(embed.image.url.length <= 2048);
});

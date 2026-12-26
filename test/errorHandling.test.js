const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after } = require("node:test");
const { logError, sanitizeText } = require("../utils/errorLogger");
const { handleCommandError, resetErrorCount } = require("../middleware/errorHandler");

const errorCountsPath = path.join(__dirname, "../data/error_counts.json");
const repoLogsDir = path.join(__dirname, "../logs");
let originalErrorCounts = null;
let repoLogsExisted = false;
let originalConsoleError = null;

before(() => {
  originalErrorCounts = fs.readFileSync(errorCountsPath, "utf8");
  repoLogsExisted = fs.existsSync(repoLogsDir);
  originalConsoleError = console.error;
  console.error = () => {};
});

after(() => {
  console.error = originalConsoleError;
  fs.writeFileSync(errorCountsPath, originalErrorCounts, "utf8");
  if (!repoLogsExisted && fs.existsSync(repoLogsDir)) {
    fs.rmSync(repoLogsDir, { recursive: true, force: true });
  }
});

test("sanitizeText redacts API keys and auth headers", () => {
  const input =
    "GET https://example.com/api?key=SECRET123&apiKey=OTHER456 Authorization: Client-ID UNSPLASH789 x-api-key: CAT999";
  const output = sanitizeText(input);
  assert.ok(!output.includes("SECRET123"));
  assert.ok(!output.includes("OTHER456"));
  assert.ok(!output.includes("UNSPLASH789"));
  assert.ok(!output.includes("CAT999"));
  assert.match(output, /key=\[REDACTED\]/);
  assert.match(output, /apiKey=\[REDACTED\]/);
  assert.match(output, /Client-ID \[REDACTED\]/);
  assert.match(output, /x-api-key: \[REDACTED\]/);
});

test("logError writes sanitized logs to provided directory and tolerates non-Error and unwritable paths", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mbot-log-test-"));
  try {
    logError("test-cmd", new Error("failed https://example.com?key=TOPSECRET"), { logDir: tmpDir });
    logError("test-cmd", "plain string error", { logDir: tmpDir });
    logError("test-cmd", null, { logDir: tmpDir });

    const content = fs.readFileSync(path.join(tmpDir, "error.log"), "utf8");
    assert.ok(!content.includes("TOPSECRET"));
    assert.match(content, /key=\[REDACTED\]/);
    assert.match(content, /plain string error/);
    assert.match(content, /Unknown error/);

    // Passing a file path as logDir triggers a filesystem error that must not throw
    const blockerFile = path.join(tmpDir, "not-a-dir");
    fs.writeFileSync(blockerFile, "x", "utf8");
    assert.doesNotThrow(() => logError("test-cmd", new Error("boom"), { logDir: blockerFile }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("logError defaults to repository logs directory instead of parent directory", () => {
  const parentLogsDir = path.join(__dirname, "../../logs");
  const parentExisted = fs.existsSync(parentLogsDir);
  logError("default-dir-test", new Error("check path"));
  assert.equal(fs.existsSync(path.join(repoLogsDir, "error.log")), true);
  assert.equal(fs.existsSync(parentLogsDir), parentExisted);
});

test("handleCommandError escalates across 1st, 2nd, and 3rd consecutive errors and resets on success", async () => {
  const cmdName = "__unit_test_cmd__";
  const replies = [];
  const interaction = {
    deferred: false,
    replied: false,
    async reply(payload) {
      replies.push(payload.embeds[0].toJSON());
    },
    async editReply(payload) {
      replies.push(payload.embeds[0].toJSON());
    },
  };

  resetErrorCount(cmdName);
  await handleCommandError(interaction, new Error("first"), cmdName);
  await handleCommandError(interaction, new Error("second"), cmdName);
  await handleCommandError(interaction, new Error("third"), cmdName);

  assert.equal(replies.length, 3);
  assert.equal(replies[0].title, "⚠️ 一時的エラー");
  assert.equal(replies[1].title, "⚠️ サービス制限中");
  assert.equal(replies[1].footer.text, "MBot Service Warning");
  assert.equal(replies[2].title, "❌ サービス障害中");
  assert.equal(replies[2].footer.text, "MBot Service Outage");

  await handleCommandError(interaction, null, cmdName);
  await handleCommandError(interaction, "string error", cmdName);
  assert.equal(replies.length, 4);
  assert.equal(replies[3].title, "⚠️ 一時的エラー");
});

test("sanitizeText redacts Bearer, Bot, api_key and handles non-strings safely", () => {
  const input =
    "https://example.com?api_key=AAA111 Authorization: Bearer BBB222 Authorization: Bot CCC333";
  const output = sanitizeText(input);
  assert.ok(!output.includes("AAA111"));
  assert.ok(!output.includes("BBB222"));
  assert.ok(!output.includes("CCC333"));
  assert.match(output, /api_key=\[REDACTED\]/);
  assert.match(output, /Bearer \[REDACTED\]/);
  assert.match(output, /Bot \[REDACTED\]/);
  assert.equal(sanitizeText(null), "");
  assert.equal(sanitizeText(undefined), "");
  assert.equal(sanitizeText(123), "");
});

test("handleCommandError classifies 429 and timeout errors and isolates counts per command", async () => {
  const makeInter = (overrides = {}) => {
    const calls = { replies: [], edits: [] };
    const interaction = {
      deferred: false,
      replied: false,
      async reply(payload) {
        calls.replies.push(payload.embeds[0].toJSON());
      },
      async editReply(payload) {
        calls.edits.push(payload.embeds[0].toJSON());
      },
      ...overrides,
    };
    return { interaction, calls };
  };

  resetErrorCount("__unit_429__");
  const r429 = makeInter();
  await handleCommandError(r429.interaction, { response: { status: 429 }, message: "Too Many Requests" }, "__unit_429__");
  assert.equal(r429.calls.replies[0].title, "⚠️ クォータ制限");

  for (const err of [
    { code: "ECONNABORTED", message: "aborted" },
    { code: "ETIMEDOUT", message: "socket hung up" },
    new Error("Request Timeout"),
  ]) {
    resetErrorCount("__unit_timeout__");
    const rt = makeInter();
    await handleCommandError(rt.interaction, err, "__unit_timeout__");
    assert.equal(rt.calls.replies[0].title, "⚠️ タイムアウト");
  }

  // Per-command isolation + 4th consecutive error stays outage
  resetErrorCount("__unit_a__");
  resetErrorCount("__unit_b__");
  const ra = makeInter();
  const rb = makeInter();
  for (let i = 0; i < 4; i++) {
    await handleCommandError(ra.interaction, new Error(`err-${i}`), "__unit_a__");
  }
  assert.equal(ra.calls.replies[3].title, "❌ サービス障害中");
  await handleCommandError(rb.interaction, new Error("first-b"), "__unit_b__");
  assert.equal(rb.calls.replies[0].title, "⚠️ 一時的エラー");

  // Deferred & replied route to editReply
  resetErrorCount("__unit_deferred__");
  const rd = makeInter({ deferred: true });
  await handleCommandError(rd.interaction, new Error("deferred err"), "__unit_deferred__");
  assert.equal(rd.calls.replies.length, 0);
  assert.equal(rd.calls.edits.length, 1);

  resetErrorCount("__unit_replied__");
  const rr = makeInter({ replied: true });
  await handleCommandError(rr.interaction, new Error("replied err"), "__unit_replied__");
  assert.equal(rr.calls.replies.length, 0);
  assert.equal(rr.calls.edits.length, 1);

  // Followup send failure must be swallowed
  resetErrorCount("__unit_throw__");
  const rThrow = makeInter({
    async reply() {
      throw new Error("Discord interaction expired");
    },
  });
  await assert.doesNotReject(() => handleCommandError(rThrow.interaction, new Error("boom"), "__unit_throw__"));
});

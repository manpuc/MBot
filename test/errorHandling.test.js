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

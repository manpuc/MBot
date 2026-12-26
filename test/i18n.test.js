const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { t, normalizeLocale, getCommandDescLocalizations, SUPPORTED_LOCALES } = require("../utils/i18n");

function flattenKeys(obj, prefix = "") {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(result, flattenKeys(value, fullKey));
    } else {
      result[fullKey] = value;
    }
  }
  return result;
}

function extractPlaceholders(str) {
  if (typeof str !== "string") return [];
  return [...str.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

test("normalizeLocale maps Discord locales and falls back safely for unknown or non-string values", () => {
  assert.equal(normalizeLocale("en-US"), "en");
  assert.equal(normalizeLocale("en-GB"), "en");
  assert.equal(normalizeLocale("zh-CN"), "zh");
  assert.equal(normalizeLocale("zh-TW"), "zh");
  assert.equal(normalizeLocale("ko"), "ko");
  assert.equal(normalizeLocale("ja"), "ja");
  assert.equal(normalizeLocale("fr"), "ja");
  assert.equal(normalizeLocale(null), "ja");
  assert.equal(normalizeLocale(undefined), "ja");
  assert.equal(normalizeLocale(42), "ja");
});

test("t() translates across locales, substitutes params safely, and blocks prototype lookups", () => {
  assert.equal(t("ja", "common.error"), "エラー");
  assert.equal(t("en-US", "common.error"), "Error");
  assert.equal(t("zh-CN", "common.error"), "错误");
  assert.equal(t("ko", "common.error"), "오류");

  assert.equal(t("en", "commands.clear.success", { count: 5 }), "Deleted **5** messages.");
  assert.equal(t("en", "commands.clear.success", {}), "Deleted **{count}** messages.");
  assert.equal(t("ja", "commands.clear.success", null), "**{count}** 件のメッセージを削除しました。");
  assert.equal(t("en", "commands.clear.success", { count: undefined }), "Deleted **{count}** messages.");

  assert.equal(t("en", "nonexistent.key"), "nonexistent.key");
  assert.equal(t("en", "toString"), "toString");
  assert.equal(t("en", "constructor"), "constructor");
  assert.equal(t("en", "__proto__"), "__proto__");
  assert.equal(t("en", "common.constructor"), "common.constructor");
  assert.equal(t("en", ""), "");
  assert.equal(t("en", null), "");
});

test("getCommandDescLocalizations returns Discord locale map", () => {
  const locs = getCommandDescLocalizations("ping");
  assert.deepEqual(Object.keys(locs).sort(), ["en-GB", "en-US", "ko", "zh-CN"]);
  assert.ok(locs["en-US"].length > 0 && locs["en-US"].length <= 100);
  assert.equal(locs["en-US"], locs["en-GB"]);
});

test("locale files have matching keys, matching placeholders, and valid command descriptions", () => {
  const localesDir = path.join(__dirname, "../locales");
  const maps = {};
  for (const loc of SUPPORTED_LOCALES) {
    const raw = fs.readFileSync(path.join(localesDir, `${loc}.json`), "utf8");
    maps[loc] = flattenKeys(JSON.parse(raw));
  }

  const baseKeys = Object.keys(maps.ja).sort();
  for (const loc of SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(maps[loc]).sort(), baseKeys, `Key mismatch in locales/${loc}.json`);
    for (const key of baseKeys) {
      assert.deepEqual(
        extractPlaceholders(maps[loc][key]),
        extractPlaceholders(maps.ja[key]),
        `Placeholder mismatch for ${key} in locales/${loc}.json`
      );
    }
  }

  const commandsDir = path.join(__dirname, "../commands");
  const commandFiles = fs.readdirSync(commandsDir).filter((f) => f.endsWith(".js"));
  for (const file of commandFiles) {
    const locKey = file.replace(/\.js$/, "").replace(/-/g, "_");
    for (const loc of SUPPORTED_LOCALES) {
      const desc = maps[loc][`commands.${locKey}.description`];
      assert.equal(typeof desc, "string", `Missing description for ${file} in ${loc}`);
      assert.ok(desc.length > 0 && desc.length <= 100, `Invalid description length for ${file} in ${loc}: ${desc.length}`);
    }
  }
});

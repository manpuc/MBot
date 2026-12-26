const path = require("path");
const fs = require("fs");

const SUPPORTED_LOCALES = ["ja", "en", "zh", "ko"];
const DEFAULT_LOCALE = "ja";

const translations = {};

// 言語ファイルの読み込み
for (const loc of SUPPORTED_LOCALES) {
  const filePath = path.join(__dirname, `../locales/${loc}.json`);
  if (fs.existsSync(filePath)) {
    try {
      translations[loc] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch (e) {
      console.error(`Failed to load locale file for ${loc}:`, e);
      translations[loc] = {};
    }
  } else {
    translations[loc] = {};
  }
}

/**
 * Discordのロケール文字列（en-US, zh-CNなど）を短縮形（en, zhなど）に正規化
 */
function normalizeLocale(locale) {
  if (!locale || typeof locale !== "string") return DEFAULT_LOCALE;
  const lower = locale.toLowerCase();
  if (lower.startsWith("en")) return "en";
  if (lower.startsWith("zh")) return "zh";
  if (lower.startsWith("ko")) return "ko";
  if (lower.startsWith("ja")) return "ja";
  return DEFAULT_LOCALE;
}

/**
 * 翻訳文字列を取得
 * @param {string} locale - interaction.locale
 * @param {string} keyPath - ドット区切りのキーパス (例: "common.error")
 * @param {object} [params] - 埋め込みパラメータ (例: { name: "taro" })
 */
function t(locale, keyPath, params = {}) {
  if (typeof keyPath !== "string" || keyPath.length === 0) return "";
  const normLoc = normalizeLocale(locale);
  const keys = keyPath.split(".");

  let val = translations[normLoc];
  for (const k of keys) {
    if (val && typeof val === "object" && Object.hasOwn(val, k)) {
      val = val[k];
    } else {
      val = null;
      break;
    }
  }

  // フォールバック（指定言語になければ日本語、それでもなければキー名）
  if (val === null || val === undefined) {
    let fallback = translations[DEFAULT_LOCALE];
    for (const k of keys) {
      if (fallback && typeof fallback === "object" && Object.hasOwn(fallback, k)) {
        fallback = fallback[k];
      } else {
        fallback = null;
        break;
      }
    }
    val = fallback !== null && fallback !== undefined ? fallback : keyPath;
  }

  if (typeof val === "string") {
    // テンプレート置換: {variable}
    const safeParams = params && typeof params === "object" ? params : null;
    return val.replace(/\{(\w+)\}/g, (_, placeholder) => {
      return safeParams && Object.hasOwn(safeParams, placeholder) && safeParams[placeholder] !== undefined
        ? safeParams[placeholder]
        : `{${placeholder}}`;
    });
  }

  return val;
}

/**
 * Discord API用の description_localizations オブジェクトを生成
 * @param {string} commandKey - commands.[key].description
 */
function getCommandDescLocalizations(commandKey) {
  return {
    "en-US": t("en", `commands.${commandKey}.description`),
    "en-GB": t("en", `commands.${commandKey}.description`),
    "zh-CN": t("zh", `commands.${commandKey}.description`),
    "ko": t("ko", `commands.${commandKey}.description`),
  };
}

module.exports = {
  t,
  normalizeLocale,
  getCommandDescLocalizations,
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
};

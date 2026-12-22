const fs = require('fs');
const path = require('path');

/**
 * ログ出力前にAPIキーや認証ヘッダ等の秘密情報をマスクします
 */
function sanitizeText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/([?&](?:api_?key|key)=)[^&\s"'`]+/gi, '$1[REDACTED]')
    .replace(/(Authorization["']?\s*[:=]\s*["']?(?:Client-ID|Bearer|Bot)\s+)[^\s"',}]+/gi, '$1[REDACTED]')
    .replace(/(x-api-key["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[REDACTED]');
}

/**
 * エラーをログファイルに保存します
 */
function logError(commandName, error, options = {}) {
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  const rawStack = error instanceof Error && error.stack ? error.stack : '';
  const safeMessage = sanitizeText(rawMessage);
  const safeStack = sanitizeText(rawStack);

  const logDir = options.logDir || path.join(__dirname, '../logs');
  const logFile = path.join(logDir, 'error.log');
  const timestamp = new Date().toISOString();
  const errorMsg = `[${timestamp}] [Command: ${commandName}] Error: ${safeMessage}\nStack: ${safeStack}\n\n`;

  try {
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    fs.appendFileSync(logFile, errorMsg);
  } catch (fsErr) {
    console.error(`[MBot ErrorLogger] Failed to write error log: ${fsErr.message}`);
  }

  console.error(`[MBot ErrorLogger] Command: ${commandName}, Error: ${safeMessage}`);
}

module.exports = { logError, sanitizeText };

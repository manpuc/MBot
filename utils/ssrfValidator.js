const dns = require("dns").promises;
const net = require("net");

function isPrivateIp(ip) {
  if (typeof ip !== "string") return true;
  const cleaned = ip.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split(".").map(Number);
    // 0.0.0.0/8
    if (parts[0] === 0) return true;
    // 10.0.0.0/8
    if (parts[0] === 10) return true;
    // 100.64.0.0/10 (CGNAT)
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    // 127.0.0.0/8 (Loopback)
    if (parts[0] === 127) return true;
    // 169.254.0.0/16 (Link-local / Cloud metadata)
    if (parts[0] === 169 && parts[1] === 254) return true;
    // 172.16.0.0/12
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    // 192.168.0.0/16
    if (parts[0] === 192 && parts[1] === 168) return true;
    // 224.0.0.0/4 (Multicast), 240.0.0.0/4 (Reserved)
    if (parts[0] >= 224) return true;
    return false;
  }

  if (net.isIPv6(cleaned)) {
    const groups = expandIpv6(cleaned);
    if (!groups) return true;

    // :: unspecified / ::1 loopback
    const firstSixZero =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0;
    if (firstSixZero && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1)) {
      return true;
    }

    // IPv4-mapped (::ffff:0:0/96)
    const isIpv4Mapped =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff;
    // IPv4-translated (::ffff:0:0:0/96)
    const isIpv4Translated =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0xffff &&
      groups[5] === 0;
    // NAT64 well-known prefix (64:ff9b::/96)
    const isNat64 =
      groups[0] === 0x0064 &&
      groups[1] === 0xff9b &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0;
    if (isIpv4Mapped || isIpv4Translated || firstSixZero || isNat64) {
      return isPrivateIp(groupsToIpv4(groups[6], groups[7]));
    }

    // fe80::/10 (Link-local)
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // fc00::/7 (Unique local)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // ff00::/8 (Multicast)
    if ((groups[0] & 0xff00) === 0xff00) return true;
    return false;
  }

  return true; // 不明な形式は安全のため拒否
}

function groupsToIpv4(high, low) {
  return `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
}

function expandIpv6(ip) {
  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side) => {
    if (!side) return [];
    const tokens = side.split(":");
    const result = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.includes(".")) {
        if (i !== tokens.length - 1 || !net.isIPv4(token)) return null;
        const octets = token.split(".").map(Number);
        result.push((octets[0] << 8) | octets[1]);
        result.push((octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(token)) return null;
        result.push(parseInt(token, 16));
      }
    }
    return result;
  };

  if (doubleColonParts.length === 2) {
    const left = parseSide(doubleColonParts[0]);
    const right = parseSide(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    return [...left, ...new Array(missing).fill(0), ...right];
  }

  const full = parseSide(ip);
  return full && full.length === 8 ? full : null;
}

async function validateSafeUrl(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error("無効なURL形式です。");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("http または https のみサポートしています。");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname === "localhost." ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".localhost.")
  ) {
    throw new Error("内部ホストへのアクセスは禁止されています。");
  }

  // ホスト名が直接IPアドレスの場合
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error("プライベートIPへのアクセスは禁止されています。");
    }
    return parsed.href;
  }

  // DNS解決を行って内部IPに解決されないか全レコード確認
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error(`ドメインの名前解決に失敗しました: ${hostname}`);
    }
    for (const record of records) {
      if (isPrivateIp(record.address)) {
        throw new Error("プライベートネットワークへのアクセスは禁止されています。");
      }
    }
  } catch (err) {
    if (err.message.includes("プライベート") || err.message.includes("名前解決に失敗")) throw err;
    throw new Error(`ドメインの名前解決に失敗しました: ${hostname}`);
  }

  return parsed.href;
}

module.exports = { validateSafeUrl, isPrivateIp };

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
    // ::1 loopback / :: unspecified (including expanded forms)
    if (
      cleaned === "::1" ||
      cleaned === "::" ||
      cleaned === "0:0:0:0:0:0:0:1" ||
      cleaned === "0:0:0:0:0:0:0:0"
    ) {
      return true;
    }

    // IPv4-mapped IPv6 (dotted form, e.g. ::ffff:127.0.0.1)
    const dottedMapped = cleaned.match(/^(?:(?:0*:){0,5}|::)ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (dottedMapped) {
      return isPrivateIp(dottedMapped[1]);
    }

    // IPv4-mapped IPv6 (hex form normalized by URL parser, e.g. ::ffff:7f00:1)
    const hexMapped = cleaned.match(/^(?:(?:0*:){0,5}|::)ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMapped) {
      const high = parseInt(hexMapped[1], 16);
      const low = parseInt(hexMapped[2], 16);
      const ipv4 = `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
      return isPrivateIp(ipv4);
    }

    // fe80::/10 (Link-local)
    if (/^fe[89ab][0-9a-f]:/.test(cleaned)) return true;
    // fc00::/7 (Unique local)
    if (/^f[cd][0-9a-f]{2}:/.test(cleaned)) return true;
    // ff00::/8 (Multicast)
    if (/^ff[0-9a-f]{2}:/.test(cleaned)) return true;
    return false;
  }

  return true; // 不明な形式は安全のため拒否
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

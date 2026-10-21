const dns = require("dns").promises;
const net = require("net");

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    // 0.0.0.0/8
    if (parts[0] === 0) return true;
    // 10.0.0.0/8
    if (parts[0] === 10) return true;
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

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    // ::1 loopback
    if (normalized === "::1" || normalized === "::") return true;
    // fe80::/10 (Link-local)
    if (normalized.startsWith("fe80:") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    // fc00::/7 (Unique local)
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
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

  const hostname = parsed.hostname;
  if (!hostname || hostname === "localhost") {
    throw new Error("内部ホストへのアクセスは禁止されています。");
  }

  // ホスト名が直接IPアドレスの場合
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error("プライベートIPへのアクセスは禁止されています。");
    }
    return parsed.href;
  }

  // DNS解決を行って内部IPに解決されないか確認
  try {
    const lookup = await dns.lookup(hostname);
    if (isPrivateIp(lookup.address)) {
      throw new Error("プライベートネットワークへのアクセスは禁止されています。");
    }
  } catch (err) {
    if (err.message.includes("プライベート")) throw err;
    throw new Error(`ドメインの名前解決に失敗しました: ${hostname}`);
  }

  return parsed.href;
}

module.exports = { validateSafeUrl, isPrivateIp };

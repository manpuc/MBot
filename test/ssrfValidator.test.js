const assert = require("node:assert/strict");
const dns = require("node:dns");
const { test } = require("node:test");
const { isPrivateIp, validateSafeUrl } = require("../utils/ssrfValidator");

test("isPrivateIp blocks private, CGNAT, loopback, link-local, multicast, and mapped IPv6 addresses", () => {
  const privateIps = [
    "127.0.0.1",
    "10.0.0.1",
    "100.64.0.1",
    "100.127.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "::1",
    "::",
    "0:0:0:0:0:0:0:1",
    "0000:0000:0000:0000:0000:0000:0000:0001",
    "0000:0000:0000:0000:0000:0000:0000:0000",
    "0::1",
    "::0:1",
    "::0",
    "0::",
    "[::1]",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "::ffff:0:127.0.0.1",
    "::127.0.0.1",
    "::7f00:1",
    "64:ff9b::127.0.0.1",
    "64:ff9b::7f00:1",
    "fe80::1",
    "fe80::1%eth0",
    "fc00::1",
    "fd12:3456::1",
    "ff02::1",
    "not-an-ip",
    null,
    undefined,
    123,
  ];
  for (const ip of privateIps) {
    assert.equal(isPrivateIp(ip), true, `Expected ${String(ip)} to be treated as private`);
  }
});

test("isPrivateIp allows public IPv4 and IPv6 addresses", () => {
  const publicIps = [
    "8.8.8.8",
    "1.1.1.1",
    "100.63.255.255",
    "100.128.0.1",
    "2001:4860:4860::8888",
    "::ffff:8.8.8.8",
    "64:ff9b::8.8.8.8",
    "::8.8.8.8",
  ];
  for (const ip of publicIps) {
    assert.equal(isPrivateIp(ip), false, `Expected ${ip} to be treated as public`);
  }
});

test("validateSafeUrl rejects unsafe schemes, localhost variants, and private IP literals", async () => {
  const rejectedUrls = [
    "file:///etc/passwd",
    "ftp://example.com",
    "http://localhost/",
    "http://localhost./",
    "http://sub.localhost/",
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[0::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:169.254.169.254]/",
    "http://[64:ff9b::127.0.0.1]/",
  ];
  for (const url of rejectedUrls) {
    await assert.rejects(() => validateSafeUrl(url), `Expected ${url} to be rejected`);
  }
});

test("validateSafeUrl accepts public IP literals and validates DNS records via mocked lookup", async () => {
  assert.equal(await validateSafeUrl("https://8.8.8.8/path"), "https://8.8.8.8/path");

  const originalLookup = dns.promises.lookup;
  try {
    dns.promises.lookup = async () => [{ address: "93.184.216.34", family: 4 }];
    assert.equal(await validateSafeUrl("https://example.test/ok"), "https://example.test/ok");

    dns.promises.lookup = async () => [{ address: "10.0.0.5", family: 4 }];
    await assert.rejects(() => validateSafeUrl("https://internal.test/"), /プライベート/);

    dns.promises.lookup = async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "169.254.169.254", family: 4 },
    ];
    await assert.rejects(() => validateSafeUrl("https://mixed.test/"), /プライベート/);

    dns.promises.lookup = async () => [];
    await assert.rejects(() => validateSafeUrl("https://empty.test/"), /名前解決に失敗/);

    dns.promises.lookup = async () => {
      const err = new Error("ENOTFOUND");
      err.code = "ENOTFOUND";
      throw err;
    };
    await assert.rejects(() => validateSafeUrl("https://missing.test/"), /名前解決に失敗/);
  } finally {
    dns.promises.lookup = originalLookup;
  }
});

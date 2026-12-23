const assert = require("node:assert/strict");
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
    "[::1]",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "fe80::1",
    "fe80::1%eth0",
    "fc00::1",
    "fd12:3456::1",
    "ff02::1",
    "not-an-ip",
  ];
  for (const ip of privateIps) {
    assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be treated as private`);
  }
});

test("isPrivateIp allows public IPv4 and IPv6 addresses", () => {
  const publicIps = ["8.8.8.8", "1.1.1.1", "100.63.255.255", "100.128.0.1", "2001:4860:4860::8888", "::ffff:8.8.8.8"];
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
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:169.254.169.254]/",
  ];
  for (const url of rejectedUrls) {
    await assert.rejects(() => validateSafeUrl(url), `Expected ${url} to be rejected`);
  }
});

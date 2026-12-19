import { describe, expect, it } from "vitest";
import { assertPublicHttpUrl, isPrivateIp } from "../../api/_lib/safeUrl";

describe("isPrivateIp (proteção SSRF)", () => {
  it.each(["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.20.0.1", "192.168.0.5", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"])(
    "bloqueia %s",
    (ip) => expect(isPrivateIp(ip)).toBe(true)
  );

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::1111"])("permite %s", (ip) =>
    expect(isPrivateIp(ip)).toBe(false)
  );
});

describe("assertPublicHttpUrl", () => {
  it.each([
    "http://localhost/x",
    "http://127.1/x",
    "http://[::1]/x",
    "http://169.254.169.254/latest",
    "file:///etc/passwd",
    "http://user:senha@example.com/",
  ])("recusa %s", async (u) => {
    await expect(assertPublicHttpUrl(new URL(u))).rejects.toThrow();
  });
});

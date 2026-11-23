import { describe, expect, it } from "vitest";
import { isBlockedAddress, resolvePublicWebhookUrl } from "@/lib/webhooks/guard";

describe("webhook URL guard", () => {
  it("blocks loopback, private, metadata and reserved IPv4", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.5.4",
      "192.168.1.1",
      "100.64.0.1",
      "169.254.169.254",
      "0.0.0.0",
      "224.0.0.1",
      "192.0.2.10",
      "198.51.100.1",
      "203.0.113.1",
    ]) {
      expect(isBlockedAddress(address), address).toBe(true);
    }
  });

  it("blocks loopback, ULA, link-local, mapped and documentation IPv6", () => {
    for (const address of [
      "::1",
      "::",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "2001:db8::1",
      "2001:0db8::1",
      "2002:7f00:1::1",
    ]) {
      expect(isBlockedAddress(address), address).toBe(true);
    }
  });

  it("allows public addresses", () => {
    expect(isBlockedAddress("8.8.8.8")).toBe(false);
    expect(isBlockedAddress("1.1.1.1")).toBe(false);
    expect(isBlockedAddress("2606:4700:4700::1111")).toBe(false);
  });

  it("rejects internal hosts and non-HTTPS URLs before any request", async () => {
    for (const url of [
      "http://example.com/hook",
      "https://localhost/hook",
      "https://127.0.0.1/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://user:pass@example.com/hook",
    ]) {
      await expect(resolvePublicWebhookUrl(url), url).rejects.toThrow();
    }
  });

  it("rejects DNS names that resolve to loopback", async () => {
    await expect(resolvePublicWebhookUrl("https://localtest.me/hook")).rejects.toThrow(
      /public internet address/i,
    );
  });
});

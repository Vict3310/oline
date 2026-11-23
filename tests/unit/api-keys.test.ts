import { describe, expect, it } from "vitest";
import { apiKeyPrefix, hashApiKey, keysMatch, mintApiKey } from "@/lib/api-keys";

describe("api keys", () => {
  it("mints a prefixed key and stores only its hash", () => {
    const minted = mintApiKey();
    expect(minted.key).toMatch(/^oln_[a-f0-9]{8}_[A-Za-z0-9_-]{24,}$/);
    expect(minted.prefix).toBe(apiKeyPrefix(minted.key));
    expect(minted.hash).toBe(hashApiKey(minted.key));
    expect(minted.hash).not.toContain(minted.key);
  });

  it("matches the original key and rejects a different one", () => {
    const minted = mintApiKey();
    expect(keysMatch(minted.key, minted.hash)).toBe(true);
    expect(keysMatch(`${minted.key}x`, minted.hash)).toBe(false);
    expect(keysMatch(mintApiKey().key, minted.hash)).toBe(false);
  });

  it("rejects malformed keys", () => {
    expect(apiKeyPrefix("not-a-key")).toBeNull();
    expect(apiKeyPrefix("oln_short_secret")).toBeNull();
    expect(apiKeyPrefix("")).toBeNull();
  });
});

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const PREFIX_LENGTH = 8;
const KEY_PATTERN = /^oln_([a-f0-9]{8})_([A-Za-z0-9_-]{24,})$/;

/** Stored form of any API key. The plaintext is never persisted. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function apiKeyPrefix(key: string): string | null {
  const match = KEY_PATTERN.exec(key);
  return match ? `oln_${match[1]}` : null;
}

export function mintApiKey(): { key: string; prefix: string; hash: string } {
  const prefix = randomBytes(4).toString("hex");
  const secret = randomBytes(24).toString("base64url");
  const key = `oln_${prefix}_${secret}`;
  return { key, prefix: `oln_${prefix}`, hash: hashApiKey(key) };
}

export function keysMatch(candidate: string, storedHash: string): boolean {
  const candidateHash = Buffer.from(hashApiKey(candidate), "utf8");
  const stored = Buffer.from(storedHash, "utf8");
  if (candidateHash.length !== stored.length) return false;
  return timingSafeEqual(candidateHash, stored);
}

export const API_KEY_PREFIX_LENGTH = PREFIX_LENGTH;

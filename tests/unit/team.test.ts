import { describe, expect, it } from "vitest";
import {
  createInviteRenewal,
  nextInviteExpiry,
  removeMemberError,
  roleChangeError,
} from "@/lib/team/rules";

const actor = "11111111-1111-4111-8111-111111111111";
const target = "22222222-2222-4222-8222-222222222222";

describe("team role changes", () => {
  it("blocks changing your own role", () => {
    expect(
      roleChangeError({ actorId: actor, targetId: actor, targetRole: "org_admin", nextRole: "viewer", orgAdminCount: 2 }),
    ).toMatch(/your own role/i);
  });

  it("blocks staff roles inside an organisation", () => {
    expect(
      roleChangeError({ actorId: actor, targetId: target, targetRole: "oline_analyst", nextRole: "viewer", orgAdminCount: 2 }),
    ).toMatch(/staff/i);
  });

  it("blocks granting a role outside the assignable set", () => {
    expect(
      roleChangeError({ actorId: actor, targetId: target, targetRole: "viewer", nextRole: "super_admin", orgAdminCount: 2 }),
    ).toMatch(/cannot be granted/i);
  });

  it("keeps at least one organisation admin", () => {
    expect(
      roleChangeError({ actorId: actor, targetId: target, targetRole: "org_admin", nextRole: "analyst", orgAdminCount: 1 }),
    ).toMatch(/at least one admin/i);
  });

  it("allows demoting an admin when another admin remains", () => {
    expect(
      roleChangeError({ actorId: actor, targetId: target, targetRole: "org_admin", nextRole: "analyst", orgAdminCount: 2 }),
    ).toBeNull();
  });
});

describe("team removals", () => {
  it("blocks removing yourself", () => {
    expect(
      removeMemberError({ actorId: actor, targetId: actor, targetRole: "analyst", orgAdminCount: 2 }),
    ).toMatch(/yourself/i);
  });

  it("blocks removing the last admin", () => {
    expect(
      removeMemberError({ actorId: actor, targetId: target, targetRole: "org_admin", orgAdminCount: 1 }),
    ).toMatch(/at least one admin/i);
  });

  it("allows removing a field user", () => {
    expect(
      removeMemberError({ actorId: actor, targetId: target, targetRole: "field", orgAdminCount: 1 }),
    ).toBeNull();
  });
});

describe("invite renewal", () => {
  it("issues a new secret and a fresh seven-day window", () => {
    const now = new Date("2026-03-01T09:00:00.000Z");
    const renewal = createInviteRenewal(now);

    expect(renewal.token.length).toBeGreaterThan(20);
    expect(renewal.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(renewal.expiresAt).toBe("2026-03-08T09:00:00.000Z");
    expect(nextInviteExpiry(now)).toBe(renewal.expiresAt);
  });

  it("does not reuse the previous token", () => {
    const first = createInviteRenewal();
    const second = createInviteRenewal();
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });
});

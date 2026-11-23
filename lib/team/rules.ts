import { createInviteToken } from "@/lib/auth/tokens";
import { ASSIGNABLE_ROLES, isStaff } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";

/**
 * Pure guards shared by the team server actions and their unit tests.
 * Keeping them here means the "don't remove the last admin" rule is testable
 * without a database session.
 */

export const INVITE_DAYS = 7;

export function nextInviteExpiry(now: Date = new Date()): string {
  return new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** A resent invite gets a brand-new secret and a fresh seven-day window. */
export function createInviteRenewal(now: Date = new Date()): {
  token: string;
  tokenHash: string;
  expiresAt: string;
} {
  const { token, tokenHash } = createInviteToken();
  return { token, tokenHash, expiresAt: nextInviteExpiry(now) };
}

export function roleChangeError(input: {
  actorId: string;
  targetId: string;
  targetRole: UserRole;
  nextRole: UserRole | string;
  orgAdminCount: number;
}): string | null {
  if (input.actorId === input.targetId) return "You cannot change your own role.";
  if (isStaff(input.targetRole)) return "Staff accounts are managed by Oline.";
  if (!(ASSIGNABLE_ROLES as string[]).includes(input.nextRole)) {
    return "That role cannot be granted inside an organisation.";
  }
  if (
    input.targetRole === "org_admin" &&
    input.nextRole !== "org_admin" &&
    input.orgAdminCount <= 1
  ) {
    return "An organisation needs at least one admin. Promote someone else first.";
  }
  return null;
}

export function removeMemberError(input: {
  actorId: string;
  targetId: string;
  targetRole: UserRole;
  orgAdminCount: number;
}): string | null {
  if (input.actorId === input.targetId) return "You cannot remove yourself.";
  if (isStaff(input.targetRole)) return "Staff accounts are managed by Oline.";
  if (input.targetRole === "org_admin" && input.orgAdminCount <= 1) {
    return "An organisation needs at least one admin. Promote someone else first.";
  }
  return null;
}

import type { UserRole } from "@/lib/auth/types";

export const STAFF_ROLES: UserRole[] = ["super_admin", "oline_analyst"];

/** Roles an organisation admin may assign from the team screen. */
export const ASSIGNABLE_ROLES: UserRole[] = ["org_admin", "analyst", "field", "viewer"];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Oline super admin",
  oline_analyst: "Oline analyst",
  org_admin: "Organisation admin",
  analyst: "Analyst",
  field: "Field",
  viewer: "Viewer",
};

export function isStaff(role: UserRole | null | undefined): boolean {
  return Boolean(role && STAFF_ROLES.includes(role));
}

export function canManageTeam(role: UserRole | null | undefined): boolean {
  return role === "org_admin" || isStaff(role);
}

export function canManageOrganisation(role: UserRole | null | undefined): boolean {
  return role === "org_admin" || isStaff(role);
}

export function canVerifyAlerts(role: UserRole | null | undefined): boolean {
  return role === "analyst" || role === "field" || canManageTeam(role);
}

export function isAssignableRole(role: string): role is UserRole {
  return (ASSIGNABLE_ROLES as string[]).includes(role);
}

/** Where a signed-in user belongs, based on role and organisation status. */
export function landingPathFor(input: {
  role: UserRole | null;
  orgStatus: "pending" | "active" | "suspended" | null;
}): string {
  if (isStaff(input.role)) return "/admin";
  if (input.orgStatus === "active") return "/app/map";
  return "/pending";
}

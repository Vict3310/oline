import { SiteHeaderClient } from "@/components/site-header-client";
import { canManageOrganisation, canManageTeam, isStaff, ROLE_LABELS } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";

/** Public header that reflects the current session instead of a static login CTA. */
export async function SiteHeader() {
  const context = await getSessionContext();
  const role = context?.profile?.role ?? null;
  const staff = isStaff(role);
  const active = context?.organisation?.status === "active";

  return (
    <SiteHeaderClient
      user={
        context
          ? {
              name: context.profile?.full_name ?? null,
              email: context.user.email,
              roleLabel: role ? ROLE_LABELS[role] : "Signed in",
              dashboardHref: staff ? "/admin" : active ? "/app" : "/pending",
              canSettings: !staff && canManageOrganisation(role),
              canTeam: !staff && canManageTeam(role),
              isStaff: staff,
            }
          : null
      }
    />
  );
}

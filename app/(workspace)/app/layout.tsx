import { AppSidebar } from "@/components/app/app-sidebar";
import { ROLE_LABELS, canManageOrganisation, canManageTeam, isStaff } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AppSectionLayout({ children }: { children: React.ReactNode }) {
  const context = await getSessionContext();
  const role = context?.profile?.role ?? "viewer";

  return (
    <div className="app-shell">
      <AppSidebar
        orgName={context?.organisation?.name ?? "Workspace"}
        roleLabel={isStaff(role) ? "Oline staff" : ROLE_LABELS[role]}
        canManageSettings={canManageOrganisation(role)}
        canManageTeam={canManageTeam(role)}
      />
      <div className="app-shell-content">{children}</div>
    </div>
  );
}

import Link from "next/link";
import { UserMenu, type UserMenuLink } from "@/components/ui/user-menu";
import { canManageOrganisation, isStaff, ROLE_LABELS } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";

export async function WorkspaceBar() {
  const context = await getSessionContext();
  const role = context?.profile?.role ?? null;
  const staff = isStaff(role);
  const organisation = context?.organisation ?? null;

  const links: UserMenuLink[] = [
    { href: staff ? "/admin" : "/app", label: staff ? "Staff console" : "Dashboard" },
    ...(!staff ? [{ href: "/app/profile", label: "Profile" }] : []),
    ...(canManageOrganisation(role) && !staff
      ? [{ href: "/app/team", label: "Team" }, { href: "/app/settings", label: "Settings" }]
      : []),
    ...(staff ? [{ href: "/app", label: "Customer workspace" }] : []),
    { href: "/", label: "Public site" },
  ];

  return (
    <header className="workspace-bar">
      <div className="container">
        <div className="workspace-id">
          <Link href="/" className="logo" aria-label="Oline Industries — home">
            <b>OLINE</b>
            <i>/</i>
            <b className="logo-tail">INDUSTRIES</b>
          </Link>
          {organisation ? (
            <span className="workspace-org">{organisation.name}</span>
          ) : staff ? (
            <span className="workspace-org">Oline staff</span>
          ) : null}
        </div>

        <div className="workspace-actions">
          {context ? (
            <>
              {role ? (
                <span
                  className={`status-pill ${staff ? "staff" : organisation?.status ?? "pending"}`}
                >
                  {ROLE_LABELS[role]}
                </span>
              ) : null}
              <UserMenu
                name={context.profile?.full_name ?? null}
                email={context.user.email}
                roleLabel={role ? ROLE_LABELS[role] : "Signed in"}
                links={links}
              />
            </>
          ) : (
            <Link href="/login" className="header-login">
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

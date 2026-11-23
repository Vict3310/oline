"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = {
  href: string;
  label: string;
  short: string;
  settingsOnly?: boolean;
  teamOnly?: boolean;
  /** Utility destinations live in the account menu on phones. */
  secondary?: boolean;
};

const LINKS: NavLink[] = [
  { href: "/app", label: "Overview", short: "Home" },
  { href: "/app/map", label: "Live map", short: "Map" },
  { href: "/app/alerts", label: "Alerts", short: "Alerts" },
  { href: "/app/watch-areas", label: "Watch areas", short: "Areas" },
  { href: "/app/reports", label: "Reports", short: "Reports" },
  { href: "/app/team", label: "Team", short: "Team", teamOnly: true, secondary: true },
  { href: "/app/settings", label: "Settings", short: "Settings", settingsOnly: true },
  { href: "/app/profile", label: "Profile", short: "Profile", secondary: true },
];

export function AppSidebar({
  orgName,
  roleLabel,
  canManageSettings,
  canManageTeam,
}: {
  orgName: string;
  roleLabel: string;
  canManageSettings: boolean;
  canManageTeam: boolean;
}) {
  const pathname = usePathname();
  const links = LINKS.filter(
    (link) => (!link.settingsOnly || canManageSettings) && (!link.teamOnly || canManageTeam),
  );

  return (
    <aside className="app-sidebar">
      <div className="app-sidebar-id">
        <span className="eyebrow" style={{ color: "#6d727b" }}>
          Workspace
        </span>
        <strong>{orgName}</strong>
      </div>

      <nav className="app-nav" aria-label="Workspace">
        <span className="nav-group">Monitor</span>
        {links.map((link) => {
          const active = link.href === "/app" ? pathname === "/app" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={[active ? "active" : "", link.secondary ? "nav-secondary" : ""]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="nav-label-full">{link.label}</span>
              <span className="nav-label-short">{link.short}</span>
            </Link>
          );
        })}
      </nav>

      <div className="app-sidebar-foot">
        <span className="status-pill staff" style={{ marginBottom: 10 }}>
          {roleLabel}
        </span>
        <p className="empty-note">Unverified alerts are AI flags, not confirmed incidents.</p>
      </div>
    </aside>
  );
}

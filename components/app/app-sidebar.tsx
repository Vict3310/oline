"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview", short: "Home", settingsOnly: false },
  { href: "/app/map", label: "Live map", short: "Map", settingsOnly: false },
  { href: "/app/alerts", label: "Alerts", short: "Alerts", settingsOnly: false },
  { href: "/app/watch-areas", label: "Watch areas", short: "Areas", settingsOnly: false },
  { href: "/app/reports", label: "Reports", short: "Reports", settingsOnly: false },
  { href: "/app/settings", label: "Settings", short: "Settings", settingsOnly: true },
];

export function AppSidebar({
  orgName,
  roleLabel,
  canManageSettings,
}: {
  orgName: string;
  roleLabel: string;
  canManageSettings: boolean;
}) {
  const pathname = usePathname();
  const links = LINKS.filter((link) => !link.settingsOnly || canManageSettings);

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
            <Link key={link.href} href={link.href} className={active ? "active" : undefined}>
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

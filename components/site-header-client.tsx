"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { UserMenu, type UserMenuLink } from "@/components/ui/user-menu";
import { signOutAction } from "@/lib/auth/actions";
import { NAV_LINKS } from "@/lib/content";
import { cn } from "@/lib/utils";

export type HeaderUser = {
  name: string | null;
  email: string | null;
  roleLabel: string;
  dashboardHref: string;
  canSettings: boolean;
  canTeam: boolean;
  isStaff: boolean;
};

export function SiteHeaderClient({ user }: { user: HeaderUser | null }) {
  const pathname = usePathname();
  const onPaper = pathname !== "/";
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 28);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstLinkRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      toggleRef.current?.focus();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const accountLinks: UserMenuLink[] = user
    ? [
        { href: user.dashboardHref, label: user.isStaff ? "Staff console" : "Dashboard" },
        ...(user.canTeam ? [{ href: "/app/team", label: "Team" }] : []),
        ...(user.canSettings ? [{ href: "/app/settings", label: "Settings" }] : []),
        ...(!user.isStaff ? [{ href: "/app/profile", label: "Profile" }] : []),
        ...(user.isStaff ? [{ href: "/app", label: "Customer workspace" }] : []),
        { href: "/", label: "Public site" },
      ]
    : [];

  return (
    <>
      <header
        className={cn(
          "site-header",
          onPaper && "on-paper",
          (scrolled || menuOpen) && "is-scrolled",
          menuOpen && "is-menu-open",
        )}
      >
        <Link href="/" className="logo" aria-label="Oline Industries — home">
          <b>OLINE</b>
          <i>/</i>
          <b className="logo-tail">INDUSTRIES</b>
        </Link>

        <nav className="nav" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          {user ? (
            <>
              <Link href={user.dashboardHref} className="header-cta header-cta-dashboard">
                Dashboard ↗
              </Link>
              <UserMenu
                name={user.name}
                email={user.email}
                roleLabel={user.roleLabel}
                links={accountLinks}
              />
            </>
          ) : (
            <>
              <Link href="/login" className="header-login">
                Log in
              </Link>
              <Link href="/signup" className="header-signup">
                Sign up
              </Link>
              <Link href="/demo" className="header-cta">
                Request a demo ↗
              </Link>
            </>
          )}

          <button
            ref={toggleRef}
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <span className={cn("menu-toggle-bars", menuOpen && "is-open")} aria-hidden="true" />
          </button>
        </div>
      </header>

      {menuOpen ? (
        <div className="site-menu" id="site-menu" role="dialog" aria-label="Site menu">
          <div className="container site-menu-inner">
            <nav className="site-menu-nav" aria-label="Mobile">
              {NAV_LINKS.map((link, index) => (
                <Link
                  key={link.href}
                  href={link.href}
                  ref={index === 0 ? firstLinkRef : undefined}
                  aria-current={pathname === link.href ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                  <span aria-hidden="true">↗</span>
                </Link>
              ))}
              <Link href="/demo" onClick={() => setMenuOpen(false)}>
                Request a demo
                <span aria-hidden="true">↗</span>
              </Link>
            </nav>

            <div className="site-menu-account">
              {user ? (
                <>
                  <p className="site-menu-id">
                    <strong>{user.name ?? user.email ?? "Signed in"}</strong>
                    {user.email ? <span>{user.email}</span> : null}
                    <span className="site-menu-role">{user.roleLabel}</span>
                  </p>
                  <Link className="btn btn-primary" href={user.dashboardHref} onClick={() => setMenuOpen(false)}>
                    Go to dashboard
                  </Link>
                  {user.canTeam ? (
                    <Link className="btn" href="/app/team" onClick={() => setMenuOpen(false)}>
                      Team
                    </Link>
                  ) : null}
                  {user.canSettings ? (
                    <Link className="btn" href="/app/settings" onClick={() => setMenuOpen(false)}>
                      Settings
                    </Link>
                  ) : null}
                  {!user.isStaff ? (
                    <Link className="btn" href="/app/profile" onClick={() => setMenuOpen(false)}>
                      Profile
                    </Link>
                  ) : null}
                  {user.isStaff ? (
                    <Link className="btn" href="/app" onClick={() => setMenuOpen(false)}>
                      Customer workspace
                    </Link>
                  ) : null}
                  <form action={signOutAction}>
                    <button className="btn" type="submit">
                      Sign out
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <p className="site-menu-id">
                    <strong>Already watching a corridor?</strong>
                    <span>Sign in to review alerts, or create an organisation account.</span>
                  </p>
                  <Link className="btn btn-primary" href="/login" onClick={() => setMenuOpen(false)}>
                    Log in
                  </Link>
                  <Link className="btn" href="/signup" onClick={() => setMenuOpen(false)}>
                    Create an account
                  </Link>
                  <Link className="btn btn-ghost" href="/demo" onClick={() => setMenuOpen(false)}>
                    Request a demo
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

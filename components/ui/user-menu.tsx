"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOutAction } from "@/lib/auth/actions";

export type UserMenuLink = { href: string; label: string };

type Props = {
  name: string | null;
  email: string | null;
  roleLabel: string;
  links: UserMenuLink[];
};

function initialsFor(name: string | null, email: string | null): string {
  const clean = name?.trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = parts[0]?.charAt(0) ?? "";
      const last = parts[parts.length - 1]?.charAt(0) ?? "";
      return `${first}${last}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }
  return (email?.trim().charAt(0) ?? "?").toUpperCase();
}

/** Account menu shared by the public header and the workspace bar. */
export function UserMenu({ name, email, roleLabel, links }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const label = name?.trim() || email || "Your account";
  const firstName = name?.trim().split(/\s+/)[0] ?? null;

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="user-menu-trigger"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="user-avatar" aria-hidden="true">
          {initialsFor(name, email)}
        </span>
        {firstName ? <span className="user-menu-name">{firstName}</span> : null}
        <span className={`user-menu-chevron${open ? " is-open" : ""}`} aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div className="user-menu-panel" id={menuId}>
          <div className="user-menu-id">
            <strong>{label}</strong>
            {email && email !== label ? <span className="user-menu-email">{email}</span> : null}
            <span className="user-menu-role">{roleLabel}</span>
          </div>

          <nav className="user-menu-links" aria-label="Account">
            {links.map((link) => (
              <Link key={`${link.href}-${link.label}`} href={link.href} onClick={() => setOpen(false)}>
                {link.label}
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </nav>

          <form className="user-menu-signout" action={signOutAction}>
            <button type="submit">Sign out</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

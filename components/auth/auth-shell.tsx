import Link from "next/link";
import type { ReactNode } from "react";

type Props = {
  eyebrow: string;
  title: string;
  copy: string;
  children: ReactNode;
};

export function AuthShell({ eyebrow, title, copy, children }: Props) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="auth-aside-media" aria-hidden="true">
          <img src="/media/hero-delta.webp" alt="" />
        </div>
        <Link href="/" className="logo" aria-label="Oline Industries — home">
          <b>OLINE</b>
          <i>/</i>
          <b>INDUSTRIES</b>
        </Link>
        <p className="eyebrow" style={{ color: "var(--acid)", margin: 0 }}>
          {eyebrow}
        </p>
        <h1 className="display">{title}</h1>
        <p>{copy}</p>
        <p className="auth-aside-note">
          Unverified alerts are AI flags, not confirmed incidents.
          <br />
          Oline Industries · Lagos / Abuja
        </p>
      </aside>
      <section className="auth-panel">
        <div className="auth-card">{children}</div>
      </section>
    </div>
  );
}

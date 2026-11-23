import type { Metadata } from "next";
import Link from "next/link";
import { PasswordForm } from "@/components/profile/password-form";
import { ProfileForm } from "@/components/profile/profile-form";
import { ROLE_LABELS, canManageTeam } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Profile",
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  const { user, profile, organisation } = await requireWorkspace("/app/profile");

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Profile</span>
            <h1 className="display">Your profile</h1>
          </div>
          <span className={`status-pill ${organisation.status}`}>{organisation.status}</span>
        </div>

        <div className="workspace-grid">
          <div style={{ display: "grid", gap: 26 }}>
            <section className="panel">
              <h2>Your details</h2>
              <p className="panel-sub">
                This name appears on alert timelines and audit entries, and the phone number is used
                for verification and notifications.
              </p>
              <ProfileForm fullName={profile.full_name ?? ""} phone={profile.phone ?? ""} />
            </section>

            <section className="panel">
              <h2>Password</h2>
              <p className="panel-sub">
                Change the password for this account. Forgot it instead? Sign out and use{" "}
                <Link href="/forgot-password" style={{ borderBottom: "1px solid currentColor" }}>
                  reset your password
                </Link>
                .
              </p>
              <PasswordForm />
            </section>
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <section className="panel">
              <h2>Account</h2>
              <ul className="app-list">
                <li>
                  <span>Email</span>
                  <span>{user.email ?? "—"}</span>
                </li>
                <li>
                  <span>Organisation</span>
                  <span>{organisation.name}</span>
                </li>
                <li>
                  <span>Role</span>
                  <span>{ROLE_LABELS[profile.role]}</span>
                </li>
                <li>
                  <span>Phone</span>
                  <span>{profile.phone ?? "Not set"}</span>
                </li>
              </ul>
              <p className="empty-note" style={{ marginTop: 18 }}>
                Your email and role are managed by your organisation admin
                {canManageTeam(profile.role) ? (
                  <>
                    {" "}
                    —{" "}
                    <Link href="/app/team" style={{ borderBottom: "1px solid currentColor" }}>
                      manage the team
                    </Link>
                  </>
                ) : null}
                .
              </p>
            </section>

            <section className="panel">
              <h2>Two-factor authentication</h2>
              <p className="panel-sub">
                Not available yet. Oline has not enabled TOTP enrolment, so no one should assume this
                account has a second factor.
              </p>
              <p className="empty-note">
                Use a unique password and tell your admin immediately if you lose access.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

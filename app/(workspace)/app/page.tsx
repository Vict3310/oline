import type { Metadata } from "next";
import Link from "next/link";
import { InvitePanel } from "@/components/app/invite-panel";
import { canManageTeam, ROLE_LABELS, isStaff } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Workspace",
  robots: { index: false, follow: false },
};

type PendingInvite = { id: string; email: string; role: string; expires_at: string };

export default async function WorkspaceHomePage() {
  const { user, profile, organisation } = await requireWorkspace("/app");
  const supabase = await createServerSupabase();

  let invites: PendingInvite[] = [];
  if (supabase && canManageTeam(profile.role)) {
    const { data } = await supabase
      .from("invites")
      .select("id, email, role, expires_at")
      .eq("org_id", organisation.id)
      .is("accepted_at", null)
      .gte("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(10);
    invites = (data as PendingInvite[] | null) ?? [];
  }

  const firstName = profile.full_name?.trim().split(/\s+/)[0] ?? "there";

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Overview</span>
            <h1 className="display">Good to have you, {firstName}.</h1>
          </div>
          <span className={`status-pill ${organisation.status}`}>{organisation.status}</span>
        </div>

        <div className="stat-row" style={{ marginBottom: 34 }}>
          <div className="stat-cell">
            <strong style={{ textTransform: "capitalize" }}>{organisation.plan}</strong>
            <span>Plan</span>
          </div>
          <div className="stat-cell">
            <strong>{Number(organisation.km_quota).toLocaleString("en-NG")}</strong>
            <span>Monitored km quota</span>
          </div>
          <div className="stat-cell">
            <strong>{ROLE_LABELS[profile.role]}</strong>
            <span>Your role</span>
          </div>
        </div>

        <div className="workspace-grid">
          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Your access</h2>
              <p className="panel-sub">
                Roles decide what you can do. Anything that changes state is checked again on the
                server, not just hidden in the interface.
              </p>
              <ul className="app-list">
                <li>
                  <span>Organisation</span>
                  <span>{organisation.name}</span>
                </li>
                <li>
                  <span>Signed in as</span>
                  <span>{user.email}</span>
                </li>
                <li>
                  <span>Role</span>
                  <span>{ROLE_LABELS[profile.role]}</span>
                </li>
                <li>
                  <span>Can verify alerts</span>
                  <span>
                    {["org_admin", "analyst", "field"].includes(profile.role) || isStaff(profile.role)
                      ? "Yes"
                      : "No — read only"}
                  </span>
                </li>
                <li>
                  <span>Can invite the team</span>
                  <span>{canManageTeam(profile.role) ? "Yes" : "No"}</span>
                </li>
              </ul>
            </div>

            <div className="panel">
              <h2>What is live today</h2>
              <p className="panel-sub">
                Organisation, roles, invites, the alerts map, verification, watch areas, reports,
                notification rules and the customer API are working.
              </p>
              <ul className="app-list">
                <li>
                  <span>Organisation and status</span>
                  <span>Live</span>
                </li>
                <li>
                  <span>Team invites and roles</span>
                  <span>Live</span>
                </li>
                <li>
                  <span>Alerts list, verification and field photos</span>
                  <span>Live</span>
                </li>
                <li>
                  <span>Weekly PDF reports</span>
                  <span>Live</span>
                </li>
                <li>
                  <span>Notification rules, API keys and webhooks</span>
                  <span>Live</span>
                </li>
              </ul>
              <p className="empty-note" style={{ marginTop: 18 }}>
                Unverified alerts are AI flags, not confirmed incidents. Nothing on this platform
                should be treated as confirmation without a person verifying it.
              </p>
            </div>
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            {canManageTeam(profile.role) ? (
              <InvitePanel invites={invites} />
            ) : (
              <div className="panel">
                <h2>Team access</h2>
                <p className="panel-sub">
                  Your organisation admin manages invites and roles. Ask them if you need access to
                  another area or a different role.
                </p>
                <p className="empty-note">
                  Need to change something? Email{" "}
                  <a href="mailto:hello@olineindustries.ng" style={{ borderBottom: "1px solid currentColor" }}>
                    hello@olineindustries.ng
                  </a>
                  .
                </p>
              </div>
            )}

            <div className="panel">
              <h2>Responsible use</h2>
              <p className="panel-sub">
                Every alert is reviewed by an Oline analyst before release, and field verification
                closes the loop.
              </p>
              <Link href="/responsible-use" className="btn">
                Read the policy
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

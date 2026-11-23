import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InvitePanel } from "@/components/team/invite-panel";
import { MemberTable } from "@/components/team/member-table";
import { PendingInvites } from "@/components/team/pending-invites";
import { ROLE_LABELS, canManageTeam } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { loadTeam } from "@/lib/team/load";

export const metadata: Metadata = {
  title: "Team",
  robots: { index: false, follow: false },
};

export default async function TeamPage() {
  const { user, profile, organisation } = await requireWorkspace("/app/team");
  if (!canManageTeam(profile.role)) redirect("/app");

  const { members, invites } = await loadTeam(organisation.id);
  const admins = members.filter((member) => member.role === "org_admin").length;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Team</span>
            <h1 className="display">Team</h1>
          </div>
          <span className="status-pill active">
            {members.length} {members.length === 1 ? "member" : "members"} · {invites.length} pending
          </span>
        </div>

        <div className="settings-stack">
          <section className="panel">
            <h2>Members</h2>
            <p className="panel-sub">
              Roles decide what each person can do: analysts and field users verify alerts, viewers
              read only, and admins manage the team and settings. You cannot change your own role, and
              an organisation always keeps at least one admin.
            </p>
            <MemberTable members={members} currentUserId={user.id} orgAdminCount={admins} />
          </section>

          <section className="panel">
            <h2>Invite a member</h2>
            <p className="panel-sub">
              Invites expire after seven days and are single use. Field and analyst roles can verify
              alerts; only admins change roles or notification rules.
            </p>
            <InvitePanel />
          </section>

          <section className="panel">
            <h2>Pending invites</h2>
            <p className="panel-sub">
              Resending issues a new link and extends the invite by seven days. Revoking cancels the
              link immediately.
            </p>
            <PendingInvites invites={invites} />
          </section>

          <p className="empty-note">
            Signed in as {profile.full_name ?? user.email} ({ROLE_LABELS[profile.role]}). Team changes
            are written to the audit log.
          </p>
        </div>
      </div>
    </div>
  );
}

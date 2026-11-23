import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ApiKeys } from "@/components/settings/api-keys";
import { NotificationRules } from "@/components/settings/notification-rules";
import { OrgProfileForm } from "@/components/settings/org-profile-form";
import { Webhooks } from "@/components/settings/webhooks";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { loadSettings } from "@/lib/settings/load";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const { profile, organisation } = await requireWorkspace("/app/settings");
  if (!canManageOrganisation(profile.role)) redirect("/app");

  const settings = await loadSettings(organisation.id);

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Settings</span>
            <h1 className="display">Settings</h1>
          </div>
          <span className="status-pill staff">{profile.role.replace("_", " ")}</span>
        </div>

        <div className="settings-stack">
          <section className="panel">
            <h2>Organisation profile</h2>
            <p className="panel-sub">The name and country shown on your workspace, reports and alerts.</p>
            <OrgProfileForm name={organisation.name} country={organisation.country} />
          </section>

          <section className="panel">
            <h2>Notification rules</h2>
            <p className="panel-sub">
              Choose when each alert reaches your team. Quiet hours hold non-critical alerts; critical
              alerts are always delivered. &ldquo;Send test&rdquo; uses this rule&apos;s channels and
              recipients.
            </p>
            <NotificationRules rules={settings.rules} members={settings.members} />
          </section>

          <section className="panel">
            <h2>API keys</h2>
            <p className="panel-sub">
              Read-only keys for <code>/api/v1/alerts</code> and <code>/api/v1/watch-areas</code>. Send
              one as <code>Authorization: Bearer …</code>. A key only sees this organisation&apos;s
              released alerts, is rate-limited to 120 requests a minute, stored hashed and revocable.
            </p>
            <ApiKeys keys={settings.keys} />
          </section>

          <section className="panel">
            <h2>Webhooks</h2>
            <p className="panel-sub">
              Released alerts are POSTed as JSON signed with HMAC-SHA256 in <code>X-Oline-Signature</code>.
              Use the test button to confirm your endpoint is reachable and verifies the signature.
            </p>
            <Webhooks webhooks={settings.webhooks} />
          </section>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { InviteAcceptForm } from "@/components/auth/invite-accept-form";
import { SetupNotice } from "@/components/auth/setup-notice";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { hashInviteToken } from "@/lib/auth/tokens";
import type { UserRole } from "@/lib/auth/types";
import { getServiceClient } from "@/lib/supabase/service";
import { supabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Accept invite",
  robots: { index: false, follow: false },
};

type InviteRow = {
  org_id: string;
  email: string;
  role: UserRole;
  expires_at: string;
  accepted_at: string | null;
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = supabaseConfigured() ? getServiceClient() : null;

  if (!admin) {
    return (
      <AuthShell
        eyebrow="Invitation"
        title="Your invite is waiting on setup."
        copy="This environment is not connected to Supabase yet, so invite links cannot be checked."
      >
        <SetupNotice />
        <p className="auth-switch">
          <Link href="/login">Back to sign in</Link>
        </p>
      </AuthShell>
    );
  }

  const { data: invite } = await admin
    .from("invites")
    .select("org_id, email, role, expires_at, accepted_at")
    .eq("token_hash", hashInviteToken(token))
    .maybeSingle<InviteRow>();

  const expired = invite ? new Date(invite.expires_at).getTime() < Date.now() : false;

  if (!invite || invite.accepted_at || expired) {
    return (
      <AuthShell
        eyebrow="Invitation"
        title="This invite is no longer valid."
        copy="Invite links expire after seven days and can only be used once. Ask your organisation admin to send a new one."
      >
        <p className="auth-error" role="alert">
          {invite?.accepted_at
            ? "This invite has already been accepted. Sign in with the account you created."
            : "The link is expired or was not recognised."}
        </p>
        <p className="auth-switch">
          <Link href="/login">Sign in</Link>
          {invite?.accepted_at ? " or ask your admin to resend." : " or ask your admin for a new invite."}
        </p>
      </AuthShell>
    );
  }

  const { data: organisation } = await admin
    .from("organisations")
    .select("name")
    .eq("id", invite.org_id)
    .maybeSingle<{ name: string }>();

  return (
    <AuthShell
      eyebrow="Invitation"
      title="One password, then you are in."
      copy="Your organisation admin has already set your role. You can change your details later from your profile."
    >
      <InviteAcceptForm
        token={token}
        email={invite.email}
        organisation={organisation?.name ?? "your organisation"}
        roleLabel={ROLE_LABELS[invite.role] ?? invite.role}
      />
    </AuthShell>
  );
}

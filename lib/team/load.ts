import type { UserRole } from "@/lib/auth/types";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";

export type TeamMember = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: UserRole;
  joinedAt: string;
  lastSignInAt: string | null;
};

export type TeamInvite = {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: string;
  createdAt: string;
  expired: boolean;
};

export type TeamData = {
  members: TeamMember[];
  invites: TeamInvite[];
  emailsAvailable: boolean;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
};

type InviteRow = {
  id: string;
  email: string;
  role: UserRole;
  expires_at: string;
  created_at: string;
};

/**
 * Members and pending invites for one organisation. Profiles are read under RLS
 * (an org admin may see their own organisation); emails and last sign-in only
 * exist in the Auth schema, so those come from the service role when configured.
 */
export async function loadTeam(orgId: string): Promise<TeamData> {
  const supabase = await createServerSupabase();
  if (!supabase) return { members: [], invites: [], emailsAvailable: false };

  const [membersResult, invitesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, role, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true }),
    supabase
      .from("invites")
      .select("id, email, role, expires_at, created_at")
      .eq("org_id", orgId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  if (membersResult.error) console.error("[oline] team members", membersResult.error);
  if (invitesResult.error) console.error("[oline] team invites", invitesResult.error);

  const profiles = (membersResult.data as ProfileRow[] | null) ?? [];
  const inviteRows = (invitesResult.data as InviteRow[] | null) ?? [];

  const identities = new Map<string, { email: string | null; lastSignInAt: string | null }>();
  const service = getServiceClient();
  if (service) {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) console.error("[oline] team identities", error);
    for (const user of data?.users ?? []) {
      identities.set(user.id, {
        email: user.email ?? null,
        lastSignInAt: user.last_sign_in_at ?? null,
      });
    }
  }

  const now = Date.now();

  return {
    members: profiles.map((profile) => ({
      id: profile.id,
      name: profile.full_name,
      email: identities.get(profile.id)?.email ?? null,
      phone: profile.phone,
      role: profile.role,
      joinedAt: profile.created_at,
      lastSignInAt: identities.get(profile.id)?.lastSignInAt ?? null,
    })),
    invites: inviteRows.map((invite) => ({
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expires_at,
      createdAt: invite.created_at,
      expired: new Date(invite.expires_at).getTime() < now,
    })),
    emailsAvailable: Boolean(service),
  };
}

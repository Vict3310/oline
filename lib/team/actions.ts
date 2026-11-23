"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageTeam } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import type { OrganisationRow, ProfileRow, UserRole } from "@/lib/auth/types";
import { SITE } from "@/lib/content";
import { sendEmail } from "@/lib/notify";
import { createInviteRenewal, removeMemberError, roleChangeError } from "@/lib/team/rules";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";

export type TeamState = {
  status: "success" | "error";
  message: string;
  inviteLink?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const roleSchema = z.enum(["org_admin", "analyst", "field", "viewer"]);

function failure(message: string): TeamState {
  return { status: "error", message };
}

type AdminOutcome =
  | { ok: true; profile: ProfileRow; organisation: OrganisationRow }
  | { ok: false; state: TeamState };

async function teamAdmin(): Promise<AdminOutcome> {
  const context = await getSessionContext();
  if (!context?.profile || !context.organisation) {
    return { ok: false, state: failure("Your session ended. Sign in again.") };
  }
  if (!canManageTeam(context.profile.role)) {
    return { ok: false, state: failure("Only an organisation admin can manage the team.") };
  }
  return { ok: true, profile: context.profile, organisation: context.organisation };
}

async function audit(
  action: string,
  entityId: string | null,
  metadata: Record<string, unknown>,
  orgId: string,
  actorId: string,
) {
  const supabase = await createServerSupabase();
  if (!supabase) return;
  await supabase.from("audit_log").insert({
    actor_id: actorId,
    org_id: orgId,
    action,
    entity: "profile",
    entity_id: entityId,
    metadata,
  });
}

async function orgAdminCount(orgId: string): Promise<number> {
  const supabase = await createServerSupabase();
  if (!supabase) return 0;
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("org_id", orgId)
    .eq("role", "org_admin");
  return count ?? 0;
}

/* ------------------------------------------------------------------ */
/* Roles and membership                                                */
/* ------------------------------------------------------------------ */

const roleInputSchema = z.object({
  memberId: z.string().regex(UUID, "That member could not be identified."),
  role: roleSchema,
});

export async function updateMemberRoleAction(formData: FormData): Promise<TeamState> {
  const parsed = roleInputSchema.safeParse({
    memberId: formData.get("memberId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the role.");

  const auth = await teamAdmin();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: target } = await supabase
    .from("profiles")
    .select("id, role, org_id, full_name")
    .eq("id", parsed.data.memberId)
    .maybeSingle<{ id: string; role: UserRole; org_id: string | null; full_name: string | null }>();

  if (!target || target.org_id !== auth.organisation.id) {
    return failure("That member is not in this organisation.");
  }

  const admins = await orgAdminCount(auth.organisation.id);
  const guard = roleChangeError({
    actorId: auth.profile.id,
    targetId: target.id,
    targetRole: target.role,
    nextRole: parsed.data.role,
    orgAdminCount: admins,
  });
  if (guard) return failure(guard);

  const { error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", target.id)
    .eq("org_id", auth.organisation.id);

  if (error) return failure(error.message);

  await audit(
    "team.member_role_changed",
    target.id,
    { from: target.role, to: parsed.data.role, member: target.full_name },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/team");
  return {
    status: "success",
    message: `${target.full_name ?? "Member"} is now ${parsed.data.role.replace("_", " ")}.`,
  };
}

const memberInputSchema = z.object({
  memberId: z.string().regex(UUID, "That member could not be identified."),
});

export async function removeMemberAction(formData: FormData): Promise<TeamState> {
  const parsed = memberInputSchema.safeParse({ memberId: formData.get("memberId") });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the member.");

  const auth = await teamAdmin();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: target } = await supabase
    .from("profiles")
    .select("id, role, org_id, full_name")
    .eq("id", parsed.data.memberId)
    .maybeSingle<{ id: string; role: UserRole; org_id: string | null; full_name: string | null }>();

  if (!target || target.org_id !== auth.organisation.id) {
    return failure("That member is not in this organisation.");
  }

  const admins = await orgAdminCount(auth.organisation.id);
  const guard = removeMemberError({
    actorId: auth.profile.id,
    targetId: target.id,
    targetRole: target.role,
    orgAdminCount: admins,
  });
  if (guard) return failure(guard);

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured, so members cannot be removed here.");

  // Deleting the auth user cascades to the profile, so the account cannot sign
  // back in and reappear in the workspace.
  const { error } = await service.auth.admin.deleteUser(target.id);
  if (error) return failure(error.message);

  await audit(
    "team.member_removed",
    target.id,
    { member: target.full_name, role: target.role },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/team");
  return { status: "success", message: `${target.full_name ?? "Member"} was removed.` };
}

/* ------------------------------------------------------------------ */
/* Invites                                                             */
/* ------------------------------------------------------------------ */

const inviteInputSchema = z.object({
  inviteId: z.string().regex(UUID, "That invite could not be identified."),
});

export async function resendInviteAction(formData: FormData): Promise<TeamState> {
  const parsed = inviteInputSchema.safeParse({ inviteId: formData.get("inviteId") });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the invite.");

  const auth = await teamAdmin();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: invite } = await supabase
    .from("invites")
    .select("id, email, role")
    .eq("id", parsed.data.inviteId)
    .eq("org_id", auth.organisation.id)
    .is("accepted_at", null)
    .maybeSingle<{ id: string; email: string; role: UserRole }>();

  if (!invite) return failure("That invite is no longer pending.");

  const renewal = createInviteRenewal();
  const { error } = await supabase
    .from("invites")
    .update({ token_hash: renewal.tokenHash, expires_at: renewal.expiresAt })
    .eq("id", invite.id)
    .eq("org_id", auth.organisation.id);

  if (error) return failure(error.message);

  const inviteLink = `${SITE.url}/invite/${renewal.token}`;
  const sent = await sendEmail({
    to: invite.email,
    subject: `You are invited to ${auth.organisation.name} on Oline`,
    text: [
      `You have been invited to join ${auth.organisation.name} on Oline Industries.`,
      "",
      `Set your password here: ${inviteLink}`,
      "",
      "This link expires in 7 days. If you were not expecting it, ignore this email.",
    ].join("\n"),
  });

  await audit(
    "team.invite_resent",
    invite.id,
    { email: invite.email, role: invite.role, emailed: sent },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/team");

  if (!process.env.RESEND_API_KEY) {
    return {
      status: "success",
      message: "Invite renewed. Email delivery is not configured yet, so share this link directly:",
      inviteLink,
    };
  }

  return {
    status: "success",
    message: sent
      ? `Invite resent to ${invite.email}.`
      : "The invite email could not be sent. Share this link directly:",
    inviteLink,
  };
}

export async function revokeInviteAction(formData: FormData): Promise<TeamState> {
  const parsed = inviteInputSchema.safeParse({ inviteId: formData.get("inviteId") });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the invite.");

  const auth = await teamAdmin();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: removed, error } = await supabase
    .from("invites")
    .delete()
    .eq("id", parsed.data.inviteId)
    .eq("org_id", auth.organisation.id)
    .select("id, email")
    .maybeSingle<{ id: string; email: string }>();

  if (error) return failure(error.message);
  if (!removed) return failure("That invite no longer exists.");

  await audit(
    "team.invite_revoked",
    removed.id,
    { email: removed.email },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/team");
  return { status: "success", message: `Invite for ${removed.email} revoked.` };
}

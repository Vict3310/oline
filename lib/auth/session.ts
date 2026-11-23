import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { isStaff } from "@/lib/auth/roles";
import type { OrganisationRow, ProfileRow, SessionContext } from "@/lib/auth/types";

const PROFILE_COLUMNS = "id, org_id, full_name, phone, role";
const ORG_COLUMNS = "id, name, slug, type, status, plan, km_quota, country, created_at";

export async function getSessionContext(): Promise<SessionContext | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  let organisation: OrganisationRow | null = null;
  if (profile?.org_id) {
    const { data } = await supabase
      .from("organisations")
      .select(ORG_COLUMNS)
      .eq("id", profile.org_id)
      .maybeSingle<OrganisationRow>();
    organisation = data ?? null;
  }

  return { user: { id: user.id, email: user.email ?? null }, profile, organisation };
}

/** Signed-in user, or redirect to sign in preserving the destination. */
export async function requireUser(nextPath: string): Promise<SessionContext> {
  const context = await getSessionContext();
  if (!context) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return context;
}

/** Customer workspace: active organisation and a non-staff role. */
export async function requireWorkspace(nextPath = "/app"): Promise<SessionContext & { profile: ProfileRow; organisation: OrganisationRow }> {
  const context = await requireUser(nextPath);

  if (isStaff(context.profile?.role)) redirect("/admin");
  if (!context.profile) redirect("/pending");
  if (!context.organisation || context.organisation.status !== "active") redirect("/pending");

  return context as SessionContext & { profile: ProfileRow; organisation: OrganisationRow };
}

/** Oline staff console. */
export async function requireStaff(nextPath = "/admin"): Promise<SessionContext & { profile: ProfileRow }> {
  const context = await requireUser(nextPath);
  if (!isStaff(context.profile?.role)) redirect("/app");
  return context as SessionContext & { profile: ProfileRow };
}

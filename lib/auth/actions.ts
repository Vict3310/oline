"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { SITE } from "@/lib/content";
import { rateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/notify";
import { getServiceClient } from "@/lib/supabase/service";
import { createServerSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { isAssignableRole, landingPathFor } from "@/lib/auth/roles";
import { createInviteToken, hashInviteToken } from "@/lib/auth/tokens";
import type { UserRole } from "@/lib/auth/types";
import {
  fieldErrorsFrom,
  forgotPasswordSchema,
  inviteAcceptSchema,
  inviteCreateSchema,
  loginSchema,
  magicLinkSchema,
  resetPasswordSchema,
  signupSchema,
  type AuthActionState,
  type ForgotPasswordInput,
  type InviteAcceptInput,
  type InviteCreateInput,
  type LoginInput,
  type MagicLinkInput,
  type ResetPasswordInput,
  type SignupInput,
} from "@/lib/auth/validation";

const NOT_CONFIGURED: AuthActionState = {
  status: "error",
  message:
    "Supabase is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart the server.",
};

async function requestKey(scope: string) {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for") ?? "local";
  return `${scope}:${forwarded.split(",")[0]?.trim() ?? "local"}`;
}

function tooMany(): AuthActionState {
  return {
    status: "error",
    message: "Too many attempts from this connection. Wait a few minutes and try again.",
  };
}

export async function signUpAction(input: SignupInput): Promise<AuthActionState> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("signup"), 5, 15 * 60 * 1000)) return tooMany();

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${SITE.url}/auth/callback?next=/app`,
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone ?? "",
        org_name: parsed.data.orgName,
        org_type: parsed.data.orgType,
      },
    },
  });

  if (error) return { status: "error", message: error.message };

  if (!data.session) {
    return {
      status: "success",
      message:
        "Organisation created. Confirm your email address, then sign in. We review new organisations within one business day.",
    };
  }

  return {
    status: "success",
    message: "Organisation created. It is now pending review.",
    redirectTo: "/pending",
  };
}

export async function signInAction(input: LoginInput): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("login"), 10, 10 * 60 * 1000)) return tooMany();

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { status: "error", message: "Those details did not match an account." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, org_id")
    .eq("id", data.user.id)
    .maybeSingle<{ role: string; org_id: string | null }>();

  let orgStatus: "pending" | "active" | "suspended" | null = null;
  if (profile?.org_id) {
    const { data: organisation } = await supabase
      .from("organisations")
      .select("status")
      .eq("id", profile.org_id)
      .maybeSingle<{ status: "pending" | "active" | "suspended" }>();
    orgStatus = organisation?.status ?? null;
  }

  return {
    status: "success",
    message: "Signed in.",
    redirectTo: landingPathFor({
      role: (profile?.role as UserRole | null) ?? null,
      orgStatus,
    }),
  };
}

export async function sendMagicLinkAction(input: MagicLinkInput): Promise<AuthActionState> {
  const parsed = magicLinkSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("magic"), 5, 15 * 60 * 1000)) return tooMany();

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${SITE.url}/auth/callback?next=/app`,
      shouldCreateUser: false,
    },
  });

  if (error) {
    return { status: "error", message: "We could not send that link. Check the address and try again." };
  }

  return { status: "success", message: "Check your inbox. The sign-in link expires in one hour." };
}

export async function requestPasswordResetAction(input: ForgotPasswordInput): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("reset"), 5, 15 * 60 * 1000)) return tooMany();

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  // Always report success so the form cannot be used to enumerate accounts.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${SITE.url}/auth/callback?next=/reset-password`,
  });

  return {
    status: "success",
    message: "If that address has an account, a reset link is on its way.",
  };
}

export async function updatePasswordAction(input: ResetPasswordInput): Promise<AuthActionState> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "This reset link has expired. Request a new one from the sign-in page.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: error.message };

  return { status: "success", message: "Password updated.", redirectTo: "/app" };
}

export async function acceptInviteAction(input: InviteAcceptInput): Promise<AuthActionState> {
  const parsed = inviteAcceptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("invite-accept"), 8, 15 * 60 * 1000)) return tooMany();

  const admin = getServiceClient();
  if (!admin) return NOT_CONFIGURED;

  const { data: invite } = await admin
    .from("invites")
    .select("id, org_id, email, role, expires_at, accepted_at")
    .eq("token_hash", hashInviteToken(parsed.data.token))
    .maybeSingle<{
      id: string;
      org_id: string;
      email: string;
      role: string;
      expires_at: string;
      accepted_at: string | null;
    }>();

  if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < Date.now()) {
    return {
      status: "error",
      message: "This invite has expired or has already been used. Ask your organisation admin for a new one.",
    };
  }

  if (!isAssignableRole(invite.role)) {
    return { status: "error", message: "This invite carries a role that cannot be granted. Ask your admin for a new one." };
  }

  const { data: organisation } = await admin
    .from("organisations")
    .select("name, status")
    .eq("id", invite.org_id)
    .maybeSingle<{ name: string; status: "pending" | "active" | "suspended" }>();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: invite.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { invited: true, full_name: parsed.data.fullName },
  });

  if (createError || !created.user) {
    const exists = createError?.message?.toLowerCase().includes("already");
    return {
      status: "error",
      message: exists
        ? "An account already exists for this email. Sign in instead, or ask your admin for a new invite."
        : createError?.message ?? "We could not create your account.",
    };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    org_id: invite.org_id,
    full_name: parsed.data.fullName,
    role: invite.role,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { status: "error", message: "We could not finish setting up your profile. Please try again." };
  }

  await admin.from("invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);

  const supabase = await createServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: invite.email,
    password: parsed.data.password,
  });

  if (signInError) {
    return { status: "success", message: "Account created. Sign in to continue.", redirectTo: "/login" };
  }

  return {
    status: "success",
    message: `Welcome to ${organisation?.name ?? "your organisation"}.`,
    redirectTo: landingPathFor({
      role: invite.role as UserRole,
      orgStatus: organisation?.status ?? null,
    }),
  };
}

export async function createInviteAction(input: InviteCreateInput): Promise<AuthActionState> {
  const parsed = inviteCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  if (!supabaseConfigured()) return NOT_CONFIGURED;
  if (!rateLimit(await requestKey("invite-create"), 20, 60 * 60 * 1000)) return tooMany();

  const context = await getSessionContext();
  if (!context?.profile) {
    return { status: "error", message: "Sign in again to invite your team." };
  }

  const role = context.profile.role;
  if (role !== "org_admin" && role !== "super_admin") {
    return { status: "error", message: "Only an organisation admin can invite team members." };
  }

  if (!context.organisation || context.organisation.status !== "active") {
    return { status: "error", message: "Your organisation must be approved before you can invite the team." };
  }

  if (!isAssignableRole(parsed.data.role)) {
    return { status: "error", message: "That role cannot be granted inside an organisation." };
  }

  const admin = getServiceClient();
  if (!admin) return NOT_CONFIGURED;

  const { data: pending } = await admin
    .from("invites")
    .select("id")
    .eq("org_id", context.organisation.id)
    .eq("email", parsed.data.email)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle<{ id: string }>();

  if (pending) {
    return { status: "error", message: "An invite is already pending for that email." };
  }

  const { token, tokenHash } = createInviteToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await admin.from("invites").insert({
    org_id: context.organisation.id,
    email: parsed.data.email,
    role: parsed.data.role,
    token_hash: tokenHash,
    expires_at: expiresAt,
    invited_by: context.profile.id,
  });

  if (error) {
    return { status: "error", message: "We could not create the invite. Please try again." };
  }

  const inviteLink = `${SITE.url}/invite/${token}`;
  const sent = await sendEmail({
    to: parsed.data.email,
    subject: `You are invited to ${context.organisation.name} on Oline`,
    text: [
      `You have been invited to join ${context.organisation.name} on Oline Industries.`,
      "",
      `Set your password here: ${inviteLink}`,
      "",
      "This link expires in 7 days. If you were not expecting it, ignore this email.",
    ].join("\n"),
  });

  return {
    status: "success",
    message: sent
      ? `Invite sent to ${parsed.data.email}.`
      : "Invite created. Email delivery is not configured yet, so share this link directly:",
    inviteLink,
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createServerSupabase();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

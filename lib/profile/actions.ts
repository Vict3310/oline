"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { passwordSchema } from "@/lib/auth/validation";
import { createServerSupabase } from "@/lib/supabase/server";

export type ProfileState = {
  status: "success" | "error";
  message: string;
};

const detailsSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120, "Please keep this under 120 characters."),
  phone: z.string().trim().max(40, "Please keep this under 40 characters."),
});

const passwordFormSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string().min(1, "Confirm your password.") })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

function failure(message: string): ProfileState {
  return { status: "error", message };
}

async function audit(action: string, metadata: Record<string, unknown>) {
  const context = await getSessionContext();
  const supabase = await createServerSupabase();
  if (!context || !supabase) return;
  await supabase.from("audit_log").insert({
    actor_id: context.user.id,
    org_id: context.profile?.org_id ?? null,
    action,
    entity: "profile",
    entity_id: context.user.id,
    metadata,
  });
}

export async function updateProfileAction(formData: FormData): Promise<ProfileState> {
  const parsed = detailsSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check your details.");

  const context = await getSessionContext();
  if (!context) return failure("Your session ended. Sign in again.");

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone || null })
    .eq("id", context.user.id);

  if (error) return failure(error.message);

  await audit("profile.updated", { fullName: parsed.data.fullName });

  revalidatePath("/app/profile");
  revalidatePath("/app");
  return { status: "success", message: "Profile updated." };
}

export async function changePasswordAction(formData: FormData): Promise<ProfileState> {
  const parsed = passwordFormSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the password.");

  const context = await getSessionContext();
  if (!context) return failure("Your session ended. Sign in again.");

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return failure(error.message);

  await audit("profile.password_changed", {});

  return { status: "success", message: "Password updated. Use it the next time you sign in." };
}

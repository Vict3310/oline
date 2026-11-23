import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";
import { SetupNotice } from "@/components/auth/setup-notice";
import { supabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Choose a new password."
      copy="Your reset link signs you in for this one action only. Everything else waits until the new password is set."
    >
      {!supabaseConfigured() ? <SetupNotice /> : null}
      <ResetForm />
    </AuthShell>
  );
}

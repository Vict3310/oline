import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/forgot-form";
import { SetupNotice } from "@/components/auth/setup-notice";
import { supabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Get back into your workspace."
      copy="We send a short-lived reset link to the work email on the account. Nothing changes until you set a new password."
    >
      {!supabaseConfigured() ? <SetupNotice /> : null}
      <ForgotForm />
    </AuthShell>
  );
}

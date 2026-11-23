import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SetupNotice } from "@/components/auth/setup-notice";
import { SignupForm } from "@/components/auth/signup-form";
import { supabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Create an organisation",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <AuthShell
      eyebrow="New organisation"
      title="Start with the corridor you already watch."
      copy="Create your organisation, load a baseline and put reviewed alerts in front of the people who act on them."
    >
      {!supabaseConfigured() ? <SetupNotice /> : null}
      <SignupForm />
    </AuthShell>
  );
}

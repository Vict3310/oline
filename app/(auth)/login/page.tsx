import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { SetupNotice } from "@/components/auth/setup-notice";
import { supabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  not_configured: "This environment is not connected to Supabase yet.",
  link: "That sign-in or reset link has expired. Request a new one.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  // Only same-site paths: `//host` would be a protocol-relative redirect.
  const next =
    typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/app";
  const errorMessage = typeof params.error === "string" ? ERRORS[params.error] : undefined;

  return (
    <AuthShell
      eyebrow="Secure access"
      title="Eyes on your corridor, for your team."
      copy="Sign in to review released alerts, verify them in the field and manage the areas you watch."
    >
      {!supabaseConfigured() ? <SetupNotice /> : null}
      {errorMessage ? (
        <p className="auth-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
      <LoginForm nextPath={next} />
    </AuthShell>
  );
}

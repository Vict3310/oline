export function SetupNotice() {
  return (
    <div className="auth-notice">
      <strong>Connect Supabase to enable accounts</strong>
      Add <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and{" "}
      <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env.local</code>, then apply{" "}
      <code>supabase/migrations/0001</code> and <code>0002</code>. Sign-up, sign-in, invites and the
      approval gate activate as soon as those exist.
    </div>
  );
}

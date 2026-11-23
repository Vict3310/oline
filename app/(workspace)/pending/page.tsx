import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "@/lib/auth/actions";
import { isStaff } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { ORG_TYPES } from "@/lib/auth/validation";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "Account review",
  robots: { index: false, follow: false },
};

const STEPS = [
  {
    title: "We review the organisation",
    body: "An Oline analyst checks the organisation type, the area you want to monitor and the account owner. Most reviews finish within one business day.",
  },
  {
    title: "We agree coverage",
    body: "We confirm the corridor or zone, the scan frequency and the km quota for your plan, then activate the organisation.",
  },
  {
    title: "You invite your team",
    body: "Once active, organisation admins can invite analysts and field users, who sign in with the same link you used.",
  },
];

export default async function PendingPage() {
  const context = await requireUser("/pending");

  if (isStaff(context.profile?.role)) redirect("/admin");

  const organisation = context.organisation;
  if (organisation?.status === "active") redirect("/app");

  const suspended = organisation?.status === "suspended";
  const typeLabel = ORG_TYPES.find((type) => type.value === organisation?.type)?.label ?? organisation?.type;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Account / {suspended ? "Paused" : "Review"}</span>
            <h1 className="display">
              {suspended ? "Access is paused for now." : "Your organisation is under review."}
            </h1>
          </div>
          {organisation ? (
            <span className={`status-pill ${organisation.status}`}>{organisation.status}</span>
          ) : null}
        </div>

        <div className="workspace-grid">
          <div className="panel">
            {organisation ? (
              <>
                <p className="lede" style={{ marginTop: 0 }}>
                  {suspended
                    ? "An Oline administrator has paused access to this organisation. Your data is retained and no alerts are being sent while the account is paused."
                    : "Thanks for signing up. Your account exists, but the organisation cannot use the workspace until an Oline analyst activates it."}
                </p>

                <div style={{ marginTop: 30 }}>
                  <p className="eyebrow" style={{ color: "#6d727b", marginBottom: 8 }}>
                    {suspended ? "Restoring access" : "What happens next"}
                  </p>
                  <ol className="pending-steps">
                    {(suspended
                      ? [
                          {
                            title: "We confirm the reason",
                            body: "Reply to the notice you received, or email us, and we will explain what needs to change. We do not delete data while an account is paused.",
                          },
                          {
                            title: "Access is restored or closed",
                            body: "Once the issue is resolved an Oline administrator reactivates the organisation. If it is being closed, we agree an export and a deletion date in writing.",
                          },
                        ]
                      : STEPS
                    ).map((step) => (
                      <li key={step.title}>
                        <h3>{step.title}</h3>
                        <p>{step.body}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="contact-block" style={{ marginTop: 20 }}>
                  <div>
                    Organisation
                    <br />
                    {organisation.name}
                  </div>
                  <div>
                    Type
                    <br />
                    {typeLabel}
                  </div>
                  <div>
                    Plan
                    <br />
                    <span style={{ textTransform: "capitalize" }}>{organisation.plan}</span>
                  </div>
                </div>

                <p className="form-note" style={{ color: "#6d727b", textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                  Need it moving sooner? Email{" "}
                  <a href={`mailto:${SITE.email}`} style={{ borderBottom: "1px solid currentColor" }}>
                    {SITE.email}
                  </a>{" "}
                  from the address on this account.
                </p>
              </>
            ) : (
              <>
                <h2>Your account has no workspace yet.</h2>
                <p className="panel-sub">
                  The sign-in worked, but this user is not attached to an organisation. That is
                  usually a provisioning issue rather than something you can fix from here.
                </p>
                <p className="empty-note">
                  Email{" "}
                  <a href={`mailto:${SITE.email}`} style={{ borderBottom: "1px solid currentColor" }}>
                    {SITE.email}
                  </a>{" "}
                  with the address you signed in with and we will attach the right organisation.
                </p>
              </>
            )}
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>While you wait</h2>
              <p className="panel-sub">
                Read how alerts are reviewed, what we refuse to do with satellite imagery and how
                data is isolated between organisations.
              </p>
              <ul className="app-list">
                <li>
                  <Link href="/responsible-use">Responsible use</Link>
                  <span>Policy</span>
                </li>
                <li>
                  <Link href="/solutions/oil">Oil &amp; pipeline monitoring</Link>
                  <span>Solution</span>
                </li>
                <li>
                  <Link href="/privacy">Privacy notice</Link>
                  <span>Legal</span>
                </li>
              </ul>
            </div>

            <div className="panel">
              <h2>Session</h2>
              <p className="panel-sub">Signed in as {context.user.email}.</p>
              <form action={signOutAction}>
                <button className="btn" type="submit">
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

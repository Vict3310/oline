"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { resendInviteAction, revokeInviteAction } from "@/lib/team/actions";
import type { TeamInvite } from "@/lib/team/load";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: "UTC" });
}

export function PendingInvites({ invites }: { invites: TeamInvite[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const resend = (invite: TeamInvite) => {
    const data = new FormData();
    data.set("inviteId", invite.id);

    startTransition(async () => {
      const result = await resendInviteAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        setLink(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setLink(result.inviteLink ?? null);
      router.refresh();
    });
  };

  const revoke = (invite: TeamInvite) => {
    if (!window.confirm(`Revoke the invite for ${invite.email}? The link stops working.`)) return;

    const data = new FormData();
    data.set("inviteId", invite.id);

    startTransition(async () => {
      const result = await revokeInviteAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setLink(null);
      router.refresh();
    });
  };

  if (invites.length === 0) {
    return <p className="empty-note">No invites are pending. Invited people appear here until they accept.</p>;
  }

  return (
    <div>
      <div className="alert-table-wrap">
        <table className="alert-table team-table">
          <thead>
            <tr>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Expires</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invites.map((invite) => (
              <tr key={invite.id}>
                <td className="team-email">{invite.email}</td>
                <td>{ROLE_LABELS[invite.role]}</td>
                <td className="nowrap">
                  {formatDate(invite.expiresAt)}
                  {invite.expired ? <span className="team-you">Expired</span> : null}
                </td>
                <td>
                  <div className="team-actions">
                    <button type="button" className="link" disabled={pending} onClick={() => resend(invite)}>
                      Resend
                    </button>
                    <button
                      type="button"
                      className="link team-danger"
                      disabled={pending}
                      onClick={() => revoke(invite)}
                    >
                      Revoke
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error ? (
        <p className="admin-control-message error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="admin-control-message" role="status">
          {message}
        </p>
      ) : null}
      {link ? (
        <a className="invite-link" href={link}>
          {link}
        </a>
      ) : null}
    </div>
  );
}

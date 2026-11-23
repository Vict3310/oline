"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ASSIGNABLE_ROLES, ROLE_LABELS, isStaff } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import { removeMemberAction, updateMemberRoleAction } from "@/lib/team/actions";
import type { TeamMember } from "@/lib/team/load";

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: "UTC" });
}

type Props = {
  members: TeamMember[];
  currentUserId: string;
  orgAdminCount: number;
};

export function MemberTable({ members, currentUserId, orgAdminCount }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Record<string, UserRole>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveRole = (member: TeamMember) => {
    const role = drafts[member.id] ?? member.role;
    const data = new FormData();
    data.set("memberId", member.id);
    data.set("role", role);

    startTransition(async () => {
      const result = await updateMemberRoleAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setDrafts((current) => {
        const next = { ...current };
        delete next[member.id];
        return next;
      });
      router.refresh();
    });
  };

  const remove = (member: TeamMember) => {
    const label = member.name ?? member.email ?? "this member";
    if (!window.confirm(`Remove ${label}? They lose access immediately.`)) return;

    const data = new FormData();
    data.set("memberId", member.id);

    startTransition(async () => {
      const result = await removeMemberAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      router.refresh();
    });
  };

  return (
    <div>
      <div className="alert-table-wrap">
        <table className="alert-table team-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Joined</th>
              <th scope="col">Last sign-in</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const isSelf = member.id === currentUserId;
              const locked = isSelf || isStaff(member.role);
              const lastAdmin = member.role === "org_admin" && orgAdminCount <= 1;
              const draft = drafts[member.id] ?? member.role;

              return (
                <tr key={member.id}>
                  <td>
                    {member.name ?? "Unnamed"}
                    {isSelf ? <span className="team-you">You</span> : null}
                  </td>
                  <td className="team-email">{member.email ?? "—"}</td>
                  <td>
                    {locked ? (
                      <span className="status-pill staff">{ROLE_LABELS[member.role]}</span>
                    ) : (
                      <select
                        className="map-select team-role"
                        value={draft}
                        aria-label={`Role for ${member.name ?? member.email ?? "member"}`}
                        disabled={pending}
                        onChange={(event) =>
                          setDrafts((current) => ({ ...current, [member.id]: event.target.value as UserRole }))
                        }
                      >
                        {ASSIGNABLE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="nowrap">{formatDate(member.joinedAt)}</td>
                  <td className="nowrap">{formatDate(member.lastSignInAt)}</td>
                  <td>
                    <div className="team-actions">
                      {locked ? null : (
                        <button
                          type="button"
                          className="link"
                          disabled={pending || draft === member.role}
                          onClick={() => saveRole(member)}
                        >
                          Save
                        </button>
                      )}
                      {isSelf || isStaff(member.role) ? null : (
                        <button
                          type="button"
                          className="link team-danger"
                          disabled={pending || lastAdmin}
                          title={
                            lastAdmin
                              ? "An organisation needs at least one admin."
                              : `Remove ${member.name ?? "member"}`
                          }
                          onClick={() => remove(member)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {members.length === 0 ? (
        <p className="empty-note">No members yet. Invite an analyst or field user above.</p>
      ) : null}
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
    </div>
  );
}

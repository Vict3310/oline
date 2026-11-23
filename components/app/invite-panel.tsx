"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { createInviteAction } from "@/lib/auth/actions";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import {
  inviteCreateSchema,
  type AuthActionState,
  type InviteCreateInput,
} from "@/lib/auth/validation";

type PendingInvite = {
  id: string;
  email: string;
  role: string;
  expires_at: string;
};

export function InvitePanel({ invites }: { invites: PendingInvite[] }) {
  const router = useRouter();
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteCreateInput>({
    resolver: zodResolver(inviteCreateSchema),
    defaultValues: { email: "", role: "field" },
  });

  const onSubmit = (values: InviteCreateInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await createInviteAction(values);
      setState(result);
      if (result.status === "success") {
        reset({ email: "", role: values.role });
        router.refresh();
      }
    });
  };

  return (
    <div className="panel">
      <h2>Invite your team.</h2>
      <p className="panel-sub">
        Invites expire after seven days. Field and analyst roles can verify alerts; only admins can
        change roles or notification rules.
      </p>

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="invite-email">Work email</label>
          <input id="invite-email" type="email" autoComplete="email" {...register("email")} />
          {errors.email ? <p className="error">{errors.email.message}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="invite-role">Role</label>
          <select id="invite-role" {...register("role")}>
            {ASSIGNABLE_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Creating invite…" : "Send invite ↗"}
        </button>
      </form>

      {state.status === "error" ? (
        <p className="auth-error" role="alert" style={{ marginTop: 20, marginBottom: 0 }}>
          {state.message}
        </p>
      ) : null}
      {state.status === "success" ? (
        <>
          <p className="auth-info" role="status" style={{ marginTop: 20, marginBottom: 0 }}>
            {state.message}
          </p>
          {state.inviteLink ? (
            <a className="invite-link" href={state.inviteLink}>
              {state.inviteLink}
            </a>
          ) : null}
        </>
      ) : null}

      <div style={{ marginTop: 30 }}>
        <p className="eyebrow" style={{ color: "#6d727b", marginBottom: 4 }}>
          Pending invites
        </p>
        {invites.length === 0 ? (
          <p className="empty-note" style={{ paddingTop: 10 }}>
            No invites are pending. Members you invite appear here until they accept.
          </p>
        ) : (
          invites.map((invite) => (
            <div className="invite-row" key={invite.id}>
              <span>{invite.email}</span>
              <span className="role">{ROLE_LABELS[invite.role as keyof typeof ROLE_LABELS] ?? invite.role}</span>
              <span className="role">
                {new Date(invite.expires_at).toLocaleDateString("en-NG", {
                  day: "2-digit",
                  month: "short",
                })}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

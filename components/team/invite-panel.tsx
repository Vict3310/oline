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

/** Invite form. The pending list lives in PendingInvites so it can resend and revoke. */
export function InvitePanel() {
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
    <>
      <form className="settings-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="form-row">
          <label className="settings-label">
            <span>Work email</span>
            <input
              id="invite-email"
              className="area-input"
              type="email"
              autoComplete="email"
              {...register("email")}
            />
            {errors.email ? <span className="admin-control-message error">{errors.email.message}</span> : null}
          </label>
          <label className="settings-label">
            <span>Role</span>
            <select id="invite-role" className="area-input" {...register("role")}>
              {ASSIGNABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="settings-actions">
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Creating invite…" : "Send invite"}
          </button>
          {state.status === "error" ? (
            <span className="admin-control-message error" role="alert">
              {state.message}
            </span>
          ) : null}
          {state.status === "success" ? (
            <span className="admin-control-message" role="status">
              {state.message}
            </span>
          ) : null}
        </div>
      </form>

      {state.status === "success" && state.inviteLink ? (
        <a className="invite-link" href={state.inviteLink}>
          {state.inviteLink}
        </a>
      ) : null}
    </>
  );
}

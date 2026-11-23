"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { acceptInviteAction } from "@/lib/auth/actions";
import {
  inviteAcceptSchema,
  type AuthActionState,
  type InviteAcceptInput,
} from "@/lib/auth/validation";

type Props = {
  token: string;
  email: string;
  organisation: string;
  roleLabel: string;
};

export function InviteAcceptForm({ token, email, organisation, roleLabel }: Props) {
  const router = useRouter();
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<InviteAcceptInput>({
    resolver: zodResolver(inviteAcceptSchema),
    defaultValues: { token, fullName: "", password: "", confirmPassword: "" },
  });

  const onSubmit = (values: InviteAcceptInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await acceptInviteAction({ ...values, token });
      setState(result);
      if (result.status === "success" && result.redirectTo) {
        router.push(result.redirectTo);
        router.refresh();
      }
    });
  };

  if (state.status === "success") {
    return (
      <>
        <h2>You are in.</h2>
        <p className="auth-info" role="status">
          {state.message}
        </p>
        <p className="auth-switch">
          <Link href={state.redirectTo ?? "/app"}>Continue to your workspace</Link>.
        </p>
      </>
    );
  }

  return (
    <>
      <h2>Join {organisation}.</h2>
      <p className="auth-sub">
        Set a password to accept your invite. You are joining as <strong>{roleLabel}</strong>.
      </p>

      <div className="auth-summary">
        <strong>{email}</strong>
        Invited by the organisation admin. This link expires seven days after it was sent.
      </div>

      {state.status === "error" ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="invite-name">Full name</label>
          <input id="invite-name" autoComplete="name" {...register("fullName")} />
          {errors.fullName ? <p className="error">{errors.fullName.message}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="invite-password">Password</label>
          <input
            id="invite-password"
            type="password"
            autoComplete="new-password"
            {...register("password")}
          />
          {errors.password ? (
            <p className="error">{errors.password.message}</p>
          ) : (
            <p className="password-hint">At least 12 characters.</p>
          )}
        </div>
        <div className="field">
          <label htmlFor="invite-confirm">Confirm password</label>
          <input
            id="invite-confirm"
            type="password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? <p className="error">{errors.confirmPassword.message}</p> : null}
        </div>
        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Joining…" : "Accept invite ↗"}
        </button>
      </form>

      <p className="auth-switch">
        Wrong account? <Link href="/login">Sign in instead</Link>.
      </p>
    </>
  );
}

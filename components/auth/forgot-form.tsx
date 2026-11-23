"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import {
  forgotPasswordSchema,
  type AuthActionState,
  type ForgotPasswordInput,
} from "@/lib/auth/validation";

export function ForgotForm() {
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = (values: ForgotPasswordInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      setState(await requestPasswordResetAction(values));
    });
  };

  return (
    <>
      <h2>Reset your password.</h2>
      <p className="auth-sub">
        We will email a short-lived link. For staff accounts, ask an Oline super admin if the email
        never arrives.
      </p>

      {state.status === "success" ? (
        <p className="auth-info" role="status">
          {state.message}
        </p>
      ) : null}
      {state.status === "error" ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="forgot-email">Work email</label>
          <input id="forgot-email" type="email" autoComplete="email" {...register("email")} />
          {errors.email ? <p className="error">{errors.email.message}</p> : null}
        </div>
        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send reset link ↗"}
        </button>
      </form>

      <p className="auth-switch">
        Remembered it? <Link href="/login">Back to sign in</Link>.
      </p>
    </>
  );
}

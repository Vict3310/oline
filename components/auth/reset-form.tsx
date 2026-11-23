"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { updatePasswordAction } from "@/lib/auth/actions";
import {
  resetPasswordSchema,
  type AuthActionState,
  type ResetPasswordInput,
} from "@/lib/auth/validation";

export function ResetForm() {
  const router = useRouter();
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = (values: ResetPasswordInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await updatePasswordAction(values);
      setState(result);
      if (result.status === "success" && result.redirectTo) {
        router.push(result.redirectTo);
        router.refresh();
      }
    });
  };

  return (
    <>
      <h2>Set a new password.</h2>
      <p className="auth-sub">Choose something you have not used on this account before.</p>

      {state.status === "error" ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="reset-password">New password</label>
          <input
            id="reset-password"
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
          <label htmlFor="reset-confirm">Confirm new password</label>
          <input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? <p className="error">{errors.confirmPassword.message}</p> : null}
        </div>
        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Update password ↗"}
        </button>
      </form>

      <p className="auth-switch">
        Link expired? <Link href="/forgot-password">Request another</Link>.
      </p>
    </>
  );
}

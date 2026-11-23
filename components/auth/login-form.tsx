"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { sendMagicLinkAction, signInAction } from "@/lib/auth/actions";
import { loginSchema, type AuthActionState, type LoginInput } from "@/lib/auth/validation";

type Props = {
  nextPath: string;
};

export function LoginForm({ nextPath }: Props) {
  const router = useRouter();
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [magicState, setMagicState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();
  const [magicPending, startMagic] = useTransition();

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = (values: LoginInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await signInAction(values);
      setState(result);
      if (result.status === "success" && result.redirectTo) {
        const target =
          result.redirectTo.startsWith("/app") && nextPath.startsWith("/app")
            ? nextPath
            : result.redirectTo;
        // Replace so the back button cannot return to a stale sign-in form.
        router.replace(target);
        router.refresh();
      }
    });
  };

  const onMagicLink = () => {
    setMagicState({ status: "idle" });
    startMagic(async () => {
      setMagicState(await sendMagicLinkAction({ email: getValues("email") }));
    });
  };

  return (
    <>
      <h2>Sign in to your corridor.</h2>
      <p className="auth-sub">
        Use your work email. Staff and customer accounts share one door and land in the right place.
      </p>

      {state.status === "error" ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}
      {magicState.status === "error" ? (
        <p className="auth-error" role="alert">
          {magicState.message}
        </p>
      ) : null}
      {magicState.status === "success" ? (
        <p className="auth-info" role="status">
          {magicState.message}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="login-email">Work email</label>
          <input id="login-email" type="email" autoComplete="email" {...register("email")} />
          {errors.email ? <p className="error">{errors.email.message}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
          />
          {errors.password ? <p className="error">{errors.password.message}</p> : null}
        </div>

        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in ↗"}
        </button>
      </form>

      <div className="auth-links">
        <button type="button" onClick={onMagicLink} disabled={magicPending}>
          {magicPending ? "Sending link…" : "Email me a sign-in link"}
        </button>
        <Link href="/forgot-password">Forgot password?</Link>
      </div>

      <p className="auth-switch">
        New organisation? <Link href="/signup">Create an account</Link>. We review and activate
        accounts within one business day.
      </p>
    </>
  );
}

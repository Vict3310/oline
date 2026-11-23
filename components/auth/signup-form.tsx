"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { signUpAction } from "@/lib/auth/actions";
import { ORG_TYPES, signupSchema, type AuthActionState, type SignupInput } from "@/lib/auth/validation";

export function SignupForm() {
  const router = useRouter();
  const [state, setState] = useState<AuthActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      orgName: "",
      orgType: "pipeline_contractor",
      fullName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const onSubmit = (values: SignupInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await signUpAction(values);
      setState(result);
      if (result.status === "success" && result.redirectTo) {
        router.replace(result.redirectTo);
        router.refresh();
      }
    });
  };

  if (state.status === "success" && !state.redirectTo) {
    return (
      <>
        <h2>Check your email.</h2>
        <p className="auth-sub">{state.message}</p>
        <p className="auth-info" role="status">
          Organisation created with pending status. Nothing is charged and no imagery is collected
          while the account is under review.
        </p>
        <p className="auth-switch">
          Already confirmed? <Link href="/login">Sign in</Link>.
        </p>
      </>
    );
  }

  return (
    <>
      <h2>Create your organisation.</h2>
      <p className="auth-sub">
        New accounts are reviewed by Oline before activation. You can set up your team once the
        organisation is approved.
      </p>

      {state.status === "error" ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="form-row">
          <div className="field">
            <label htmlFor="signup-org">Organisation name</label>
            <input
              id="signup-org"
              autoComplete="organization"
              {...register("orgName")}
              aria-invalid={!!errors.orgName}
            />
            {errors.orgName ? <p className="error">{errors.orgName.message}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="signup-org-type">Organisation type</label>
            <select id="signup-org-type" {...register("orgType")}>
              {ORG_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="signup-name">Full name</label>
            <input id="signup-name" autoComplete="name" {...register("fullName")} />
            {errors.fullName ? <p className="error">{errors.fullName.message}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="signup-email">Work email</label>
            <input id="signup-email" type="email" autoComplete="email" {...register("email")} />
            {errors.email ? <p className="error">{errors.email.message}</p> : null}
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="signup-phone">Phone / WhatsApp</label>
            <input id="signup-phone" type="tel" autoComplete="tel" {...register("phone")} />
          </div>
          <div className="field">
            <label htmlFor="signup-password">Password</label>
            <input
              id="signup-password"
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
        </div>

        <div className="field">
          <label htmlFor="signup-confirm">Confirm password</label>
          <input
            id="signup-confirm"
            type="password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? <p className="error">{errors.confirmPassword.message}</p> : null}
        </div>

        <div className="field checkbox">
          <input id="signup-terms" type="checkbox" {...register("acceptTerms")} />
          <label htmlFor="signup-terms">
            I accept the <Link href="/terms">terms</Link> and the{" "}
            <Link href="/responsible-use">responsible use policy</Link>, including that alerts are AI
            flags until a person verifies them.
          </label>
        </div>
        {errors.acceptTerms ? <p className="error">{errors.acceptTerms.message}</p> : null}

        <button className="form-submit" type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create organisation ↗"}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account? <Link href="/login">Sign in</Link>.
      </p>
    </>
  );
}

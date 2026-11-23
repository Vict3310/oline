"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { submitWaitlist } from "@/app/actions";
import { waitlistSchema, type ActionState, type WaitlistInput } from "@/lib/validation";

export function WaitlistForm() {
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<WaitlistInput>({
    resolver: zodResolver(waitlistSchema),
    defaultValues: { variant: "waitlist", email: "", name: "", organisation: "", interest: "", website: "" },
  });

  const onSubmit = (values: WaitlistInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      setState(await submitWaitlist({ ...values, variant: "waitlist" }));
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="form-row">
        <div className="field">
          <label htmlFor="waitlist-email">Work email</label>
          <input id="waitlist-email" type="email" autoComplete="email" {...register("email")} />
          {errors.email ? <p className="error">{errors.email.message}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="waitlist-name">Name</label>
          <input id="waitlist-name" autoComplete="name" {...register("name")} />
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="waitlist-org">Organisation</label>
          <input id="waitlist-org" autoComplete="organization" {...register("organisation")} />
        </div>
        <div className="field">
          <label htmlFor="waitlist-interest">Interest</label>
          <input id="waitlist-interest" placeholder="Forest, border, mining…" {...register("interest")} />
        </div>
      </div>
      <div className="hidden-field" aria-hidden="true">
        <label htmlFor="waitlist-website">Website</label>
        <input id="waitlist-website" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      <button className="form-submit" type="submit" disabled={pending}>
        {pending ? "Adding…" : "Join the waitlist ↗"}
      </button>
      {state.status === "success" ? (
        <p role="status" className="pill now" style={{ display: "inline-block", marginTop: 18 }}>
          {state.message}
        </p>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" className="error" style={{ marginTop: 16 }}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

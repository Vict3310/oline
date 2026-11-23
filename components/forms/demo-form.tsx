"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { submitDemoRequest } from "@/app/actions";
import { demoRequestSchema, type ActionState, type DemoRequestInput } from "@/lib/validation";
import { cn } from "@/lib/utils";

const ORG_TYPES = [
  { value: "pipeline_contractor", label: "Pipeline contractor" },
  { value: "oil_company", label: "Oil company" },
  { value: "government", label: "Government / agency" },
  { value: "insurer", label: "Insurer" },
  { value: "ngo", label: "NGO / community" },
  { value: "other", label: "Other" },
] as const;

type Props = {
  variant: "footer" | "page";
  className?: string;
};

export function DemoForm({ variant, className }: Props) {
  const isPage = variant === "page";
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DemoRequestInput>({
    resolver: zodResolver(demoRequestSchema),
    defaultValues: {
      variant,
      fullName: "",
      company: "",
      role: "",
      email: "",
      phone: "",
      areaOfInterest: "",
      approxKm: "",
      message: "",
      website: "",
    },
  });

  const onSubmit = (values: DemoRequestInput) => {
    setState({ status: "idle" });
    startTransition(async () => {
      const result = await submitDemoRequest({ ...values, variant });
      setState(result);
      if (result.status === "success") reset({ ...values, fullName: "", email: "", message: "" });
    });
  };

  if (state.status === "success") {
    return (
      <div className={cn(isPage && "form-card", className)}>
        <div className={cn(isPage && "form-success")} role="status">
          <p className="eyebrow" style={{ color: "var(--acid)", marginBottom: 18 }}>
            Request received
          </p>
          <h3>We will come back with a written scope.</h3>
          <p>{state.message}</p>
          <p>
            If it is urgent, email{" "}
            <a href="mailto:hello@olineindustries.ng" style={{ borderBottom: "1px solid currentColor" }}>
              hello@olineindustries.ng
            </a>
            .
          </p>
        </div>
      </div>
    );
  }

  return (
    <form className={cn(isPage && "form-card", className)} onSubmit={handleSubmit(onSubmit)} noValidate>
      {isPage ? (
        <>
          <p className="eyebrow" style={{ color: "var(--acid)" }}>
            Demo request
          </p>
          <h2>Tell us what you need watched.</h2>
          <p className="form-intro">
            We reply within one business day with imagery options, a corridor scope and pricing in naira.
          </p>
        </>
      ) : null}

      <div className="form-row">
        <div className="field">
          <label htmlFor={`${variant}-name`}>Full name</label>
          <input id={`${variant}-name`} autoComplete="name" {...register("fullName")} aria-invalid={!!errors.fullName} />
          {errors.fullName ? <p className="error">{errors.fullName.message}</p> : null}
        </div>
        <div className="field">
          <label htmlFor={`${variant}-email`}>Work email</label>
          <input
            id={`${variant}-email`}
            type="email"
            autoComplete="email"
            {...register("email")}
            aria-invalid={!!errors.email}
          />
          {errors.email ? <p className="error">{errors.email.message}</p> : null}
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor={`${variant}-company`}>Organisation</label>
          <input
            id={`${variant}-company`}
            autoComplete="organization"
            {...register("company")}
            aria-invalid={!!errors.company}
          />
          {errors.company ? <p className="error">{errors.company.message}</p> : null}
        </div>
        {isPage ? (
          <div className="field">
            <label htmlFor={`${variant}-role`}>Role</label>
            <input id={`${variant}-role`} autoComplete="organization-title" {...register("role")} />
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`${variant}-type`}>Organisation type</label>
            <select id={`${variant}-type`} defaultValue="" {...register("organisationType")}>
              <option value="" disabled>
                Select
              </option>
              {ORG_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isPage ? (
        <>
          <div className="form-row">
            <div className="field">
              <label htmlFor={`${variant}-phone`}>Phone / WhatsApp</label>
              <input id={`${variant}-phone`} type="tel" autoComplete="tel" {...register("phone")} />
            </div>
            <div className="field">
              <label htmlFor={`${variant}-type`}>Organisation type</label>
              <select id={`${variant}-type`} defaultValue="" {...register("organisationType")}>
                <option value="" disabled>
                  Select
                </option>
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
              <label htmlFor={`${variant}-area`}>Area to monitor</label>
              <input
                id={`${variant}-area`}
                placeholder="e.g. Trans-Niger corridor, KP 12–90"
                {...register("areaOfInterest")}
                aria-invalid={!!errors.areaOfInterest}
              />
              {errors.areaOfInterest ? <p className="error">{errors.areaOfInterest.message}</p> : null}
            </div>
            <div className="field">
              <label htmlFor={`${variant}-km`}>Approximate km</label>
              <input id={`${variant}-km`} inputMode="numeric" placeholder="e.g. 200" {...register("approxKm")} />
            </div>
          </div>
        </>
      ) : null}

      <div className="field">
        <label htmlFor={`${variant}-message`}>Message</label>
        <textarea
          id={`${variant}-message`}
          rows={isPage ? 5 : 3}
          placeholder={isPage ? "What are you seeing today, and what would earlier warning change?" : ""}
          {...register("message")}
        />
      </div>

      <div className="hidden-field" aria-hidden="true">
        <label htmlFor={`${variant}-website`}>Website</label>
        <input id={`${variant}-website`} tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <button className="form-submit" type="submit" disabled={pending}>
        {pending ? "Sending…" : isPage ? "Send request ↗" : "Start a conversation ↗"}
      </button>

      {state.status === "error" ? (
        <p role="alert" className="error" style={{ marginTop: 16 }}>
          {state.message}
        </p>
      ) : null}

      <p className="form-note">
        {isPage
          ? "By sending this you agree we may contact you about your request. Demo data is illustrative; no imagery of your assets is collected before a pilot agreement."
          : "We use this only to reply to your request."}
      </p>
    </form>
  );
}

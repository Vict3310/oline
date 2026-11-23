import { z } from "zod";

const PASSWORD_MIN = 12;

const password = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(72, "Passwords are limited to 72 characters.");

/** Shared with the profile password form so both use the same rule. */
export const passwordSchema = password;

const email = z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address.").max(200);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters.`)
    .optional()
    .or(z.literal(""));

export const ORG_TYPES = [
  { value: "pipeline_contractor", label: "Pipeline contractor" },
  { value: "oil_company", label: "Oil company" },
  { value: "government", label: "Government / agency" },
  { value: "insurer", label: "Insurer" },
  { value: "ngo", label: "NGO / community" },
  { value: "other", label: "Other" },
] as const;

const confirmPassword = z.string().min(1, "Confirm your password.");

export const signupSchema = z
  .object({
    orgName: z.string().trim().min(2, "Enter your organisation name.").max(160),
    orgType: z.enum(["pipeline_contractor", "oil_company", "government", "insurer", "ngo", "other"]),
    fullName: z.string().trim().min(2, "Enter your full name.").max(120),
    email,
    phone: optionalText(40),
    password,
    confirmPassword,
    acceptTerms: z
      .boolean()
      .refine((value) => value === true, "Accept the responsible use and terms to continue."),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type SignupInput = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export type LoginInput = z.input<typeof loginSchema>;

export const magicLinkSchema = z.object({ email });

export type MagicLinkInput = z.input<typeof magicLinkSchema>;

export const forgotPasswordSchema = z.object({ email });

export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({ password, confirmPassword })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const inviteAcceptSchema = z
  .object({
    token: z.string().min(20, "This invite link is not valid."),
    fullName: z.string().trim().min(2, "Enter your full name.").max(120),
    password,
    confirmPassword,
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type InviteAcceptInput = z.input<typeof inviteAcceptSchema>;

export const inviteCreateSchema = z.object({
  email,
  role: z.enum(["org_admin", "analyst", "field", "viewer"]),
});

export type InviteCreateInput = z.input<typeof inviteCreateSchema>;

export type AuthActionState =
  | { status: "idle" }
  | { status: "success"; message: string; redirectTo?: string; inviteLink?: string }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return fieldErrors;
}

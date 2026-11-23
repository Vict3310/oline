import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters.`)
    .optional()
    .or(z.literal(""));

export const demoRequestSchema = z
  .object({
    variant: z.enum(["footer", "page"]),
    fullName: z.string().trim().min(2, "Enter your full name.").max(120),
    company: z.string().trim().min(2, "Enter your organisation.").max(160),
    role: optionalText(120),
    email: z
      .string()
      .trim()
      .min(1, "Enter a work email address.")
      .email("Enter a valid email address.")
      .max(200),
    phone: optionalText(40),
    organisationType: z
      .union([
        z.enum(["pipeline_contractor", "oil_company", "government", "insurer", "ngo", "other"]),
        z.literal(""),
      ])
      .optional(),
    areaOfInterest: optionalText(300),
    approxKm: optionalText(20),
    message: optionalText(2000),
    website: optionalText(0),
  })
  .superRefine((value, ctx) => {
    if (value.website) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["website"], message: "Rejected." });
    }
    if (value.variant === "page" && !value.areaOfInterest) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["areaOfInterest"],
        message: "Tell us what area you want to monitor.",
      });
    }
  });

export type DemoRequestInput = z.input<typeof demoRequestSchema>;

export const waitlistSchema = z.object({
  variant: z.literal("waitlist"),
  email: z.string().trim().email("Enter a valid email address.").max(200),
  name: optionalText(120),
  organisation: optionalText(160),
  interest: optionalText(300),
  website: optionalText(0),
});

export type WaitlistInput = z.input<typeof waitlistSchema>;

export type ActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

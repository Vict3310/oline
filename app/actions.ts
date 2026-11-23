"use server";

import { headers } from "next/headers";
import { sendNotification } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";
import { saveDemoRequest, saveWaitlist } from "@/lib/submissions";
import {
  demoRequestSchema,
  waitlistSchema,
  type ActionState,
  type DemoRequestInput,
  type WaitlistInput,
} from "@/lib/validation";

async function clientKey(scope: string) {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for") ?? "local";
  return `${scope}:${forwarded.split(",")[0]?.trim() ?? "local"}`;
}

export async function submitDemoRequest(input: DemoRequestInput): Promise<ActionState> {
  const parsed = demoRequestSchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors,
    };
  }

  if (!rateLimit(await clientKey("demo"), 5, 10 * 60 * 1000)) {
    return {
      status: "error",
      message: "Too many requests from this connection. Please try again in a few minutes.",
    };
  }

  try {
    await saveDemoRequest(parsed.data);
    await sendNotification({
      subject: `Demo request — ${parsed.data.company}`,
      text: [
        `Name: ${parsed.data.fullName}`,
        `Company: ${parsed.data.company}`,
        `Role: ${parsed.data.role || "—"}`,
        `Email: ${parsed.data.email}`,
        `Phone / WhatsApp: ${parsed.data.phone || "—"}`,
        `Organisation type: ${parsed.data.organisationType ?? "—"}`,
        `Area to monitor: ${parsed.data.areaOfInterest || "—"}`,
        `Approximate km: ${parsed.data.approxKm || "—"}`,
        "",
        parsed.data.message || "No message provided.",
      ].join("\n"),
      replyTo: parsed.data.email,
    });
  } catch (error) {
    console.error("[oline] demo request failed", error);
    return {
      status: "error",
      message: "We could not save your request. Please email us directly and we will pick it up.",
    };
  }

  return {
    status: "success",
    message:
      "Request received. We will review your corridor and reply within one business day with next steps.",
  };
}

export async function submitWaitlist(input: WaitlistInput): Promise<ActionState> {
  const parsed = waitlistSchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { status: "error", message: "Check your email address and try again.", fieldErrors };
  }

  if (!rateLimit(await clientKey("waitlist"), 5, 10 * 60 * 1000)) {
    return { status: "error", message: "Too many requests. Please try again shortly." };
  }

  try {
    await saveWaitlist(parsed.data);
  } catch (error) {
    console.error("[oline] waitlist failed", error);
    return { status: "error", message: "We could not add you to the list. Please try again." };
  }

  return {
    status: "success",
    message: "You are on the waitlist. We will write when the security pilot opens.",
  };
}

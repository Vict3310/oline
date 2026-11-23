import { SITE } from "@/lib/content";

type EmailAttachment = { filename: string; contentBase64: string };

type Email = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export type EmailResult = { ok: boolean; providerId?: string; error?: string };

const FROM = () => process.env.EMAIL_FROM ?? "Oline Industries <onboarding@resend.dev>";

/**
 * Email with delivery detail for notification records. Without a key the message
 * is logged and reported as delivered by the log driver, so development does
 * not need a paid service (§8).
 */
export async function deliverEmail({ to, subject, text, html, replyTo, attachments }: Email): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.info(`[oline] email (log driver)\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return { ok: true, providerId: "log" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM(),
        to: [to],
        reply_to: replyTo ?? SITE.email,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(attachments && attachments.length > 0
          ? {
              attachments: attachments.map((attachment) => ({
                filename: attachment.filename,
                content: attachment.contentBase64,
              })),
            }
          : {}),
      }),
    });

    if (!response.ok) {
      return { ok: false, error: `Resend rejected the message (${response.status}): ${await response.text()}` };
    }

    const data = (await response.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, providerId: data?.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Email delivery failed." };
  }
}

/**
 * Sends transactional email through Resend when a key is configured. Without a
 * key the message is logged and `false` is returned, so local development and
 * the pilot environment need no paid service.
 */
export async function sendEmail({ to, subject, text, replyTo }: Email): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.info(`[oline] email not sent (RESEND_API_KEY unset)\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return false;
  }

  const result = await deliverEmail({ to, subject, text, replyTo });
  if (!result.ok) console.error(`[oline] ${result.error}`);
  return result.ok;
}

type Notification = { subject: string; text: string; replyTo?: string };

/** Team inbox notification (demo requests, new organisations). */
export async function sendNotification({ subject, text, replyTo }: Notification) {
  const to = process.env.OLINE_TEAM_INBOX;

  if (!to) {
    console.info(`[oline] notification (OLINE_TEAM_INBOX unset): ${subject}\n${text}`);
    return;
  }

  await sendEmail({ to, subject, text, replyTo });
}

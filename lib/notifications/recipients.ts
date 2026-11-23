import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserRole } from "@/lib/auth/types";
import type { NotificationChannel, NotificationRule, Recipient } from "@/lib/notifications/types";

export type Person = { id: string; name: string; phone: string | null; role: UserRole; email: string | null };

export type Webhook = { id: string; url: string; secret: string };

export type Target = {
  channel: NotificationChannel;
  recipient: string;
  webhook?: Webhook;
};

export const DEFAULT_RECIPIENTS: Recipient[] = [{ kind: "role", value: "org_admin" }];

export async function loadDirectory(service: SupabaseClient, orgId: string): Promise<Person[]> {
  const { data: profiles, error } = await service
    .from("profiles")
    .select("id, full_name, phone, role")
    .eq("org_id", orgId);

  if (error) {
    console.error("[oline] could not load notification recipients", error);
    return [];
  }

  const emails = new Map<string, string | null>();
  const { data: users } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  for (const user of users?.users ?? []) emails.set(user.id, user.email ?? null);

  return (
    (profiles as { id: string; full_name: string | null; phone: string | null; role: UserRole }[] | null) ?? []
  ).map((profile) => ({
    id: profile.id,
    name: profile.full_name ?? "Team member",
    phone: profile.phone,
    role: profile.role,
    email: emails.get(profile.id) ?? null,
  }));
}

function recipientsForRule(rule: NotificationRule): Recipient[] {
  return rule.recipients.length > 0 ? rule.recipients : DEFAULT_RECIPIENTS;
}

export function resolveTargets(
  rule: NotificationRule,
  directory: Person[],
  webhooks: Webhook[],
): Target[] {
  const emails = new Set<string>();
  const phones = new Set<string>();

  for (const recipient of recipientsForRule(rule)) {
    if (recipient.kind === "email") {
      emails.add(recipient.value);
      continue;
    }
    if (recipient.kind === "phone") {
      phones.add(recipient.value);
      continue;
    }

    const matches = directory.filter((person) =>
      recipient.kind === "user" ? person.id === recipient.value : person.role === recipient.value,
    );
    for (const person of matches) {
      if (person.email) emails.add(person.email);
      if (person.phone) phones.add(person.phone);
    }
  }

  const targets: Target[] = [];
  for (const channel of rule.channels) {
    if (channel === "email") {
      for (const email of emails) targets.push({ channel, recipient: email });
    } else if (channel === "sms" || channel === "whatsapp") {
      for (const phone of phones) targets.push({ channel, recipient: phone });
    } else if (channel === "webhook") {
      for (const webhook of webhooks) targets.push({ channel, recipient: webhook.url, webhook });
    }
  }

  const seen = new Set<string>();
  return targets.filter((target) => {
    const key = `${target.channel}:${target.recipient}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

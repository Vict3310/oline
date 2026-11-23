import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlertType, Severity } from "@/lib/map/types";
import type { NotificationChannel, NotificationRule, QuietHours, Recipient } from "@/lib/notifications/types";

type RuleRow = {
  id: string;
  name: string;
  min_severity: Severity;
  alert_types: AlertType[] | null;
  channels: NotificationChannel[] | null;
  recipients: unknown;
  quiet_hours: unknown;
  active: boolean;
};

const CHANNELS: NotificationChannel[] = ["email", "sms", "whatsapp", "webhook"];

export function parseRecipients(value: unknown): Recipient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const record = entry as Record<string, unknown>;
    const kind = record.kind;
    const target = record.value;
    if (typeof target !== "string" || target.trim() === "") return [];
    if (kind !== "user" && kind !== "role" && kind !== "email" && kind !== "phone") return [];
    return [{ kind, value: target.trim() }];
  });
}

export function parseQuietHours(value: unknown): QuietHours {
  if (typeof value !== "object" || value === null) return {};
  const record = value as Record<string, unknown>;
  return {
    start: typeof record.start === "string" ? record.start : undefined,
    end: typeof record.end === "string" ? record.end : undefined,
    timezone: typeof record.timezone === "string" ? record.timezone : undefined,
  };
}

export async function loadNotificationRules(
  supabase: SupabaseClient,
  orgId: string,
): Promise<NotificationRule[]> {
  const { data, error } = await supabase
    .from("notification_rules")
    .select("id, name, min_severity, alert_types, channels, recipients, quiet_hours, active")
    .eq("org_id", orgId)
    .eq("active", true);

  if (error) {
    console.error("[oline] could not load notification rules", error);
    return [];
  }

  return ((data as RuleRow[] | null) ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    minSeverity: row.min_severity,
    alertTypes: row.alert_types ?? [],
    channels: (row.channels ?? ["email"]).filter((channel): channel is NotificationChannel =>
      CHANNELS.includes(channel),
    ),
    recipients: parseRecipients(row.recipients),
    quietHours: parseQuietHours(row.quiet_hours),
    active: row.active,
  }));
}

function minutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 23 || mins > 59) return null;
  return hours * 60 + mins;
}

/** Quiet hours are local to the rule's timezone; critical alerts always send. */
export function isWithinQuietHours(quiet: QuietHours, now = new Date()): boolean {
  if (!quiet.start || !quiet.end) return false;
  const start = minutes(quiet.start);
  const end = minutes(quiet.end);
  if (start === null || end === null || start === end) return false;

  let currentMinutes: number;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: quiet.timezone ?? "Africa/Lagos",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
    currentMinutes = hour * 60 + minute;
  } catch {
    currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  }

  if (start < end) return currentMinutes >= start && currentMinutes < end;
  return currentMinutes >= start || currentMinutes < end;
}

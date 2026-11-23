import type { AlertType, Severity } from "@/lib/map/types";
import { parseQuietHours, parseRecipients } from "@/lib/notifications/rules";
import { loadDirectory, type Person } from "@/lib/notifications/recipients";
import type { NotificationChannel, NotificationRule } from "@/lib/notifications/types";
import { getServiceClient } from "@/lib/supabase/service";

export type SettingsKey = {
  id: string;
  name: string;
  prefix: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

export type SettingsWebhook = {
  id: string;
  url: string;
  active: boolean;
  lastStatus: number | null;
  lastAttemptAt: string | null;
  createdAt: string;
};

export type SettingsData = {
  rules: NotificationRule[];
  keys: SettingsKey[];
  webhooks: SettingsWebhook[];
  members: Person[];
};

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

export async function loadSettings(orgId: string): Promise<SettingsData> {
  const service = getServiceClient();
  if (!service) return { rules: [], keys: [], webhooks: [], members: [] };

  const [ruleResult, keyResult, webhookResult, members] = await Promise.all([
    service
      .from("notification_rules")
      .select("id, name, min_severity, alert_types, channels, recipients, quiet_hours, active")
      .eq("org_id", orgId)
      .order("created_at"),
    service
      .from("api_keys")
      .select("id, name, prefix, scope, created_at, last_used_at, revoked_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    service
      .from("webhooks")
      .select("id, url, active, last_status, last_attempt_at, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    loadDirectory(service, orgId),
  ]);

  if (ruleResult.error) console.error("[oline] settings rules", ruleResult.error);
  if (keyResult.error) console.error("[oline] settings keys", keyResult.error);
  if (webhookResult.error) console.error("[oline] settings webhooks", webhookResult.error);

  return {
    rules: ((ruleResult.data as RuleRow[] | null) ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      minSeverity: row.min_severity,
      alertTypes: row.alert_types ?? [],
      channels: row.channels ?? ["email"],
      recipients: parseRecipients(row.recipients),
      quietHours: parseQuietHours(row.quiet_hours),
      active: row.active,
    })),
    keys: ((keyResult.data as
      | {
          id: string;
          name: string;
          prefix: string;
          scope: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        }[]
      | null) ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      prefix: row.prefix,
      scope: row.scope,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
      revokedAt: row.revoked_at,
    })),
    webhooks: ((webhookResult.data as
      | {
          id: string;
          url: string;
          active: boolean;
          last_status: number | null;
          last_attempt_at: string | null;
          created_at: string;
        }[]
      | null) ?? []).map((row) => ({
      id: row.id,
      url: row.url,
      active: row.active,
      lastStatus: row.last_status,
      lastAttemptAt: row.last_attempt_at,
      createdAt: row.created_at,
    })),
    members,
  };
}


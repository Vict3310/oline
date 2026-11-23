import type { AlertType, Severity } from "@/lib/map/types";

export type NotificationChannel = "email" | "sms" | "whatsapp" | "webhook";

/**
 * Recipients are stored as JSON so the settings builder (phase 9) can mix
 * individual users, roles and raw addresses without another table.
 */
export type Recipient = {
  kind: "user" | "role" | "email" | "phone";
  value: string;
};

export type QuietHours = {
  start?: string;
  end?: string;
  timezone?: string;
};

export type NotificationRule = {
  id: string;
  name: string;
  minSeverity: Severity;
  alertTypes: AlertType[];
  channels: NotificationChannel[];
  recipients: Recipient[];
  quietHours: QuietHours;
  active: boolean;
};

export type NotificationAlert = {
  id: string;
  orgId: string;
  areaId: string | null;
  type: AlertType;
  severity: Severity;
  confidence: number | null;
  summary: string;
  detectedAt: string;
  distanceToAssetM: number | null;
  released: boolean;
};

export type DispatchSummary = {
  matchedRules: number;
  sent: number;
  failed: number;
  suppressed: number;
  recipients: number;
};

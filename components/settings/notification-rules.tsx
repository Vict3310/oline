"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { SEVERITY_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { Person } from "@/lib/notifications/recipients";
import type { NotificationChannel, NotificationRule } from "@/lib/notifications/types";
import { saveNotificationRuleAction, sendRuleTestAction } from "@/lib/settings/actions";

const CHANNELS: { value: NotificationChannel; label: string }[] = [
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "webhook", label: "Webhook" },
];

const ALERT_TYPES = Object.entries(TYPE_LABELS) as [keyof typeof TYPE_LABELS, string][];

export function RuleForm({ rule, members }: { rule?: NotificationRule; members: Person[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recipients = rule?.recipients ?? [{ kind: "role" as const, value: "org_admin" }];
  const userRecipients = recipients.filter((recipient) => recipient.kind === "user").map((r) => r.value);
  const emails = recipients.filter((recipient) => recipient.kind === "email").map((r) => r.value).join(", ");
  const phones = recipients.filter((recipient) => recipient.kind === "phone").map((r) => r.value).join(", ");

  const submit = (intent: "save" | "test") => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);

    startTransition(async () => {
      const result = intent === "save" ? await saveNotificationRuleAction(data) : await sendRuleTestAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      if (intent === "save") router.refresh();
    });
  };

  return (
    <form
      ref={formRef}
      className="rule-form"
      onSubmit={(event) => {
        event.preventDefault();
        submit("save");
      }}
    >
      {rule?.id ? <input type="hidden" name="id" value={rule.id} /> : null}

      <div className="area-fields">
        <label className="settings-label">
          <span>Rule name</span>
          <input className="area-input" name="name" defaultValue={rule?.name ?? "Default alert rule"} maxLength={60} required />
        </label>
        <label className="settings-label">
          <span>Minimum severity</span>
          <select className="area-input" name="minSeverity" defaultValue={rule?.minSeverity ?? "medium"}>
            {Object.entries(SEVERITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="settings-fieldset">
        <legend>Channels</legend>
        <div className="check-row">
          {CHANNELS.map((channel) => (
            <label key={channel.value} className="check-item">
              <input
                type="checkbox"
                name="channels"
                value={channel.value}
                defaultChecked={(rule?.channels ?? ["email"]).includes(channel.value)}
              />
              {channel.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>Alert types</legend>
        <p className="settings-hint">Leave all clear to include every type.</p>
        <div className="check-row">
          {ALERT_TYPES.map(([value, label]) => (
            <label key={value} className="check-item">
              <input
                type="checkbox"
                name="alertTypes"
                value={value}
                defaultChecked={rule?.alertTypes.includes(value) ?? false}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>Recipients</legend>
        <div className="check-row">
          <label className="check-item">
            <input type="checkbox" name="notifyAdmins" defaultChecked={recipients.some((r) => r.kind === "role" && r.value === "org_admin")} />
            All organisation admins
          </label>
        </div>
        <div className="area-fields" style={{ marginTop: 12 }}>
          <label className="settings-label">
            <span>Named users</span>
            <select className="area-input" name="users" multiple size={4} defaultValue={userRecipients}>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} · {member.role.replace("_", " ")}
                </option>
              ))}
            </select>
            <span className="settings-hint">Ctrl/Cmd-click to select more than one.</span>
          </label>
          <div>
            <label className="settings-label">
              <span>Extra emails</span>
              <textarea
                className="area-input"
                name="emails"
                rows={2}
                defaultValue={emails}
                placeholder="hse@company.com, ops@company.com"
              />
            </label>
            <label className="settings-label">
              <span>Phone numbers</span>
              <textarea className="area-input" name="phones" rows={2} defaultValue={phones} placeholder="+234 800 000 0000" />
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>Quiet hours</legend>
        <p className="settings-hint">Critical alerts are always delivered; quiet hours hold everything else.</p>
        <div className="area-fields">
          <label className="settings-label">
            <span>From</span>
            <input className="area-input" type="time" name="quietStart" defaultValue={rule?.quietHours.start ?? "21:00"} />
          </label>
          <label className="settings-label">
            <span>To</span>
            <input className="area-input" type="time" name="quietEnd" defaultValue={rule?.quietHours.end ?? "06:00"} />
          </label>
        </div>
        <label className="settings-label">
          <span>Timezone</span>
          <input className="area-input" name="timezone" defaultValue={rule?.quietHours.timezone ?? "Africa/Lagos"} />
        </label>
      </fieldset>

      <div className="check-row">
        <label className="check-item">
          <input type="checkbox" name="active" defaultChecked={rule?.active ?? true} />
          Rule active
        </label>
      </div>

      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Working…" : "Save rule"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending || !rule?.id}
          onClick={() => submit("test")}
          title={rule?.id ? "Send a test through this rule" : "Save the rule before testing"}
        >
          Send test
        </button>
        {error ? <span className="admin-control-message error">{error}</span> : null}
        {message ? <span className="admin-control-message">{message}</span> : null}
      </div>
    </form>
  );
}

export function NotificationRules({ rules, members }: { rules: NotificationRule[]; members: Person[] }) {
  return (
    <div className="settings-stack">
      {rules.map((rule) => (
        <div key={rule.id} className="rule-card">
          <div className="rule-card-head">
            <strong>{rule.name}</strong>
            <span className={`status-pill ${rule.active ? "active" : "pending"}`}>
              {rule.active ? "Active" : "Paused"}
            </span>
          </div>
          <RuleForm rule={rule} members={members} />
        </div>
      ))}

      <details className="rule-new" open={rules.length === 0}>
        <summary>{rules.length === 0 ? "Create a notification rule" : "Add another rule"}</summary>
        <RuleForm members={members} />
      </details>
    </div>
  );
}

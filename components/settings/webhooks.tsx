"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { SettingsWebhook } from "@/lib/settings/load";
import { createWebhookAction, setWebhookActiveAction, testWebhookAction } from "@/lib/settings/actions";

export function Webhooks({ webhooks }: { webhooks: SettingsWebhook[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    data.set("url", url);

    startTransition(async () => {
      const result = await createWebhookAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setSecret(result.secret ?? null);
      setUrl("");
      router.refresh();
    });
  };

  const test = (id: string) => {
    const data = new FormData();
    data.set("id", id);
    startTransition(async () => {
      const result = await testWebhookAction(data);
      setError(result.status === "error" ? result.message : null);
      setMessage(result.status === "success" ? result.message : null);
      router.refresh();
    });
  };

  const toggle = (id: string, active: boolean) => {
    const data = new FormData();
    data.set("id", id);
    data.set("active", active ? "false" : "true");
    startTransition(async () => {
      const result = await setWebhookActiveAction(data);
      if (result.status === "error") setError(result.message);
      else {
        setError(null);
        setMessage(result.message);
      }
      router.refresh();
    });
  };

  return (
    <div>
      <form className="settings-form" onSubmit={create}>
        <div className="settings-actions">
          <input
            className="area-input"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/oline/webhook"
            maxLength={500}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Add endpoint"}
          </button>
        </div>
      </form>

      {secret ? (
        <div className="secret-box">
          <p>
            Signing secret for this endpoint. Verify <code>X-Oline-Signature</code> with HMAC-SHA256
            over the raw body. It is not shown again.
          </p>
          <code>{secret}</code>
        </div>
      ) : null}

      {error ? <p className="admin-control-message error">{error}</p> : null}
      {message ? <p className="admin-control-message">{message}</p> : null}

      {webhooks.length === 0 ? (
        <p className="empty-note">No endpoints yet. Webhooks receive released alerts as signed JSON.</p>
      ) : (
        <div className="alert-table-wrap" style={{ marginTop: 18 }}>
          <table className="alert-table">
            <thead>
              <tr>
                <th scope="col">Endpoint</th>
                <th scope="col">Status</th>
                <th scope="col">Last attempt</th>
                <th scope="col">Last HTTP</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {webhooks.map((webhook) => (
                <tr key={webhook.id}>
                  <td style={{ wordBreak: "break-all" }}>{webhook.url}</td>
                  <td>
                    <span className={`status-pill ${webhook.active ? "active" : "pending"}`}>
                      {webhook.active ? "Enabled" : "Disabled"}
                    </span>
                  </td>
                  <td className="nowrap">
                    {webhook.lastAttemptAt
                      ? new Date(webhook.lastAttemptAt).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "Never"}
                  </td>
                  <td>{webhook.lastStatus ?? "—"}</td>
                  <td className="nowrap">
                    <button type="button" className="link" disabled={pending} onClick={() => test(webhook.id)}>
                      Test
                    </button>{" "}
                    <button
                      type="button"
                      className="link"
                      disabled={pending}
                      onClick={() => toggle(webhook.id, webhook.active)}
                    >
                      {webhook.active ? "Disable" : "Enable"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

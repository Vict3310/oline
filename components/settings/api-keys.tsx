"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createApiKeyAction, revokeApiKeyAction } from "@/lib/settings/actions";
import type { SettingsKey } from "@/lib/settings/load";

export function ApiKeys({ keys }: { keys: SettingsKey[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    data.set("name", name);

    startTransition(async () => {
      const result = await createApiKeyAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setSecret(result.secret ?? null);
      setCopied(false);
      setName("");
      router.refresh();
    });
  };

  const revoke = (id: string) => {
    const data = new FormData();
    data.set("id", id);
    startTransition(async () => {
      const result = await revokeApiKeyAction(data);
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      setError(null);
      setMessage(result.message);
      router.refresh();
    });
  };

  return (
    <div>
      <form className="settings-form" onSubmit={create}>
        <div className="settings-actions">
          <input
            className="area-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Key name, e.g. Acme SOC feed"
            maxLength={60}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Creating…" : "Create key"}
          </button>
        </div>
      </form>

      {secret ? (
        <div className="secret-box">
          <p>Copy this key now. It is not shown again.</p>
          <code>{secret}</code>
          <button
            type="button"
            className="btn"
            onClick={() => {
              void navigator.clipboard.writeText(secret).then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      ) : null}

      {error ? <p className="admin-control-message error">{error}</p> : null}
      {message ? <p className="admin-control-message">{message}</p> : null}

      {keys.length === 0 ? (
        <p className="empty-note">No keys yet. A key reads only this organisation&apos;s released alerts.</p>
      ) : (
        <div className="alert-table-wrap" style={{ marginTop: 18 }}>
          <table className="alert-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Prefix</th>
                <th scope="col">Scope</th>
                <th scope="col">Created</th>
                <th scope="col">Last used</th>
                <th scope="col">Status</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key.id}>
                  <td>{key.name}</td>
                  <td>
                    <code>{key.prefix}…</code>
                  </td>
                  <td>{key.scope === "customer_read" ? "Customer read" : key.scope}</td>
                  <td className="nowrap">{new Date(key.createdAt).toLocaleDateString("en-NG")}</td>
                  <td className="nowrap">
                    {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "Never"}
                  </td>
                  <td>
                    <span className={`status-pill ${key.revokedAt ? "pending" : "active"}`}>
                      {key.revokedAt ? "Revoked" : "Active"}
                    </span>
                  </td>
                  <td>
                    {key.revokedAt ? null : (
                      <button type="button" className="link" disabled={pending} onClick={() => revoke(key.id)}>
                        Revoke
                      </button>
                    )}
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

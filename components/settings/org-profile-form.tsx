"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateOrgProfileAction } from "@/lib/settings/actions";

export function OrgProfileForm({ name, country }: { name: string; country: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [orgName, setOrgName] = useState(name);
  const [orgCountry, setOrgCountry] = useState(country);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    data.set("name", orgName);
    data.set("country", orgCountry);

    startTransition(async () => {
      const result = await updateOrgProfileAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      router.refresh();
    });
  };

  return (
    <form className="settings-form" onSubmit={save}>
      <div className="form-row">
        <label className="settings-label">
          <span>Organisation name</span>
          <input
            className="area-input"
            value={orgName}
            onChange={(event) => setOrgName(event.target.value)}
            maxLength={80}
            required
          />
        </label>
        <label className="settings-label">
          <span>Country</span>
          <input
            className="area-input"
            value={orgCountry}
            onChange={(event) => setOrgCountry(event.target.value)}
            maxLength={60}
            required
          />
        </label>
      </div>
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </button>
        {error ? <span className="admin-control-message error">{error}</span> : null}
        {message ? <span className="admin-control-message">{message}</span> : null}
      </div>
    </form>
  );
}

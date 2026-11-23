"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateProfileAction } from "@/lib/profile/actions";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(fullName);
  const [number, setNumber] = useState(phone);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    data.set("fullName", name);
    data.set("phone", number);

    startTransition(async () => {
      const result = await updateProfileAction(data);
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
          <span>Full name</span>
          <input
            id="profile-name"
            className="area-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={120}
            required
          />
        </label>
        <label className="settings-label">
          <span>Phone / WhatsApp</span>
          <input
            id="profile-phone"
            className="area-input"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            autoComplete="tel"
            maxLength={40}
            placeholder="Optional"
          />
        </label>
      </div>
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save details"}
        </button>
        {error ? <span className="admin-control-message error">{error}</span> : null}
        {message ? (
          <span className="admin-control-message" role="status">
            {message}
          </span>
        ) : null}
      </div>
    </form>
  );
}

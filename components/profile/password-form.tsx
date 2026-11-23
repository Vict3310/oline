"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/lib/profile/actions";

export function PasswordForm() {
  const [pending, startTransition] = useTransition();
  const [passwordValue, setPasswordValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    data.set("password", passwordValue);
    data.set("confirmPassword", confirm);

    startTransition(async () => {
      const result = await changePasswordAction(data);
      if (result.status === "error") {
        setError(result.message);
        setMessage(null);
        return;
      }
      setError(null);
      setMessage(result.message);
      setPasswordValue("");
      setConfirm("");
    });
  };

  return (
    <form className="settings-form" onSubmit={save}>
      <div className="form-row">
        <label className="settings-label">
          <span>New password</span>
          <input
            id="password-new"
            className="area-input"
            type="password"
            value={passwordValue}
            onChange={(event) => setPasswordValue(event.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
        <label className="settings-label">
          <span>Confirm password</span>
          <input
            id="password-confirm"
            className="area-input"
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
      </div>
      <p className="empty-note" style={{ margin: 0 }}>
        At least 12 characters. You stay signed in on this device.
      </p>
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={pending || passwordValue.length < 12}>
          {pending ? "Updating…" : "Change password"}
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

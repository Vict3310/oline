"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateOrganisationAction } from "@/lib/admin/actions";

type Status = "pending" | "active" | "suspended";

type Props = {
  id: string;
  name: string;
  status: Status;
  plan: string;
  quotaKm: number;
};

export function OrganisationControls({ id, name, status, plan, quotaKm }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draftStatus, setDraftStatus] = useState<Status>(status);
  const [draftPlan, setDraftPlan] = useState(plan);
  const [draftQuota, setDraftQuota] = useState(String(quotaKm));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const data = new FormData();
    data.set("id", id);
    data.set("status", draftStatus);
    data.set("plan", draftPlan);
    data.set("quota", draftQuota);

    startTransition(async () => {
      const result = await updateOrganisationAction(data);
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
    <div className="org-controls">
      <label className="sr-only" htmlFor={`status-${id}`}>
        Status for {name}
      </label>
      <select
        id={`status-${id}`}
        value={draftStatus}
        onChange={(event) => setDraftStatus(event.target.value as Status)}
      >
        <option value="pending">Pending</option>
        <option value="active">Active</option>
        <option value="suspended">Suspended</option>
      </select>

      <label className="sr-only" htmlFor={`plan-${id}`}>
        Plan for {name}
      </label>
      <select id={`plan-${id}`} value={draftPlan} onChange={(event) => setDraftPlan(event.target.value)}>
        <option value="pilot">Pilot</option>
        <option value="standard">Standard</option>
        <option value="enterprise">Enterprise</option>
      </select>

      <label className="sr-only" htmlFor={`quota-${id}`}>
        Kilometre quota for {name}
      </label>
      <input
        id={`quota-${id}`}
        type="number"
        min={0}
        step={10}
        value={draftQuota}
        onChange={(event) => setDraftQuota(event.target.value)}
        className="org-quota-input"
      />

      <button type="button" className="btn-mini" onClick={save} disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>

      {error ? (
        <span className="admin-control-message error" role="status">
          {error}
        </span>
      ) : message ? (
        <span className="admin-control-message" role="status">
          {message}
        </span>
      ) : null}
    </div>
  );
}

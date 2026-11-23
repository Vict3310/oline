"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { generateReportAction } from "@/lib/reports/actions";

export function ReportGenerator({ defaultFrom, defaultTo }: { defaultFrom: string; defaultTo: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = () => {
    const data = new FormData();
    data.set("from", from);
    data.set("to", to);

    startTransition(async () => {
      const result = await generateReportAction(data);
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
    <div className="report-generator">
      <label>
        <span>From</span>
        <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
      </label>
      <label>
        <span>To</span>
        <input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
      </label>
      <button type="button" className="btn btn-primary" onClick={generate} disabled={pending}>
        {pending ? "Generating…" : "Generate now"}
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

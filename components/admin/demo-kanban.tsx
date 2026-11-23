"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moveDemoRequestAction } from "@/lib/admin/actions";
import {
  DEMO_BOARD_COLUMNS,
  DEMO_STATUS_LABELS,
  type DemoStatus,
} from "@/lib/admin/constants";
import type { DemoRequestRow } from "@/lib/admin/load";

function DemoCard({ row }: { row: DemoRequestRow }) {
  const router = useRouter();
  const [status, setStatus] = useState<DemoStatus>(row.status);
  const [notes, setNotes] = useState(row.notes ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const save = (nextStatus: DemoStatus) => {
    const data = new FormData();
    data.set("id", row.id);
    data.set("status", nextStatus);
    data.set("notes", notes);

    startTransition(async () => {
      const result = await moveDemoRequestAction(data);
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      setError(null);
      setStatus(nextStatus);
      router.refresh();
    });
  };

  return (
    <article className="kanban-card">
      <header>
        <strong>{row.company}</strong>
        <span>{new Date(row.createdAt).toLocaleDateString("en-NG", { day: "2-digit", month: "short" })}</span>
      </header>
      <p className="kanban-contact">
        {row.name}
        {row.role ? ` · ${row.role}` : ""}
      </p>
      <p className="kanban-contact">
        <a href={`mailto:${row.email}`}>{row.email}</a>
        {row.phone ? ` · ${row.phone}` : ""}
      </p>
      {row.approxKm ? <p className="kanban-meta">≈ {row.approxKm}</p> : null}
      {row.message ? <p className="kanban-message">{row.message}</p> : null}

      <label className="kanban-notes">
        <span>Notes</span>
        <textarea
          rows={2}
          value={notes}
          maxLength={2000}
          placeholder="Call outcome, next step…"
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>

      <div className="kanban-actions">
        <select
          value={status}
          aria-label={`Stage for ${row.company}`}
          onChange={(event) => save(event.target.value as DemoStatus)}
          disabled={pending}
        >
          {DEMO_BOARD_COLUMNS.map((option) => (
            <option key={option} value={option}>
              {DEMO_STATUS_LABELS[option]}
            </option>
          ))}
        </select>
        <button type="button" className="btn-mini" onClick={() => save(status)} disabled={pending}>
          {pending ? "…" : "Save"}
        </button>
      </div>

      {error ? (
        <p className="admin-control-message error" role="status">
          {error}
        </p>
      ) : null}
    </article>
  );
}

export function DemoKanban({ rows }: { rows: DemoRequestRow[] }) {
  return (
    <div className="kanban">
      {DEMO_BOARD_COLUMNS.map((column) => {
        const cards = rows.filter((row) => row.status === column);
        return (
          <section className="kanban-column" key={column} aria-label={DEMO_STATUS_LABELS[column]}>
            <header>
              <h2>{DEMO_STATUS_LABELS[column]}</h2>
              <span>{cards.length}</span>
            </header>
            {cards.length === 0 ? (
              <p className="kanban-empty">Empty</p>
            ) : (
              cards.map((row) => <DemoCard key={row.id} row={row} />)
            )}
          </section>
        );
      })}
    </div>
  );
}

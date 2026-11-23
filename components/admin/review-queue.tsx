"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewAlertAction } from "@/lib/admin/actions";
import type { ReviewAlert } from "@/lib/admin/load";
import { SEVERITY_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { AlertType, Severity } from "@/lib/map/types";

type Decision = "save" | "release" | "reject";

const TYPES: AlertType[] = [
  "illegal_refinery",
  "pipeline_tap",
  "oil_spill",
  "vessel_cluster",
  "clearing",
  "heat_anomaly",
  "other",
];

function timeAgo(iso: string): string {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 36e5));
  if (hours < 1) return "under an hour ago";
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function ReviewQueue({ alerts }: { alerts: ReviewAlert[] }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [severity, setSeverity] = useState<Severity>("low");
  const [type, setType] = useState<AlertType>("other");
  const [summary, setSummary] = useState("");
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const summaryRef = useRef<HTMLTextAreaElement | null>(null);

  const current = alerts[index] ?? null;

  useEffect(() => {
    if (!current) return;
    setSeverity(current.severity);
    setType(current.type);
    setSummary(current.summary);
    setReason("");
    setMessage(null);
  }, [current]);

  useEffect(() => {
    if (index > alerts.length - 1) setIndex(Math.max(0, alerts.length - 1));
  }, [alerts.length, index]);

  const submit = (decision: Decision) => {
    if (!current || pending) return;

    const data = new FormData();
    data.set("id", current.id);
    data.set("decision", decision);
    data.set("severity", severity);
    data.set("type", type);
    data.set("summary", summary);
    data.set("reason", reason);

    startTransition(async () => {
      const result = await reviewAlertAction(data);
      setMessage({ kind: result.status === "success" ? "ok" : "error", text: result.message });
      if (result.status === "success" && decision !== "save") {
        setIndex((value) => Math.min(value, Math.max(0, alerts.length - 2)));
        router.refresh();
      }
      if (result.status === "success" && decision === "save") router.refresh();
    });
  };

  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (event.key === "Escape") target?.blur();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key.toLowerCase()) {
        case "j":
          setIndex((value) => Math.min(value + 1, alerts.length - 1));
          break;
        case "k":
          setIndex((value) => Math.max(value - 1, 0));
          break;
        case "r":
          event.preventDefault();
          submitRef.current("release");
          break;
        case "x":
          event.preventDefault();
          submitRef.current("reject");
          break;
        case "s":
          event.preventDefault();
          submitRef.current("save");
          break;
        case "e":
          event.preventDefault();
          summaryRef.current?.focus();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alerts.length]);

  if (alerts.length === 0 || !current) {
    return (
      <div className="panel">
        <h2>Queue clear</h2>
        <p className="panel-sub">
          Every detection has been released or rejected. New ingest runs will land here before the
          organisation can see them.
        </p>
      </div>
    );
  }

  return (
    <div className="review-grid">
      <aside className="review-list" aria-label="Detections awaiting review">
        <div className="review-list-head">
          <span>
            {index + 1} of {alerts.length}
          </span>
          <span>Oldest first</span>
        </div>
        {alerts.map((alert, alertIndex) => (
          <button
            type="button"
            key={alert.id}
            className={alertIndex === index ? "review-item active" : "review-item"}
            onClick={() => setIndex(alertIndex)}
          >
            <span className={`severity-dot ${alert.severity}`} aria-hidden="true" />
            <span className="review-item-body">
              <strong>{TYPE_LABELS[alert.type]}</strong>
              <small>
                {alert.organisation} · {timeAgo(alert.detectedAt)}
              </small>
            </span>
            <span className="review-item-confidence">
              {alert.confidence === null ? "—" : `${Math.round(alert.confidence * 100)}%`}
            </span>
          </button>
        ))}
      </aside>

      <section className="review-panel" aria-label="Review selected detection">
        <div className="review-head">
          <div>
            <span className="eyebrow">
              {current.organisation}
              {current.areaName ? ` / ${current.areaName}` : ""}
            </span>
            <h2>{TYPE_LABELS[current.type]}</h2>
          </div>
          <span className={`status-pill ${current.severity}`}>{SEVERITY_LABELS[current.severity]}</span>
        </div>

        <div className="review-meta">
          <span>Detected {timeAgo(current.detectedAt)}</span>
          <span>
            Confidence{" "}
            {current.confidence === null ? "—" : `${Math.round(current.confidence * 100)}%`}
          </span>
          <span>
            Distance{" "}
            {current.distanceToAssetM === null ? "—" : `${current.distanceToAssetM} m from asset`}
          </span>
        </div>

        <div className="review-images">
          <figure>
            {current.beforeUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.beforeUrl} alt="Before imagery for this detection" loading="lazy" />
            ) : (
              <div className="review-image-missing">No before image</div>
            )}
            <figcaption>Before</figcaption>
          </figure>
          <figure>
            {current.afterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.afterUrl} alt="After imagery for this detection" loading="lazy" />
            ) : (
              <div className="review-image-missing">No after image</div>
            )}
            <figcaption>After</figcaption>
          </figure>
        </div>

        <div className="review-fields">
          <label>
            <span>Severity</span>
            <select value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label>
            <span>Type</span>
            <select value={type} onChange={(event) => setType(event.target.value as AlertType)}>
              {TYPES.map((option) => (
                <option key={option} value={option}>
                  {TYPE_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="review-summary">
          <span>Summary shown to the customer</span>
          <textarea
            ref={summaryRef}
            value={summary}
            rows={3}
            maxLength={600}
            onChange={(event) => setSummary(event.target.value)}
          />
        </label>

        <label className="review-summary">
          <span>Rejection reason (only needed to reject)</span>
          <input
            value={reason}
            maxLength={400}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. cloud shadow, no change on the ground"
          />
        </label>

        <div className="review-actions">
          <button type="button" className="btn btn-primary" onClick={() => submit("release")} disabled={pending}>
            Release <kbd>R</kbd>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => submit("reject")} disabled={pending}>
            Reject <kbd>X</kbd>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => submit("save")} disabled={pending}>
            Save edits <kbd>S</kbd>
          </button>
          <span className="review-shortcuts">
            J / K next · previous · E edit summary
          </span>
        </div>

        {message ? (
          <p className={message.kind === "ok" ? "admin-control-message" : "admin-control-message error"} role="status">
            {message.text}
          </p>
        ) : null}
      </section>
    </div>
  );
}

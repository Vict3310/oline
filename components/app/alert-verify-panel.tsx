"use client";

import { useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { verifyAlertAction, type AlertActionState } from "@/lib/alerts/actions";
import { STATUSES, STATUS_LABELS } from "@/lib/map/constants";
import type { AlertStatus } from "@/lib/map/types";

const MAX_EDGE = 1600;

/** Compress on the device before upload; the server still enforces the ceiling. */
async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));

    if (scale === 1 && file.size <= 900_000) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.82);
    });

    if (!blob) return file;

    const name = file.name.replace(/\.[^.]+$/, "") || "field-photo";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

type Props = {
  alertId: string;
  currentStatus: AlertStatus;
};

export function AlertVerifyPanel({ alertId, currentStatus }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<AlertStatus>(currentStatus);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [message, setMessage] = useState<AlertActionState | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();
  const photoInput = useRef<HTMLInputElement>(null);

  const onPhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setPhoto(null);
      return;
    }
    setPhoto(await compressPhoto(file));
  };

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setMessage({ status: "error", message: "This device cannot report a location." });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGps({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      () => {
        setMessage({
          status: "error",
          message: "Location was not available. You can still verify without it.",
        });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const data = new FormData();
    data.set("alertId", alertId);
    data.set("status", status);
    data.set("note", note);
    if (photo) data.set("photo", photo);
    if (gps) {
      data.set("lat", String(gps.lat));
      data.set("lng", String(gps.lng));
    }

    startTransition(async () => {
      const result = await verifyAlertAction(data);
      setMessage(result);

      if (result.status === "success") {
        setNote("");
        setPhoto(null);
        setGps(null);
        if (photoInput.current) photoInput.current.value = "";
        router.refresh();
      }
    });
  };

  return (
    <form className="verify-form" onSubmit={submit}>
      <fieldset className="verify-grid" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
        <legend className="label" style={{ marginBottom: 8 }}>
          Verification
        </legend>
        {STATUSES.map((option) => (
          <label className="verify-choice" key={option}>
            <input
              type="radio"
              name="status"
              value={option}
              checked={status === option}
              onChange={() => setStatus(option)}
            />
            <span>{STATUS_LABELS[option]}</span>
          </label>
        ))}
      </fieldset>

      <label className="verify-field">
        <span className="label">Note — required when the status changes</span>
        <textarea
          name="note"
          value={note}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
          placeholder="What did you see, and what did you check?"
        />
      </label>

      <div className="verify-photo">
        <label className="verify-file">
          <span className="label">Field photo (optional)</span>
          <input
            ref={photoInput}
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={onPhotoChange}
          />
        </label>
        {photo ? (
          <span className="verify-file-name">
            {photo.name} · {Math.max(1, Math.round(photo.size / 1024))} KB
          </span>
        ) : null}
      </div>

      <div className="verify-gps">
        <button type="button" onClick={locate} disabled={locating}>
          {locating ? "Locating…" : gps ? "Update location" : "Attach my location"}
        </button>
        {gps ? (
          <>
            <span>
              {gps.lat}, {gps.lng}
            </span>
            <button type="button" onClick={() => setGps(null)}>
              Remove
            </button>
          </>
        ) : (
          <span className="empty-note">Optional GPS capture from this device.</span>
        )}
      </div>

      <button type="submit" className="btn btn-primary verify-actions" disabled={pending}>
        {pending ? "Saving…" : "Save verification"}
      </button>

      {message ? (
        <p
          className={`alert-action-msg ${message.status === "error" ? "is-error" : "is-success"}`}
          role="status"
        >
          {message.message}
        </p>
      ) : null}

      <p className="empty-note" style={{ marginTop: 12 }}>
        Every status change is written to the alert timeline and the audit log.
      </p>
    </form>
  );
}

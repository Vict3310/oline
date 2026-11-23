"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { WatchAreaCanvas } from "@/components/map/watch-area-canvas";
import {
  firstAreaGeometry,
  isLineKind,
  kindForGeometry,
  type AreaGeometry,
} from "@/lib/geo/geometry";
import type { AreaKind } from "@/lib/map/types";
import {
  saveWatchAreaAction,
  type WatchAreaActionState,
} from "@/lib/watch-areas/actions";
import {
  AREA_KINDS,
  AREA_KIND_HINTS,
  AREA_KIND_LABELS,
  DEFAULT_BUFFER_M,
  MAX_BUFFER_M,
  MIN_BUFFER_M,
  SCAN_FREQUENCIES,
} from "@/lib/watch-areas/constants";

export type WatchAreaEditorInitial = {
  id?: string;
  name: string;
  kind: AreaKind;
  bufferM: number | null;
  scanFrequencyDays: number;
  active: boolean;
  geometry: AreaGeometry | null;
};

async function readGeometryFile(file: File): Promise<unknown> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".zip")) {
    const module = await import("shpjs");
    const shp = module.default as unknown as (input: ArrayBuffer) => Promise<unknown>;
    return shp(await file.arrayBuffer());
  }

  const text = await file.text();

  if (name.endsWith(".kml")) {
    const { kml } = await import("@tmcw/togeojson");
    return kml(new DOMParser().parseFromString(text, "text/xml"));
  }

  return JSON.parse(text) as unknown;
}

export function WatchAreaEditor({ initial }: { initial: WatchAreaEditorInitial }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [kind, setKind] = useState<AreaKind>(initial.kind);
  const [buffer, setBuffer] = useState(String(initial.bufferM ?? DEFAULT_BUFFER_M));
  const [frequency, setFrequency] = useState(String(initial.scanFrequencyDays));
  const [active, setActive] = useState(initial.active);
  const [geometry, setGeometry] = useState<AreaGeometry | null>(initial.geometry);
  const [message, setMessage] = useState<WatchAreaActionState | null>(null);
  const [importing, setImporting] = useState(false);
  const [pending, startTransition] = useTransition();

  const corridor = isLineKind(kind);

  const changeKind = (next: AreaKind) => {
    setKind(next);
    if (geometry && isLineKind(next) !== isLineKind(kind)) {
      setGeometry(null);
      setMessage({ status: "error", message: "Shape cleared — that shape does not fit the new kind." });
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setMessage(null);

    try {
      const geometry = firstAreaGeometry(await readGeometryFile(file));
      if (!geometry) {
        setMessage({
          status: "error",
          message: "No polygon or line was found in that file.",
        });
        return;
      }

      const importedLine = isLineKind(kindForGeometry(geometry));
      if (importedLine !== corridor) {
        setKind(importedLine ? "pipeline_corridor" : "zone");
      }
      setGeometry(geometry);
      setMessage({
        status: "success",
        message: `Imported ${file.name}. Check the shape on the map before saving.`,
      });
    } catch {
      setMessage({
        status: "error",
        message: "That file could not be read. Use GeoJSON, KML or a zipped shapefile.",
      });
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!geometry) {
      setMessage({ status: "error", message: "Draw or import the area first." });
      return;
    }

    const data = new FormData();
    if (initial.id) data.set("id", initial.id);
    data.set("name", name);
    data.set("kind", kind);
    data.set("buffer", corridor ? buffer : "");
    data.set("scanFrequencyDays", frequency);
    if (active) data.set("active", "on");
    data.set("geometry", JSON.stringify(geometry));

    startTransition(async () => {
      const result = await saveWatchAreaAction(data);
      setMessage(result);

      if (result.status === "success" && result.id) {
        router.push(`/app/watch-areas/${result.id}`);
        router.refresh();
      }
    });
  };

  return (
    <form className="area-editor" onSubmit={submit}>
      <div className="panel">
        <h2>Area details</h2>
        <p className="panel-sub">
          Draw the corridor or zone on the map, or import a file. Length and area are calculated by
          PostGIS after saving.
        </p>

        <div className="area-fields">
          <label className="verify-field" style={{ marginTop: 0 }}>
            <span className="label">Name</span>
            <input
              className="area-input"
              name="name"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Trans-Niger corridor KP 30–60"
            />
          </label>

          <label className="verify-field" style={{ marginTop: 0 }}>
            <span className="label">Kind</span>
            <select
              className="map-select"
              name="kind"
              value={kind}
              onChange={(event) => changeKind(event.target.value as AreaKind)}
            >
              {AREA_KINDS.map((option) => (
                <option key={option} value={option}>
                  {AREA_KIND_LABELS[option]}
                </option>
              ))}
            </select>
          </label>

          {corridor ? (
            <label className="verify-field" style={{ marginTop: 0 }}>
              <span className="label">Buffer each side (m)</span>
              <input
                className="area-input"
                name="buffer"
                type="number"
                min={MIN_BUFFER_M}
                max={MAX_BUFFER_M}
                step={50}
                value={buffer}
                onChange={(event) => setBuffer(event.target.value)}
              />
            </label>
          ) : null}

          <label className="verify-field" style={{ marginTop: 0 }}>
            <span className="label">Scan frequency</span>
            <select
              className="map-select"
              name="scanFrequencyDays"
              value={frequency}
              onChange={(event) => setFrequency(event.target.value)}
            >
              {SCAN_FREQUENCIES.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="empty-note" style={{ marginTop: 4 }}>
          {AREA_KIND_HINTS[kind]}
        </p>

        <label className="check area-active-check">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Active — counts towards the km quota and is scanned
        </label>
      </div>

      <div className="panel">
        <div className="area-editor-map-head">
          <h2>Geometry</h2>
          <label className="area-import">
            <span>{importing ? "Reading file…" : "Import KML / GeoJSON / SHP zip"}</span>
            <input
              type="file"
              accept=".geojson,.json,.kml,.zip"
              onChange={onFile}
              disabled={importing || pending}
            />
          </label>
        </div>

        <WatchAreaCanvas geometry={geometry} kind={kind} onChange={setGeometry} height={420} />

        {message ? (
          <p
            className={`alert-action-msg ${message.status === "error" ? "is-error" : "is-success"}`}
            role="status"
          >
            {message.message}
          </p>
        ) : null}

        <div className="area-editor-actions">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : initial.id ? "Save changes" : "Create watch area"}
          </button>
          <Link
            href={initial.id ? `/app/watch-areas/${initial.id}` : "/app/watch-areas"}
            className="alert-filter-reset"
          >
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}

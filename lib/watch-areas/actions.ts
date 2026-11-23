"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageOrganisation } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import type { OrganisationRow, ProfileRow } from "@/lib/auth/types";
import {
  geometryMatchesKind,
  geometryToWkt,
  geometryVertices,
  minimumVertices,
  normaliseGeometry,
  parseAreaGeometry,
} from "@/lib/geo/geometry";
import { MAX_BUFFER_M, MIN_BUFFER_M, DEFAULT_BUFFER_M } from "@/lib/watch-areas/constants";
import { createServerSupabase } from "@/lib/supabase/server";

export type WatchAreaActionState = {
  status: "success" | "error";
  message: string;
  id?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const saveSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Give the area a name of at least two characters.").max(80),
  kind: z.enum(["pipeline_corridor", "zone", "facility"]),
  buffer: z.string().optional(),
  scanFrequencyDays: z.coerce.number().int().min(1).max(30),
  active: z.boolean(),
  geometry: z.string().min(2, "Draw or import the area boundary first."),
});

function failure(message: string): WatchAreaActionState {
  return { status: "error", message };
}

function databaseMessage(message: string | undefined): string {
  const text = message ?? "";
  if (/quota/i.test(text)) return text.replace(/^Watch area quota exceeded:\s*/i, "Quota exceeded: ");
  if (/row-level security|permission denied/i.test(text)) {
    return "Your role cannot change watch areas for this organisation.";
  }
  if (/geometry|srid|parse error/i.test(text)) {
    return "That shape could not be saved. Check the geometry and try again.";
  }
  return "The watch area could not be saved. Please try again.";
}

type AuthOutcome =
  | { ok: true; profile: ProfileRow; organisation: OrganisationRow }
  | { ok: false; state: WatchAreaActionState };

async function authorised(): Promise<AuthOutcome> {
  const context = await getSessionContext();
  if (!context?.profile) {
    return { ok: false, state: failure("Your session ended. Sign in again to manage watch areas.") };
  }
  if (!canManageOrganisation(context.profile.role)) {
    return {
      ok: false,
      state: failure(
        "Only an organisation admin can change watch areas. Ask your admin for access.",
      ),
    };
  }
  if (!context.organisation) {
    return { ok: false, state: failure("Your account is not attached to an organisation.") };
  }
  return { ok: true, profile: context.profile, organisation: context.organisation };
}

function parseBuffer(kind: string, value: string | undefined): number | null | "invalid" {
  if (kind !== "pipeline_corridor") return null;
  if (!value || value.trim() === "") return DEFAULT_BUFFER_M;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "invalid";
  const rounded = Math.round(parsed);
  if (rounded < MIN_BUFFER_M || rounded > MAX_BUFFER_M) return "invalid";
  return rounded;
}

export async function saveWatchAreaAction(formData: FormData): Promise<WatchAreaActionState> {
  const parsed = saveSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name"),
    kind: formData.get("kind"),
    buffer: formData.get("buffer")?.toString(),
    scanFrequencyDays: formData.get("scanFrequencyDays"),
    active: formData.get("active") === "on",
    geometry: formData.get("geometry")?.toString(),
  });

  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  if (parsed.data.id && !UUID.test(parsed.data.id)) {
    return failure("That watch area could not be identified.");
  }

  const bufferM = parseBuffer(parsed.data.kind, parsed.data.buffer);
  if (bufferM === "invalid") {
    return failure(`Buffer must be between ${MIN_BUFFER_M} m and ${MAX_BUFFER_M} m.`);
  }

  let geometryValue: unknown;
  try {
    geometryValue = JSON.parse(parsed.data.geometry);
  } catch {
    return failure("The shape data could not be read. Draw it again or re-import the file.");
  }

  const geometry = parseAreaGeometry(geometryValue);
  if (!geometry) {
    return failure("Only polygons and lines can be saved as watch areas.");
  }
  if (!geometryMatchesKind(parsed.data.kind, geometry)) {
    return failure("A pipeline corridor needs a line. Zones and facilities need a polygon.");
  }
  if (geometryVertices(geometry) < minimumVertices(parsed.data.kind)) {
    return failure(
      parsed.data.kind === "pipeline_corridor"
        ? "A corridor needs at least two points."
        : "A zone needs at least three points.",
    );
  }

  const auth = await authorised();
  if (!auth.ok) return auth.state;
  const organisationId = auth.organisation.id;

  const supabase = await createServerSupabase();
  if (!supabase) {
    return failure("Supabase is not connected. Add the credentials to .env.local and restart.");
  }

  const normalised = normaliseGeometry(geometry);
  const payload = {
    name: parsed.data.name,
    kind: parsed.data.kind,
    geom: geometryToWkt(normalised),
    buffer_m: bufferM,
    scan_frequency_days: parsed.data.scanFrequencyDays,
    active: parsed.data.active,
  };

  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("watch_areas")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("org_id", organisationId)
      .select("id");

    if (error) return failure(databaseMessage(error.message));
    if (!data || data.length === 0) return failure("That watch area could not be updated.");

    revalidatePath("/app/watch-areas");
    revalidatePath(`/app/watch-areas/${parsed.data.id}`);
    revalidatePath("/app/map");
    return { status: "success", message: "Watch area updated.", id: parsed.data.id };
  }

  const { data, error } = await supabase
    .from("watch_areas")
    .insert({ ...payload, org_id: organisationId, created_by: auth.profile.id })
    .select("id")
    .single<{ id: string }>();

  if (error) return failure(databaseMessage(error.message));
  if (!data) return failure("The watch area could not be created.");

  revalidatePath("/app/watch-areas");
  revalidatePath("/app/map");
  return { status: "success", message: "Watch area created.", id: data.id };
}

export async function setWatchAreaActiveAction(formData: FormData): Promise<WatchAreaActionState> {
  const id = formData.get("id")?.toString() ?? "";
  const active = formData.get("active")?.toString() === "true";

  if (!UUID.test(id)) return failure("That watch area could not be identified.");

  const auth = await authorised();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data, error } = await supabase
    .from("watch_areas")
    .update({ active })
    .eq("id", id)
    .eq("org_id", auth.organisation.id)
    .select("id");

  if (error) return failure(databaseMessage(error.message));
  if (!data || data.length === 0) return failure("That watch area could not be updated.");

  revalidatePath("/app/watch-areas");
  revalidatePath(`/app/watch-areas/${id}`);
  revalidatePath("/app/map");
  return {
    status: "success",
    message: active ? "Watch area reactivated." : "Watch area deactivated; it no longer uses quota.",
    id,
  };
}

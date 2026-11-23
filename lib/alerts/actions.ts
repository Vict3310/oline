"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ALERT_IMAGE_BUCKET,
  FIELD_PHOTO_TYPES,
  MAX_FIELD_PHOTO_BYTES,
} from "@/lib/alerts/constants";
import { canVerifyAlerts } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import { STATUS_LABELS } from "@/lib/map/constants";
import type { AlertStatus } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";

export type AlertActionState = {
  status: "success" | "error";
  message: string;
};

const verifySchema = z.object({
  alertId: z.string().uuid("Unknown alert."),
  status: z.enum(["new", "under_review", "confirmed", "false_alarm", "resolved"]),
  note: z.string().trim().max(2000, "Keep the note under 2,000 characters."),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

function optionalNumber(value: FormDataEntryValue | null): number | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function recordAudit(input: {
  actorId: string;
  orgId: string;
  action: string;
  entityId: string;
  metadata: Record<string, unknown>;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return;

  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for") ?? headerList.get("x-real-ip");
  const ip = forwarded?.split(",")[0]?.trim() ?? null;

  const { error } = await supabase.from("audit_log").insert({
    actor_id: input.actorId,
    org_id: input.orgId,
    action: input.action,
    entity: "alert",
    entity_id: input.entityId,
    metadata: input.metadata,
    ip,
  });

  if (error) console.error("[oline] could not write audit log", error);
}

export async function verifyAlertAction(formData: FormData): Promise<AlertActionState> {
  const parsed = verifySchema.safeParse({
    alertId: formData.get("alertId"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
    lat: optionalNumber(formData.get("lat")),
    lng: optionalNumber(formData.get("lng")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the verification form and try again.",
    };
  }

  const context = await getSessionContext();
  if (!context?.profile) {
    return { status: "error", message: "Your session ended. Sign in again to verify alerts." };
  }
  if (!canVerifyAlerts(context.profile.role)) {
    return {
      status: "error",
      message: "Your role is read only. Ask an organisation admin for analyst or field access.",
    };
  }
  if (!context.organisation) {
    return { status: "error", message: "Your account is not attached to an organisation." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      status: "error",
      message:
        "Supabase is not connected yet. Add the credentials to .env.local and restart the server.",
    };
  }

  const { data: alert } = await supabase
    .from("alerts")
    .select("id, status")
    .eq("id", parsed.data.alertId)
    .eq("org_id", context.organisation.id)
    .maybeSingle<{ id: string; status: AlertStatus }>();

  if (!alert) {
    return { status: "error", message: "That alert is not available to your organisation." };
  }

  const note = parsed.data.note;
  const statusChanged = alert.status !== parsed.data.status;

  const photoEntry = formData.get("photo");
  const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;

  if (statusChanged && note.length < 4) {
    return {
      status: "error",
      message: "Add a short note explaining the verification before changing the status.",
    };
  }

  if (!statusChanged && note.length < 4 && !photo) {
    return {
      status: "error",
      message: "Choose a different status, or add a note or field photo to record this review.",
    };
  }

  if (photo) {
    if (!(FIELD_PHOTO_TYPES as readonly string[]).includes(photo.type)) {
      return { status: "error", message: "Attach a JPEG, PNG or WebP photo." };
    }
    if (photo.size > MAX_FIELD_PHOTO_BYTES) {
      return { status: "error", message: "That photo is larger than 5 MB. Try a smaller image." };
    }
  }

  if (statusChanged) {
    const { data: updated, error } = await supabase
      .from("alerts")
      .update({ status: parsed.data.status })
      .eq("id", alert.id)
      .eq("org_id", context.organisation.id)
      .select("id");

    if (error) {
      console.error("[oline] could not update alert status", error);
      return { status: "error", message: "The alert could not be updated. Please try again." };
    }

    if (!updated || updated.length === 0) {
      return {
        status: "error",
        message: "The alert could not be updated. Your role may not allow this change.",
      };
    }
  }

  let photoAdded = false;
  let uploadFailed = false;

  if (photo) {
    const extension =
      photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
    const storagePath = `${context.organisation.id}/${alert.id}/${crypto.randomUUID()}.${extension}`;
    const storage = getServiceClient() ?? supabase;

    const { error: uploadError } = await storage.storage
      .from(ALERT_IMAGE_BUCKET)
      .upload(storagePath, await photo.arrayBuffer(), {
        contentType: photo.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("[oline] could not upload field photo", uploadError);
      uploadFailed = true;
    } else {
      const { error: imageError } = await supabase.from("alert_images").insert({
        alert_id: alert.id,
        kind: "field_photo",
        storage_path: storagePath,
        captured_at: new Date().toISOString(),
        source: "field_upload",
        uploaded_by: context.profile.id,
        byte_size: photo.size,
        lat: parsed.data.lat ?? null,
        lng: parsed.data.lng ?? null,
      });

      if (imageError) {
        console.error("[oline] could not attach field photo", imageError);
        uploadFailed = true;
      } else {
        photoAdded = true;
      }
    }
  }

  const eventAction = statusChanged ? "status_changed" : "note_added";

  if (statusChanged || note.length > 0) {
    const { error: eventError } = await supabase.from("alert_events").insert({
      alert_id: alert.id,
      actor_id: context.profile.id,
      action: eventAction,
      from_status: alert.status,
      to_status: parsed.data.status,
      note: note.length > 0 ? note : null,
    });
    if (eventError) console.error("[oline] could not write alert event", eventError);
  }

  if (photoAdded) {
    const { error: photoEventError } = await supabase.from("alert_events").insert({
      alert_id: alert.id,
      actor_id: context.profile.id,
      action: "photo_added",
      note: parsed.data.lat !== undefined && parsed.data.lng !== undefined
        ? `Field photo captured at ${parsed.data.lat}, ${parsed.data.lng}`
        : "Field photo added",
    });
    if (photoEventError) console.error("[oline] could not write photo event", photoEventError);

    await recordAudit({
      actorId: context.profile.id,
      orgId: context.organisation.id,
      action: "alert.photo_added",
      entityId: alert.id,
      metadata: {
        has_gps: parsed.data.lat !== undefined && parsed.data.lng !== undefined,
      },
    });
  }

  if (statusChanged) {
    await recordAudit({
      actorId: context.profile.id,
      orgId: context.organisation.id,
      action: "alert.status_changed",
      entityId: alert.id,
      metadata: { from: alert.status, to: parsed.data.status, note: note.length > 0 },
    });
  }

  revalidatePath("/app/alerts");
  revalidatePath(`/app/alerts/${alert.id}`);
  revalidatePath("/app/map");

  const parts: string[] = [];
  if (statusChanged) parts.push(`Status set to ${STATUS_LABELS[parsed.data.status]}.`);
  if (photoAdded) parts.push("Field photo attached.");
  if (uploadFailed) parts.push("The field photo could not be uploaded.");
  if (parts.length === 0) parts.push("Note added.");

  return {
    status: uploadFailed ? "error" : "success",
    message: parts.join(" "),
  };
}

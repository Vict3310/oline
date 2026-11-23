"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageOrganisation } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import { generateReport } from "@/lib/reports/generate";
import { createServerSupabase } from "@/lib/supabase/server";

export type ReportActionState = {
  status: "success" | "error";
  message: string;
  reportId?: string;
};

const schema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD dates."),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD dates."),
});

export async function generateReportAction(formData: FormData): Promise<ReportActionState> {
  const parsed = schema.safeParse({
    from: formData.get("from")?.toString() ?? "",
    to: formData.get("to")?.toString() ?? "",
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the dates." };
  }

  const context = await getSessionContext();
  if (!context?.profile || !context.organisation) {
    return { status: "error", message: "Your session ended. Sign in again." };
  }
  if (!canManageOrganisation(context.profile.role)) {
    return { status: "error", message: "Only an organisation admin can generate reports." };
  }

  try {
    const report = await generateReport({
      orgId: context.organisation.id,
      from: parsed.data.from,
      to: parsed.data.to,
      generatedBy: context.profile.id,
    });

    const supabase = await createServerSupabase();
    if (supabase) {
      await supabase.from("audit_log").insert({
        actor_id: context.profile.id,
        org_id: context.organisation.id,
        action: "report.generated",
        entity: "report",
        entity_id: report.id,
        metadata: { from: parsed.data.from, to: parsed.data.to, bytes: report.sizeBytes },
      });
    }

    revalidatePath("/app/reports");
    return {
      status: "success",
      message: `Report for ${parsed.data.from} to ${parsed.data.to} generated.`,
      reportId: report.id,
    };
  } catch (error) {
    console.error("[oline] report generation failed", error);
    return {
      status: "error",
      message: error instanceof Error ? error.message : "The report could not be generated.",
    };
  }
}

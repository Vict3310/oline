import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient } from "@/lib/supabase/service";

export type ReportRow = {
  id: string;
  periodStart: string;
  periodEnd: string;
  sizeBytes: number | null;
  generatedAt: string;
  downloadUrl: string | null;
};

type Row = {
  id: string;
  period_start: string;
  period_end: string;
  storage_path: string;
  size_bytes: number | null;
  generated_at: string;
};

export async function loadReports(
  supabase: SupabaseClient,
  orgId: string,
): Promise<ReportRow[]> {
  const { data, error } = await supabase
    .from("reports")
    .select("id, period_start, period_end, storage_path, size_bytes, generated_at")
    .eq("org_id", orgId)
    .order("generated_at", { ascending: false })
    .limit(30);

  if (error) {
    console.error("[oline] could not load reports", error);
    return [];
  }

  const rows = (data as Row[] | null) ?? [];
  const service = getServiceClient();

  return Promise.all(
    rows.map(async (row) => {
      let downloadUrl: string | null = null;
      if (service) {
        const { data: signed } = await service.storage
          .from("reports")
          .createSignedUrl(row.storage_path, 60 * 60);
        downloadUrl = signed?.signedUrl ?? null;
      }
      return {
        id: row.id,
        periodStart: row.period_start,
        periodEnd: row.period_end,
        sizeBytes: row.size_bytes,
        generatedAt: row.generated_at,
        downloadUrl,
      };
    }),
  );
}

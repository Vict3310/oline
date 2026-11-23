import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { storeAlertImage } from "@/lib/ingest/images";
import { ingestBatchSchema } from "@/lib/ingest/schema";

/**
 * The Python pipeline (pipeline/) writes this fixture from its own payload builder and a
 * pytest checks it stays current. Here the web side checks it still accepts that payload,
 * so a change on either side that breaks the other fails a test.
 */
const fixture: unknown = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../pipeline/tests/fixtures/sample-batch.json", import.meta.url)),
    "utf8",
  ),
);

describe("pipeline → ingest contract", () => {
  it("passes the ingest batch schema", () => {
    const parsed = ingestBatchSchema.safeParse(fixture);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    if (!parsed.success) return;
    const [alert] = parsed.data.alerts;
    expect(parsed.data.model_version).toBe("rules-v0");
    expect(alert?.type).toBe("illegal_refinery");
    expect(alert?.images.map((image) => image.kind)).toEqual(["before", "after", "heat"]);
  });

  it("sends images the server can decode and store", async () => {
    const uploads: { path: string; contentType: string }[] = [];
    const supabase = {
      storage: {
        from: () => ({
          upload: async (path: string, _body: Buffer, options: { contentType: string }) => {
            uploads.push({ path, contentType: options.contentType });
            return { error: null };
          },
        }),
      },
    } as unknown as SupabaseClient;

    const parsed = ingestBatchSchema.parse(fixture);
    for (const image of parsed.alerts[0]?.images ?? []) {
      const stored = await storeAlertImage(supabase, "org", "alert", image.kind, image.url_or_base64);
      expect(stored.error).toBeUndefined();
    }
    expect(uploads).toHaveLength(3);
    expect(uploads.every((upload) => upload.contentType === "image/png")).toBe(true);
  });
});

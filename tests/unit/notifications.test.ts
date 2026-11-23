import { describe, expect, it } from "vitest";
import { buildAlertEmail, buildSmsBody } from "@/lib/notifications/message";
import type { NotificationAlert } from "@/lib/notifications/types";

const alert: NotificationAlert = {
  id: "11111111-1111-4111-8111-111111111111",
  orgId: "22222222-2222-4222-8222-222222222222",
  areaId: null,
  type: "illegal_refinery",
  severity: "high",
  confidence: 0.82,
  summary: "New tank cluster inside a mangrove clearing.",
  detectedAt: "2026-11-20T10:00:00.000Z",
  distanceToAssetM: 420,
  released: true,
};

describe("notification copy", () => {
  it("keeps the SMS template under 300 characters and includes the AI caveat", () => {
    const body = buildSmsBody(alert, "Trans-Niger corridor with an extremely long descriptive name");
    expect(body.length).toBeLessThanOrEqual(300);
    expect(body).toContain("OLINE ALERT [HIGH]");
    expect(body).toContain("Unverified AI flag");
    expect(body).toContain("/a/11111111");
  });

  it("escapes customer text in the HTML email and includes the caveat", () => {
    const email = buildAlertEmail(
      { ...alert, summary: "<script>alert(1)</script>" },
      { areaName: "Trans-Niger", orgName: "Delta <Pipeline>", thumbnailUrl: null },
    );
    expect(email.subject).toContain("Possible illegal refinery");
    expect(email.text).toContain("AI flag");
    expect(email.html).not.toContain("<script>alert(1)</script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("Delta &lt;Pipeline&gt;");
  });
});

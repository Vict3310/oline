import { describe, expect, it } from "vitest";
import { alertRowsToCsv } from "@/lib/alerts/csv";
import { alertQueryString, parseAlertQuery } from "@/lib/alerts/filters";

describe("alert CSV export", () => {
  it("quotes cells and neutralises spreadsheet formulas", () => {
    const csv = alertRowsToCsv([
      {
        id: "a1",
        type: "oil_spill",
        severity: "high",
        status: "confirmed",
        confidence: 0.82,
        areaName: '=HYPERLINK("http://evil")',
        distanceToAssetM: 120,
        detectedAt: "2026-11-20T10:00:00.000Z",
        isDemo: false,
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"\'=HYPERLINK(""http://evil"")"');
    expect(csv).toContain('"Oil spill"');
    expect(csv).toContain('"82"');
    expect(csv).toContain('"Confirmed"');
    expect(csv).toContain('"no"');
  });
});

describe("alert query parsing", () => {
  it("falls back to safe defaults", () => {
    const query = parseAlertQuery({});
    expect(query.filters).toEqual({
      days: "all",
      severity: "all",
      type: "all",
      status: "all",
      area: null,
    });
    expect(query.sort).toBe("detected_at");
    expect(query.dir).toBe("desc");
    expect(query.page).toBe(1);
  });

  it("ignores unknown enum values and serialises valid filters", () => {
    const query = parseAlertQuery({
      days: "30",
      severity: "critical",
      type: "nope",
      status: "confirmed",
      sort: "confidence",
      dir: "asc",
      page: "2",
    });

    expect(query.filters.severity).toBe("critical");
    expect(query.filters.type).toBe("all");
    expect(query.filters.status).toBe("confirmed");
    expect(query.page).toBe(2);
    expect(alertQueryString(query)).toBe(
      "days=30&severity=critical&status=confirmed&sort=confidence&dir=asc&page=2",
    );
  });
});

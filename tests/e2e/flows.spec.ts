import { expect, test } from "@playwright/test";
import {
  accounts,
  alertReleased,
  alertStatus,
  cleanupAlert,
  cleanupIngestKey,
  cleanupSignup,
  createAlertFixture,
  createIngestKey,
  deltaAreaId,
  password,
  serviceClient,
  sign,
} from "./helpers";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 });
}

test("a new organisation can sign up and lands in the approval gate", async ({ page }) => {
  const email = `e2e-signup-${Date.now()}@example.com`;
  const orgName = `E2E Hardening ${Date.now()}`;

  try {
    await page.goto("/signup");
    await page.locator("#signup-org").fill(orgName);
    await page.locator("#signup-name").fill("E2E Operator");
    await page.locator("#signup-email").fill(email);
    await page.locator("#signup-phone").fill("+234 800 000 0000");
    await page.locator("#signup-password").fill("E2E-hardening-2026!");
    await page.locator("#signup-confirm").fill("E2E-hardening-2026!");
    await page.locator("#signup-terms").check();
    await page.getByRole("button", { name: /create organisation/i }).click();

    await expect(
      page.getByText(/pending review|check your email|under review/i).first(),
    ).toBeVisible({ timeout: 25_000 });
  } finally {
    await cleanupSignup(email);
  }
});

test("login reaches the workspace", async ({ page }) => {
  await login(page, accounts.orgAdmin);
  await expect(page).toHaveURL(/\/app(\/|$)/);
  await expect(page.getByRole("navigation", { name: "Workspace" })).toBeVisible();
});

test("an analyst verifies an alert", async ({ page }) => {
  const alertId = await createAlertFixture({
    released: true,
    status: "new",
    summary: "E2E verification fixture: pipeline tap beside the corridor.",
  });

  try {
    await login(page, accounts.analyst);
    await page.goto(`/app/alerts/${alertId}`);

    await page.getByLabel("Confirmed", { exact: true }).check();
    await page.locator("textarea[name='note']").fill("E2E field check: staining and a hose were visible.");
    await page.getByRole("button", { name: /save verification/i }).click();

    await expect(page.getByRole("status").filter({ hasText: /Status set to Confirmed/i })).toBeVisible();
    expect(await alertStatus(alertId)).toBe("confirmed");
  } finally {
    await cleanupAlert(alertId);
  }
});

test("staff releases a detection to the customer", async ({ page }) => {
  const summary = `E2E release fixture ${Date.now()}`;
  const alertId = await createAlertFixture({
    released: false,
    detectedAt: "2020-01-01T00:00:00.000Z",
    summary,
  });

  try {
    await page.goto("/login");
    await page.locator("#login-email").fill(accounts.staff);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(/\/admin/, { timeout: 45_000 });

    await page.goto("/admin/review");
    await expect(page.locator(".review-item").first()).toBeVisible();
    await page.locator(".review-item").first().click();
    await expect(page.locator(".review-summary textarea").first()).toHaveValue(summary);
    await page.getByRole("button", { name: /^release/i }).click();

    await expect(page.getByText(/Released to the organisation/i)).toBeVisible({ timeout: 30_000 });
    expect(await alertReleased(alertId)).toBe(true);
  } finally {
    await cleanupAlert(alertId);
  }
});

test("the ingest API accepts a signed alert batch", async ({ request }) => {
  const { id: keyId, key } = await createIngestKey();
  let alertId: string | null = null;

  try {
    const areaId = await deltaAreaId();
    const body = JSON.stringify({
      model_version: "e2e-hardening",
      alerts: [
        {
          area_id: areaId,
          type: "pipeline_tap",
          severity: "high",
          confidence: 0.91,
          lon: 6.72335,
          lat: 4.78307,
          distance_to_asset_m: 180,
          detected_at: new Date().toISOString(),
          summary: "E2E ingest fixture: fresh access track in the corridor.",
          images: [],
        },
      ],
    });

    const response = await request.post("/api/ingest/alerts", {
      headers: {
        Authorization: `Bearer ${key}`,
        "X-Oline-Signature": `sha256=${sign(body, key)}`,
        "Content-Type": "application/json",
      },
      data: body,
    });

    expect(response.status()).toBe(200);
    const json = (await response.json()) as { created: string[]; merged: string[] };
    expect(json.created.length + json.merged.length).toBe(1);
    alertId = json.created[0] ?? json.merged[0] ?? null;
    expect(alertId).not.toBeNull();

    if (alertId) {
      const { data } = await serviceClient()
        .from("alerts")
        .select("released, raw")
        .eq("id", alertId)
        .maybeSingle<{ released: boolean; raw: Record<string, unknown> }>();
      expect(data?.released).toBe(false);
    }
  } finally {
    if (alertId) await cleanupAlert(alertId);
    await cleanupIngestKey(keyId);
  }
});

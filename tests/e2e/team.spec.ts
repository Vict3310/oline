import { expect, test, type Page } from "@playwright/test";
import { accounts, deltaOrgId, password, serviceClient } from "./helpers";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 });
}

test("an org admin invites, revokes and changes roles on the team page", async ({ page }) => {
  const service = serviceClient();
  const orgId = await deltaOrgId();
  const inviteEmail = `e2e-team-${Date.now()}@example.com`;

  const { data: analyst } = await service
    .from("profiles")
    .select("id, full_name, role")
    .eq("org_id", orgId)
    .eq("role", "analyst")
    .limit(1)
    .maybeSingle<{ id: string; full_name: string | null; role: string }>();

  try {
    await login(page, accounts.orgAdmin);
    await page.goto("/app/team");

    await expect(page.getByRole("heading", { name: "Team", level: 1 })).toBeVisible();
    await expect(page.locator("tbody tr").first()).toBeVisible();

    // Invite → pending row.
    await page.locator("#invite-email").fill(inviteEmail);
    await page.locator("#invite-role").selectOption("viewer");
    await page.getByRole("button", { name: /send invite/i }).click();

    const pendingRow = page.locator("tbody tr", { hasText: inviteEmail });
    await expect(pendingRow).toBeVisible({ timeout: 15_000 });

    // Revoke → row disappears.
    page.once("dialog", (dialog) => dialog.accept());
    await pendingRow.getByRole("button", { name: /revoke/i }).click();
    await expect(page.locator("tbody tr", { hasText: inviteEmail })).toHaveCount(0, { timeout: 15_000 });

    const { data: revoked } = await service
      .from("invites")
      .select("id")
      .eq("org_id", orgId)
      .eq("email", inviteEmail);
    expect(revoked ?? []).toHaveLength(0);

    // Role change and restore.
    if (analyst) {
      const memberRow = page.locator("tbody tr", { hasText: accounts.analyst });
      await expect(memberRow).toBeVisible();
      const roleSelect = memberRow.locator("select[aria-label^='Role for']");

      await roleSelect.selectOption("viewer");
      await memberRow.getByRole("button", { name: /^save$/i }).click();
      await expect(
        page.locator('.admin-control-message[role="status"]', { hasText: /now viewer/i }),
      ).toBeVisible({ timeout: 15_000 });

      const { data: changed } = await service
        .from("profiles")
        .select("role")
        .eq("id", analyst.id)
        .single<{ role: string }>();
      expect(changed?.role).toBe("viewer");

      await roleSelect.selectOption("analyst");
      await memberRow.getByRole("button", { name: /^save$/i }).click();
      await expect(
        page.locator('.admin-control-message[role="status"]', { hasText: /now analyst/i }),
      ).toBeVisible({ timeout: 15_000 });
    }
  } finally {
    await service.from("invites").delete().eq("org_id", orgId).eq("email", inviteEmail);
    if (analyst) {
      await service.from("profiles").update({ role: "analyst" }).eq("id", analyst.id);
    }
  }
});

test("a member cannot reach the team page and updates their own profile name", async ({ page }) => {
  const service = serviceClient();
  const { data: list } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  const authUser = list?.users.find((user) => user.email === accounts.analyst);
  if (!authUser) throw new Error("The seeded analyst account is missing; run npm run seed.");

  const { data: profile } = await service
    .from("profiles")
    .select("id, full_name")
    .eq("id", authUser.id)
    .single<{ id: string; full_name: string | null }>();

  const original = profile?.full_name ?? null;
  const updatedName = `E2E Analyst ${Date.now()}`;

  try {
    await login(page, accounts.analyst);

    await page.goto("/app/team");
    await page.waitForURL(/\/app$/, { timeout: 15_000 });
    await expect(page.locator(".app-nav a", { hasText: "Team" })).toHaveCount(0);

    await page.goto("/app/profile");
    await expect(page.getByRole("heading", { name: /your profile/i, level: 1 })).toBeVisible();

    await page.locator("#profile-name").fill(updatedName);
    await page.getByRole("button", { name: /save details/i }).click();
    await expect(
      page.locator('.admin-control-message[role="status"]', { hasText: /profile updated/i }),
    ).toBeVisible({ timeout: 15_000 });

    const { data: saved } = await service
      .from("profiles")
      .select("full_name")
      .eq("id", authUser.id)
      .single<{ full_name: string | null }>();
    expect(saved?.full_name).toBe(updatedName);
  } finally {
    if (profile) {
      await service.from("profiles").update({ full_name: original }).eq("id", profile.id);
    }
  }
});

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { accounts, password } from "./helpers";

test("public pages pass the WCAG AA axe scan", async ({ page }) => {
  for (const path of ["/", "/login"]) {
    await page.goto(path);

    if (path === "/") {
      // The landing page reveals sections with GSAP. Walk the page so axe
      // checks the final visible state rather than pre-animation opacity 0.
      await page.evaluate(async () => {
        const step = window.innerHeight * 0.75;
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(800);
    }

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      // These two blocks use mix-blend-mode: difference over imagery; axe
      // cannot compute their rendered colours and reports the raw white/paper pair.
      .exclude(".projects-head")
      .exclude(".project-copy")
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious, `${path}: ${JSON.stringify(serious, null, 2)}`).toEqual([]);
  }
});

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("public and workspace pages do not overflow horizontally", async ({ page }) => {
    for (const path of ["/", "/login"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, path).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }

    await page.goto("/login");
    await page.locator("#login-email").fill(accounts.orgAdmin);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 });

    for (const path of ["/app", "/app/alerts"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, path).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }
  });
});

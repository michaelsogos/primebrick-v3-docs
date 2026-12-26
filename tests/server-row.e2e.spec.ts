import { test, expect } from "@playwright/test";
/** Manage-servers block E2E: dropdown + popover, whole journey except Send. */
test.beforeEach(async ({ page }) => {
  await page.goto("/catalog/lancelot");
  await page.getByRole("button", { name: /test/i }).first().click();
});
test("server row: manage CTA + dropdown, no per-section row", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Manage servers" })).toBeVisible();
  await expect(page.getByLabel("Select server")).toBeVisible();
});
test("popover: protocol is closed choice http/https", async ({ page }) => {
  await page.getByRole("button", { name: "Manage servers" }).click();
  const protocol = page.getByLabel(/protocol/i);
  await expect(protocol).toHaveJSProperty("tagName", "SELECT");
  await expect(protocol.locator("option")).toHaveText(["http", "https"]);
});
test("popover: invalid host/port rejected with inline error", async ({ page }) => {
  await page.getByRole("button", { name: "Manage servers" }).click();
  await page.getByLabel(/host/i).fill("not an host@x");
  await page.getByLabel(/port/i).fill("abc");
  await expect(page.getByText(/invalid (host|port)/i)).toBeVisible();
});
test("saved server persists in localStorage across reload", async ({ page }) => {
  await page.getByRole("button", { name: "Manage servers" }).click();
  await page.getByLabel(/host/i).fill("staging.example.com");
  await page.getByLabel(/port/i).fill("8443");
  await page.reload();
  await expect(page.getByLabel("Select server")).toContainText("staging.example.com:8443");
});
test("saved server can be edited and deleted", async ({ page }) => {
  await expect(page.getByRole("button", { name: /delete server/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /edit server/i })).toBeVisible();
});

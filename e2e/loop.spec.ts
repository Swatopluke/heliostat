import { expect, test } from "@playwright/test";

test("full loop: deploy, build, launch, arrive, persist", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/?seed=Pelagos");

  // tutorial path: deploy at home
  await page.getByRole("button", { name: /Deploy habitat/ }).click();
  await expect(page.getByText("habitat", { exact: false }).first()).toBeVisible();

  // build the survival chain through the deck
  for (const name of ["Reactor", "O₂ plant", "CO₂ scrubber", "Water recycler", "Farm", "Heat radiator", "Mine", "Radiation shield"]) {
    await page.getByRole("button", { name, exact: true }).click();
  }

  // launch to the moon
  await page.getByRole("button", { name: /Send ship to/ }).click();

  // fast-forward until the mission resolves
  await page.getByRole("button", { name: "24×" }).click();
  await expect(page.getByText(/Mission complete|Colony lost/)).toBeVisible({ timeout: 60_000 });

  // persistence: reload and continue from the checkpoint
  await page.reload();
  await expect(page.getByText(/Mission complete|Colony lost/)).toBeVisible({ timeout: 10_000 });

  expect(errors).toEqual([]);
});
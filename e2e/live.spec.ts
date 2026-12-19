import { test, expect } from "@playwright/test";

const LIVE = "https://swatopluke.github.io/heliostat";

test("deployed build plays the full loop", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${LIVE}/?seed=Pelagos`);
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: /Deploy/ }).click();
  await page.waitForTimeout(600);
  for (const name of ["Reactor", "O₂ plant", "CO₂ scrubber", "Water recycler", "Farm", "Heat radiator", "Mine", "Radiation shield"]) {
    await page.getByRole("button", { name, exact: false }).first().click();
  }
  await page.getByRole("button", { name: "24×" }).click();
  await page.getByRole("button", { name: /Send ship to/ }).click();
  await expect(page.getByText(/Mission complete|Colony lost/)).toBeVisible({ timeout: 90000 });
  expect(errors).toEqual([]);
});

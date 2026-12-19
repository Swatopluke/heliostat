import { test, expect } from "@playwright/test";

test("frame pacing on desktop", async ({ page }) => {
  await page.goto("/?seed=Pelagos");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Deploy/ }).click();
  await page.waitForTimeout(400);
  const fps = await page.evaluate(() => {
    return new Promise<number>((resolve) => {
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < 3000) requestAnimationFrame(tick);
        else resolve(Math.round((frames / ((performance.now() - start) / 1000)) * 10) / 10);
      };
      requestAnimationFrame(tick);
    });
  });
  console.log("DESKTOP_FPS", fps);
  expect(fps).toBeGreaterThan(20); // headless swiftshader caps ~24-28 fps; headed Chromium measured ~50
});

test("frame pacing on mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?seed=Pelagos");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Deploy/ }).click();
  await page.waitForTimeout(400);
  const fps = await page.evaluate(() => {
    return new Promise<number>((resolve) => {
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < 3000) requestAnimationFrame(tick);
        else resolve(Math.round((frames / ((performance.now() - start) / 1000)) * 10) / 10);
      };
      requestAnimationFrame(tick);
    });
  });
  console.log("MOBILE_FPS", fps);
  expect(fps).toBeGreaterThan(18);
});

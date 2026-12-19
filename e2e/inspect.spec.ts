import { test } from "@playwright/test";

test("inspect desktop + mobile", async ({ page }, info) => {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const mobile = info.project.name === "mobile";
  await page.setViewportSize({ width: mobile ? 390 : 1280, height: mobile ? 844 : 800 });
  await page.goto("/?seed=Pelagos");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Deploy/ }).click().catch(() => {});
  await page.waitForTimeout(800);
  for (const n of ["Reactor", "O₂ plant", "CO₂ scrubber", "Water recycler", "Farm", "Heat radiator", "Mine", "Radiation shield"]) {
    await page.getByRole("button", { name: n, exact: false }).first().click().catch(() => {});
  }
  const data = await page.evaluate(() => {
    const r = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { text: (e.textContent || "").trim().slice(0, 120), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    return {
      viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
      docScrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
      canvas: r("#sky"),
      panel: r("#panel"),
      hud: r("#hud"),
      clock: r("#clock"),
      deploy: r("#deploy"),
      launch: r("#launch"),
      overflowX: document.documentElement.scrollWidth > innerWidth,
      text: (document.querySelector("#panel")?.textContent || "").replace(/\s+/g, " ").slice(0, 900),
    };
  });
  console.log("INSPECT", JSON.stringify(data, null, 1));
  console.log("ERRS", JSON.stringify(errs.slice(0, 5)));
});

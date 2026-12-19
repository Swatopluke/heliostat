import { test } from "@playwright/test";

test("visual audit desktop+mobile", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  await page.setViewportSize({ width: mobile ? 390 : 1280, height: mobile ? 844 : 800 });
  await page.goto("/?seed=Pelagos");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Deploy/ }).click().catch(() => {});
  await page.waitForTimeout(600);
  for (const n of ["Reactor", "O₂ plant", "CO₂ scrubber", "Water recycler", "Farm", "Heat radiator", "Mine", "Radiation shield"]) {
    await page.getByRole("button", { name: n, exact: false }).first().click().catch(() => {});
  }
  const r = await page.evaluate(() => {
    const c = document.querySelector("#sky") as HTMLCanvasElement;
    let painted = 0, nonBlack = 0, colors = new Set<string>();
    if (c && c.width && c.height) {
      const g = c.getContext("2d")!;
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4 * 97) {
        painted++;
        if (d[i] + d[i+1] + d[i+2] > 24) nonBlack++;
        if (colors.size < 400) colors.add(`${d[i]},${d[i+1]},${d[i+2]}`);
      }
    }
    const small: {t:string,w:number,h:number}[] = [];
    document.querySelectorAll<HTMLElement>("button").forEach((b) => {
      const r = b.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.width < 40 || r.height < 36)) small.push({ t: (b.textContent||"").trim().slice(0,24), w: Math.round(r.width), h: Math.round(r.height) });
    });
    const overlaps: string[] = [];
    const btns = Array.from(document.querySelectorAll<HTMLElement>("button"));
    for (let i = 0; i < btns.length; i++) for (let j = i+1; j < btns.length; j++) {
      const a = btns[i].getBoundingClientRect(), b = btns[j].getBoundingClientRect();
      if (a.width && b.width && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2)
        overlaps.push(`${(btns[i].textContent||"").slice(0,12)} / ${(btns[j].textContent||"").slice(0,12)}`);
    }
    const clipped = Array.from(document.querySelectorAll<HTMLElement>("button, p, h2, dd, dt")).filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && e.scrollWidth > r.width + 2 && getComputedStyle(e).overflow !== "visible";
    }).slice(0, 6).map((e) => (e.textContent||"").trim().slice(0, 30));
    return {
      canvas: { w: c.width, h: c.height, sampled: painted, nonBlackPct: +(100 * nonBlack / painted).toFixed(1), distinctColors: colors.size },
      smallTargets: small.slice(0, 8),
      overlaps: overlaps.slice(0, 8),
      clippedText: clipped,
      dpr: devicePixelRatio,
    };
  });
  console.log("AUDIT_" + (mobile ? "MOBILE" : "DESKTOP"), JSON.stringify(r));
});

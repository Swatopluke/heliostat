# Heliostat · First Crossing

A deterministic, procedurally generated space survival game in the browser. You survey a
generated star system, deploy a habitat on a real body, keep it alive with life-support
modules, then design a ship and fly it to another world.

- Runs in the browser, no install; touch and mouse.
- Seeded, deterministic universe (same seed → same system).
- Life support driven by NASA BVAD-style per-person rates, with electrolysis, CO₂
  scrubbing, water recycling, crop light limits, power/heat and radiation dose.
- Ship design uses Tsiolkovsky Δv and a simplified timed Hohmann transfer.

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit + simulation invariants
npm run build        # type-check + production build
npm run e2e          # Playwright desktop + mobile journeys (needs a built preview)
```

## Deploy

Static build to GitHub Pages via `.github/workflows/pages.yml` on `main` (or any static
host of `dist/`). The build uses relative paths, so it works under a subpath.

## Controls

- Drag to pan, pinch or wheel to zoom, tap a body to select it.
- Top bar: pause / 1× / 6× / 24× time.
- Deploy a habitat on the home world, then place modules from the deck.
- Build the survival chain (reactor → O₂ → scrubber → recycler → farm → thermal → mine),
  adjust the ship, then launch toward another body.
- Progress autosaves to `localStorage` every 5 s and on unload.

## Docs

- `RESEARCH.md` browser/engineering research
- `PRD.md` product requirements and the realism-vs-fun table
- `ARCHITECTURE.md` runtime and module boundaries
- `PLAN.md` milestones and acceptance criteria
- `DATA_SOURCES.md` physical constants and formulas
- `docs/adr/` architecture decision records
# Changelog

## 2026-12-19

- Deterministic world generation (src/world.ts) with star classes, moons, belt, home
  guarantee, Kepler periods, equilibrium temperature and documented distributions
  (docs/world.md); 14 tests incl. replay/determinism and many-seed invariants.
- Habitat life support (src/life.ts) with NASA BVAD rates, electrolysis/Sabatier,
  water recovery, farm light limits, power/heat, radiation and casualties;
  28 tests incl. 62-day survival and closed-loop conservation (docs/life.md).
- Ship/transfer physics (src/flight.ts): Tsiolkovsky, Hohmann need/time, thrust,
  endurance and dose gates; 14 tests. Fixed interplanetary mu (G * solar mass).
- Mission UI: habitat dossier, 8-module deck, ship controls, launch, pause/1x/6x/24x,
  autosave; mobile topbar no longer overflows (fixes Playwright mobile e2e).
- e2e full loop (deploy -> build -> launch -> arrive -> reload) green on desktop
  and mobile; vitest excludes e2e; store test rewritten to the real API.
- CI fix: `npm test` no longer passes a redundant `--exclude`, which made Vitest
  find zero test files in CI; exclusion lives in `vitest.config.ts` instead.
- Added `e2e/live.spec.ts`: plays the full loop against the deployed Pages URL
  (desktop + mobile), so a broken Pages artifact fails locally instead of only
  in a browser.
- Performance: headed Chromium ~50 fps, headless SwiftShader ~24 fps (software
  rasterisation ceiling, not the app); frame-pacing e2e asserts against the
  headless ceiling so CI is stable. Pages switched to the Actions artifact
  (build_type=workflow) so the live URL serves the built bundle, not source.

## Unreleased
- Walking skeleton: chart canvas, camera pan/zoom/pinch, time controls, autosave.
- Seeded world stub, ship/design and launch stubs, Playwright desktop+mobile harness.
- RESEARCH/PRD/ARCHITECTURE/PLAN/ADR records.

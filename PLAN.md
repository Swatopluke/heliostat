# Heliostat implementation plan

Goal: one complete, replayable crossing. Architecture: DOM/Canvas chart, authoritative typed worker, static delivery. Stack: TS, Vite, Vitest, Playwright. For each row: author red check, observe, implement, rerun targeted check then build and commit on main. Integrate pure modules before exposing controls. Capture desktop and touch views at milestones; do not confuse emulation with device tests.

Step / goal | Files | Acceptance | Test
---|---|---|---
M1 ticking chart | index.html, src/{model,main,worker}.ts, package.json, tsconfig.json, .github/workflows/pages.yml | worker clock, pause, gestures, static URL | build, open built page and pan, check time stops
M2 reproduce system | src/world{,.test}.ts | seed stable, positive finite bodies, satellite and belt | npm test -- world; Earth period fixture
M2 project | src/chart.ts, src/sky.ts | distinguish orbits and surface detail | inspect two widths, zoom and recenter
M3 settle | src/game.ts, src/main.ts | site facts correspond to installed cabin, reject giant | e2e/loop.spec.ts
M4 deck | src/life{,.test}.ts, src/deck.ts | placement costs material, running modules visible | test balances then place via tap
M5 survival | src/worker.ts, src/game.test.ts | air, food, water, thermal, dose respond to time | replay, loss, conservation and long-warp tests
M6 route | src/flight{,.test}.ts | thrust, mass, fuel, range, life support gate | rocket fixture and invalid launch
M6 expedition | src/game.ts, src/main.ts | depart, coast, reach second body | e2e/loop.spec.ts
M7 continue | src/store.ts, public/, src/style.css | checkpoint, paused restore, offline support and guidance | reload and offline test
M8 verify | e2e/, README.md, CHANGELOG.md, docs/QA.md | measured budgets, live site, regression cases | npm test; npm run build; npm run e2e; hardware and novice playtest separately

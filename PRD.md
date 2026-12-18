# Heliostat • First crossing

**Experience.** Feel responsible for the people under a thin roof, then confident enough to send one over the horizon. Designed for systems players curious about space, in short touch sessions or a long desktop run. Pillars: see consequences on the machine; units before abstract scores; reversible planning, consequential time; replayable seeds.

## Which game to build first?
Judgments, 1 weak to 5 strong. Solo means inexpensive to ship.

Mode | Immediate loop | Survival | Touch | Solo | Connects scales
---|---:|---:|---:|---:|---:
Surface habitat |5|5|5|4|5
Station |4|5|4|4|4
Planet development |3|3|4|2|4
Ship |5|4|3|3|4
4X |3|2|2|1|5

Station-first loses most of the gravity and climate decision. Ship-first asks players to optimize before they have somewhere to go. Planet-first hides individual failures; diplomacy multiplies state. Choose a surface habitat plus one expedition. System → body → deck and back is the smallest multi-scale game that connects them all.

## First run and design review
* Goal (lens 32): select a world and get one pilot to a second body with the base alive. Start paused; next-action text changes with state. Test whether a novice can name that goal within two minutes without a manual.
* Choice (39): abundant light or a shallow well? Reserve a slot for shielding or food? Compare facts before landing. Allow rebuilding without restarting.
* Feedback (63): working units report flows on the plan. A falling air reserve needs both a warning and a named remedy. Speed up only after checking power.
* Economy (52): finite deck space and construction material, power shared across production. Surface extraction should enable recovery. No arbitrary research wait.
* Progress (55): complete a visible habitat, assemble engine/tank/supplies, watch crossing, persist arrival. The meta loop is a harder starting site or a different seed, not accumulating permanent bonuses.
* Test (103): exercise failure, recovery, flight and replay. Automation checks mechanics, not comprehension.

## Scope in priority order
MVP: seeded primary, rocky/giant worlds, moons and belt; navigable orbits; one landable base, aggregate crew, life support and death, material extraction; one modular ship, a timed one-way expedition; pause, speed, guidance, local checkpoint, offline shell. Bodies are landing sites, not terrain tiles. V1: multiple bases and routes, surface projects, deeper mining and terraforming, more systems. Later: a generated galaxy, independent stations and cities, trade and factions. Non-goals now: combat, multiplayer, crew pathfinding, n-body integration, 3D terrain walks, engineering-grade dosimetry, cash shop.

## Simulation contract and realism vs fun
Units and numerical parameters are normative in [the data ledger](DATA_SOURCES.md), including generator distributions and explicit invented coefficients. All rates advance on the same integer hour even when the base is off-screen.

System | Calculated | Abstraction and reason
---|---|---
World | g=GM/R², escape=√(2GM/R), flux=L/a² in Earth units, equilibrium T∝[flux(1−A)]^¼ K | simple atmosphere retention, greenhouse offset, magnetic flag; no climate solver
Hierarchy | seed → star mass/class → luminosity and temperate band ∝√L → ordered axes, radii, masses → satellites and belt → visual noise | bias for one viable rocky pair; compact objects as hazardous scenarios, not an unbiased survey
Orbit | P=2π√(a³/μ), phase advances 2πt/P | circular paths, exaggerated icons and spacing for selection
Air | crew × kg per person-day /24, gas partial pressure nRT/V, water splitting and carbon capture | one mixed cabin, buffer gas, no leaks or pipe pathfinding
Water/food | recovery fraction × wastewater, edible yield × area × light | daily averages avoid a crop calendar
Power/heat | battery kWh += net kW × h within capacity; ΔT = net thermal energy / effective heat capacity | pooled bus and thermostat, not CFD
Health | dose += shielded mSv/day /24; exposure and low gravity affect crew | risk meter and casualties, not medical prediction
Ship | Δv=Isp g₀ ln(wet/dry), thrust/weight, transfer time π√(aₜ³/μ) | lumped departure and insertion allowances; fixed supply packs, no piloting

## Interaction & gates
Desktop: map and inspector, wheel, drag, click, keyboard pause and view shortcuts. Phone: map then selection, thumb-sized buttons, pinch, drag, tap, hold, scroll for secondary data. Native controls duplicate precision targets. Save a paused-resumable checkpoint and load without a server. Explicit restart for colony loss.

Targets: public HTTPS, Chrome/Firefox/Safari desktop and Android Chrome/iOS Safari, no runtime errors; uninterrupted full loop on both Playwright sizes. Aim 60 fps desktop, ≥30 on mid-range phone through 15 minutes without throttling, worker burst <8 ms p95, <150 KiB compressed initial transfer, interactive <3 s on fast 4G, bounded sprite cache and DPR. Report emulation separately from hardware. Risks: runaway warp (bounded steps, pause), unwinnable starts (recommended pair), stale offline worker (version shell), scope creep (arrival ends campaign). See ADRs for mitigation.

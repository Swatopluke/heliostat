# Data sources and constants

Every number the simulation or generator uses is listed here with its source and the
role it plays. Values marked **tuned** are game-balance choices, not measurements; they
are labelled so they can be changed without pretending to be physics.

## 1. Physical constants

| Constant | Value | Source | Use |
|---|---|---|---|
| Gravitational constant G | 6.67430e-11 m³ kg⁻¹ s⁻² | PDG 2023 review, astrophysical constants (`pdg.lbl.gov/2023/reviews/rpp2023-rev-astrophysical-constants.pdf`) | gravity, escape velocity, orbits |
| Standard gravity g₀ | 9.80665 m/s² (exact) | NIST / ISO definition; Earth fact sheet `nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html` | Tsiolkovsky, thrust-to-weight |
| Solar mass M☉ | 1.98841(4)e30 kg | PDG 2023 | interplanetary Δv |
| Solar luminosity L☉ | 3.828e26 W | PDG 2023; Sun fact sheet `nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html` | habitable zone, flux |
| Solar effective temperature | 5772 K (exact nominal) | PDG 2023 | star colour/temperature |
| Solar radius | 6.957e8 m (nominal) | PDG 2023 | star size display |
| Solar constant S☉ | 1361 W m⁻² (exact nominal) | PDG 2023 | equilibrium temperature |
| Earth mass | 5.9722e24 kg | NSSDC Earth fact sheet | home body |
| Earth mean radius | 6.371e6 m | NSSDC Earth fact sheet | home body |
| Earth surface gravity | 9.80665 m/s² | NSSDC Earth fact sheet; Wikipedia "Earth (planet)" | reference g |
| Earth escape velocity | 11.186 km/s | Wikipedia "Escape velocity"; NSSDC | reference escape |
| Moon mass / radius | 7.342e22 kg / 1.7374e6 m | NASA fact sheets (`nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html`) | moon fixture in tests |
| Moon surface gravity | 1.62 m/s² | NASA moon fact sheet | moon fixture |

## 2. Life support (NASA BVAD, human needs and effluents mass balance)

Source: NASA, *Human Needs and Effluents Mass Balance*, BVAD-era summary
(`ntrs.nasa.gov/api/citations/20100040625/downloads/20100040625.pdf?attachment=true`),
based on an average metabolic rate of **136.7 W/person** (11,200 BTU/person/day) and a
respiration quotient of **0.87**. Also summarized in `ntrs.nasa.gov/.../20040142383` and
`.../20160005782` (Table 1, kg/CM-d).

Per person per day, in the mass balance above:

| Stream | kg/day |
|---|---|
| Oxygen consumed | 0.84 |
| Carbon dioxide produced | 1.00 |
| Food solids | 0.62 |
| Water in food | 1.15 |
| Food preparation water | 0.76 |
| Respiration and perspiration water | 2.28 |
| Drink water | 1.62 |
| Metabolized water | 0.35 |
| Hand/face wash water | 4.09 |
| Urine | 1.50 |
| Urine flush water | 0.50 |
| Feces water | 0.091 |
| Shower water | 2.73 |
| Urinal flush | 0.49 |
| Clothes wash water | 12.50 |
| Sweat solids | 0.018 |
| Urine solids | 0.059 |
| Feces solids | 0.032 |
| Dish wash water | 5.45 |
| **Total** | **30.60** |

The game models the **closure-relevant** subset and uses these as the crew demand:

- O₂ consumption 0.84 kg/person-day (air revitalization load).
- CO₂ production 1.00 kg/person-day (scrubber load).
- Food 0.62 kg solids/person-day (farm load; water for food is handled by the water loop).
- Potable/drink water 1.62 + metabolized 0.35 kg/person-day; hygiene and laundry water are
  aggregated into the recycler load (the 30.60 kg total is the full BVAD sum; the game's
  water loop uses the drink/metabolized fraction plus a hygiene multiplier, **tuned** so a
  100%-recycled habitat is not trivially free).
- Metabolic heat 136.7 W/person → the heat radiator must reject crew heat plus process
  waste heat (**tuned** overhead for equipment).

**Documented simplification:** the game does not model each hygiene stream separately, does
not model trace-contaminant buildup, and uses a single mixed cabin volume. The full 30.60 kg
total is reported in the UI as the ecological footprint of the crew, not as a direct pump rate.

## 3. Orbits and transfer

| Relation | Form | Source | Use |
|---|---|---|---|
| Keplerian period | T = 2π√(a³/μ) | standard two-body; `orbital-mechanics.space/orbital-maneuvers/hohmann-transfer.html` | circular orbit display |
| Hohmann Δv (coplanar, tangent) | |v_p − v_1| + |v_2 − v_a|, v = √(μ(2/r − 1/a)) | `orbital-mechanics.space` | ship route requirement |
| Transfer time | half ellipse: π√(a_t³/μ) | same | transit duration |
| Escape velocity | v_e = √(2GM/R) | Wikipedia "Escape velocity" | ship/moon feasibility |
| Tsiolkovsky | Δv = I_sp·g₀·ln(m₀/m_f) | Wikipedia "Tsiolkovsky rocket equation"; NASA ideal rocket equation page | ship capability |

Ship parameters in the prototype (all **tuned**, chosen to make the first crossing solvable):

- Dry mass 3,000 kg + 250 kg per engine + 350 kg per tank + 250 kg supplies + 600 kg shield.
- Engine I_sp 320 s, thrust 200 kN each; tank 4,000 kg propellant each.
- One crew on an expedition; endurance 720 h from supplies.

## 4. Stars and planetary statistics

| Quantity | Source | Use |
|---|---|---|
| Mass–luminosity relation, main sequence | standard stellar structure references (e.g. `arxiv.org/pdf/1404.5292` for HZ context) | generate L from mass |
| Habitable zone | Kopparapu et al. 2013/2014: d = √(L/L☉ / S_eff) AU, with S_eff from the T_eff polynomial | temperate band |
| Equilibrium temperature | T_eq = 278.6 K · (1 − A)^(1/4) / √(a/1 AU) | Wikipedia "Planetary equilibrium temperature" | surface temperature baseline before greenhouse |
| White dwarf | up to ~1.44 M☉, Earth-sized, L ~ 0.01–0.0001 L☉, T 4,000–40,000+ K | Wikipedia "White dwarf" | rare hazard body |
| Neutron star | ~1.4 M☉, ~10 km radius, escape velocity ~0.5c | Wikipedia "Neutron star" | rare hazard body |
| Black hole | Schwarzschild radius r_s = 2GM/c²; 10 M☉ → ~29.5 km | black-hole scale reference | rare hazard body |

The generator uses **tuned** distributions (mass ranges, radii, albedo 0.2–0.8, greenhouse
offset 0–40 K) rather than claiming a survey; the code comments say so and `docs/world.md`
lists the ranges.

## 5. Radiation

- GCR background on a unshielded surface: order **0.5 mSv/day** used as the baseline for a
  thin-atmosphere body, **tuned**; Mars surface measurements are of order 0.6 mSv/day
  (Curiosity/RAD), and interplanetary cruise is higher — the prototype uses a single
  per-body `dose` value plus a shield reduction, not a transport model.
- Shielding: regolith/hull mass reduces dose by a tunable factor; water and polyethylene
  are not simulated isotropically. **Documented simplification.**
- Health thresholds (mSv) are shown for context; the game does not claim a deterministic
  cancer-risk model. **Documented simplification.**

## 6. What is intentionally not simulated

- CFD thermal solvers, pipe-pathfinding, n-body integration, crew pathfinding, combat,
  multiplayer, and real dosimetry. These are recorded in the PRD realism-vs-fun table with
  the reason (cost, determinism, or scope), not hidden.

## Reproducing a number

All formulas are implemented in `src/world.ts` (gravity/escape/flux/temperature) and
`src/flight.ts` (Tsiolkovsky, Hohmann). `src/life.test.ts` and `src/flight.test.ts` assert
the identities (closed-loop mass balance, Kepler period, Δv vs Tsiolkovsky) so a change to a
constant cannot silently break the simulation.
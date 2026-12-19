# Flight planning — `src/flight.ts`

`route` is a pure, deterministic estimator for a one-way, two-impulse Hohmann
transfer. It imports **types only** from `./model` and has no runtime dependency
on world generation, the DOM, the worker, or `game.ts`. Every input is a plain
object, so tests can use synthetic fixtures instead of generated systems.

```ts
export function route(
  world: System,
  from: Body,
  to: Body,
  ship: Ship,
): Route
```

## Result fields

| Field | Unit | Meaning |
|---|---|---|
| `dry` | kg | Ship mass without propellant, tanks empty. |
| `wet` | kg | Fully fueled mass: `dry` plus all tank capacity. |
| `thrust` | N | Total engine thrust (`engines` × 200 kN). |
| `dv` | m/s | Available delta-v from Tsiolkovsky at `wet/dry`. |
| `need` | m/s | Required Hohmann delta-v. Valid when `need <= dv`. |
| `hours` | h | Coast time: half the transfer-ellipse period. |
| `endurance` | h | Life-support hours for one crew (`supplies` × 720). |
| `dose` | mSv | Whole-trip radiation-dose estimate. |
| `reason` | string | Empty only when the route is valid; otherwise the first failed limit. |

`need` is **delta-v, not propellant mass**. Propellant actually needed for that
delta-v is

```
m_prop = dry * (exp(need / (ISP * G0)) - 1)
```

while `wet - dry` is tank capacity. The route reports the fully fueled ship so
`dv` is a genuine maximum capability; it does not pretend the tanks are loaded
only to the mission requirement.

## Design and mass model

Every design slot is an integer from **0 to 8**. Values outside that range, or
non-integers, produce `invalid design: <slot> must be an integer from 0 to 8`.
Zero is legal as a design value but then fails the relevant travel check
(no thrust, no propellant, or no life support).

| Item | Mass each | Other |
|---|---:|---|
| Hull | 3,000 kg | Fixed structure. |
| Engine | 250 kg | 200,000 N, Isp 320 s (tuned). |
| Tank | 350 kg dry | 4,000 kg propellant capacity. |
| Supplies | 250 kg | 720 h of life support for one crew. |
| Shield | 600 kg | 10% dose reduction per unit, 0–8. |

```
dry      = 3000 + 250*E + 350*T + 250*S + 600*H
wet      = dry + 4000*T
thrust   = 200000*E
endurance = 720*S
```

The 2/4/1/1 baseline is therefore **5,750 kg dry**, **21,750 kg wet**,
**400,000 N**, **4,175.01 m/s** available, and **720 h** endurance.

Constants used by the module:

| Constant | Value | Role |
|---|---|---|
| `G` | 6.67430e-11 m³ kg⁻¹ s⁻² | Gravitational constant (CODATA 2022). |
| `G0` | 9.80665 m/s² | Standard gravity defining Isp. |
| `ISP` | 320 s | Tuned engine specific impulse (`DATA_SOURCES.md` §3). |
| `M_SUN` | 1.98841e30 kg | PDG 2023 nominal solar mass; Wikipedia nominal `1.988416e30 kg`, best estimate `1.988475e30 kg`. |
| `MAX_UNITS` | 8 | Design slot limit. |
| `MIN_TWR` | 1.05 | Static launch thrust-to-weight floor. |
| `DOSE_RATE_MSV_PER_HOUR` | 0.05 mSv/h | Synthetic unshielded dose rate at flux 1. |
| `DOSE_LIMIT_MSV` | 100 mSv | Radiation limit used for rejection. |
| `SHIELD_REDUCTION_PER_UNIT` | 0.10 | Dose reduction per shield unit. |

## Equations

### Tsiolkovsky rocket equation

With `ve = ISP * G0` and mass ratio `wet/dry`:

```
dv = ISP * G0 * ln(wet / dry)
```

The ideal equation ignores gravity, drag, steering and finite burn time. The
inverted propellant form is

```
m_prop = dry * (exp(dv / (ISP * G0)) - 1)
```

Sources: [Wikipedia — Tsiolkovsky rocket equation](https://en.wikipedia.org/wiki/Tsiolkovsky_rocket_equation)
and [NASA — Ideal Rocket Equation](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/ideal-rocket-equation).
Both give `Δv = Isp·g0·ln(m0/mf)` with `g0 = 9.80665 m/s²`; NASA gives the
mass-ratio inversion used above.

### Hohmann transfer

For circular, coplanar orbits with radii `r1` (departure) and `r2` (arrival):

```
a_t   = (r1 + r2) / 2
v1    = sqrt(mu / r1)
v2    = sqrt(mu / r2)
vp    = sqrt(mu * (2/r1 - 1/a_t))     // transfer periapsis speed
va    = sqrt(mu * (2/r2 - 1/a_t))     // transfer apoapsis speed
need  = |vp - v1| + |v2 - va|
hours = pi * sqrt(a_t^3 / mu) / 3600
```

The absolute values make the same code serve outbound and inbound legs. The
coast time is half the transfer ellipse period. `mu` is the central body's
gravitational parameter, `mu = G * mass`; body masses are kilograms, while
star masses are solar masses in the model and are converted with `M_SUN`.
A star record already in kilograms is accepted when it exceeds 1e20 kg.

Sources: [Wikipedia — Hohmann transfer orbit](https://en.wikipedia.org/wiki/Hohmann_transfer_orbit),
[Orbital Mechanics — Hohmann Transfer](https://orbital-mechanics.space/orbital-maneuvers/hohmann-transfer.html),
[MATLAB — Hohmann Transfer](https://www.mathworks.com/help/aeroblks/hohmann-transfer-with-the-spacecraft-dynamics-block.html),
and [HSM University — Orbital maneuvers and Hohmann transfers](https://hsmuniversity.org/us/course/aero-420-spacecraft-and-orbital-mechanics/lesson-4-orbital-maneuvers-and-hohmann-transfers).
The Wikipedia page gives the vis-viva equation, the two burn magnitudes, the
sum as total delta-v, and the half-period coast time; the MATLAB and HSM pages
state the same half-period and vis-viva forms.

### Path resolution

Parent links choose the central body and the two radii:

- `to.parent === from.id`: surface of `from` to a moon of `from` (`r1 =
  from.radius`, `r2 = to.axis`).
- `from.parent === to.id`: a moon of `to` to the surface of `to` (`r1 =
  from.axis`, `r2 = to.radius`).
- Both share a non-null parent: orbit-to-orbit around that parent, using both
  axes. This covers moon-to-moon around one planet and planet-to-planet around
  the star.
- Both are parentless with positive axes: heliocentric around the star.
- One parentless body with a positive axis and the other parented to the star:
  heliocentric, tolerating a missing parent link.

Anything else has no direct two-impulse Hohmann path and is rejected. A body
used as a central body must have finite positive mass; the radii actually used
must be finite and positive. A surface body may have `axis === 0`; a zero axis
is only an error when the path actually uses it.

### Life support

One crew is assumed. `endurance = supplies * 720` hours (30 days per supplies
unit, a synthetic coefficient). A trip longer than endurance is rejected with
`insufficient life support`. There is no consumption rate, recycling, or
resupply model beyond this budget.

### Shielding and dose

```
dose = hours * 0.05 mSv/h * mean(flux_from, flux_to) * (1 - 0.10 * shields)
```

Shields are clamped to 0–8, so eight units remove 80% of the estimate. The mean
uses finite endpoint fluxes; if neither is finite, flux 1 is used. A dose above
100 mSv is rejected. This is a crude linear proxy for game balance, not
engineering dosimetry.

### Thrust

```
TWR = thrust / (wet * gravity_from)
```

The check uses full-tank mass and the departure body's surface gravity, with a
floor of 1.05. It is a static launch check: no atmosphere, drag, steering, or
dynamic pressure. A ship with zero engines, or one that cannot lift its full
mass at the departure gravity, is rejected.

## Validation order and reasons

1. Design is four integers in 0–8.
2. `world` has a star and a bodies array; `from`/`to` have non-empty ids.
3. `from` and `to` are different bodies.
4. The departure body has finite positive mass, radius and gravity, and any
   nonzero axis is finite and positive. The path resolver checks the central
   mass and both radii actually used.
5. A Hohmann path can be resolved.
6. The transfer produces finite delta-v and a positive coast time.
7. Ship masses, available delta-v, and dose are finite.
8. Thrust exists and TWR is at least 1.05.
9. `need <= dv`.
10. Trip hours do not exceed endurance.
11. Dose does not exceed 100 mSv.

Early rejections (design, world, body shape, same body, unresolved path,
non-finite transfer or ship values) return all-zero numeric fields with the
reason. Later failures return the computed route plus the reason, which keeps
the diagnostic useful. Every returned numeric field is finite; `reason` is
empty exactly when the route is valid.

## Assumptions and limitations

- **Patched-conic, two-body, circular, coplanar orbits.** No inclination
  change, eccentric orbit, launch window, n-body perturbation, or third-body
  effect.
- **Surface radius is the inner parking radius.** There is no separate escape
  or ascent burn, no ascent/descent time, and no powered landing; arrival is
  orbit capture, not a touchdown. This is the game's lumped departure
  allowance, not a patched-conic surface-to-surface trajectory.
- **No staging or multi-stage logic.** One dry mass, one engine set, one tank
  capacity; no jettisoning.
- **Full tanks in `wet`.** `dv` is maximum capability; actual trip propellant
  is `dry * (exp(need/(ISP*G0)) - 1)`.
- **One crew.** Supplies are a simple hour budget; no consumption, recycling,
  or resupply.
- **Dose is a linear proxy.** Endpoint flux average, 10% per shield, 100 mSv
  cap; not engineering dosimetry and no solar-event or SPE model.
- **Synthetic coefficients.** Hull/engine/tank/supplies/shield masses, thrust,
  Isp 320 s (tuned per `DATA_SOURCES.md` §3), 720 h per supplies, 0.05 mSv/h,
  10% shield reduction, and the 100 mSv limit are invented game
  coefficients, consistent with the PRD's explicit-invented-coefficients rule.
  They are not engineering predictions.
- **Deterministic and side-effect free.** No randomness, clock, or mutation of
  inputs.
- **Star mass units.** The model stores stellar mass in solar masses; body mass
  is kilograms. The >1e20 kg guard accepts an already-kilogram star record.
- **Body consistency.** Mass, radius, gravity and escape describe one body:
  `mu` uses mass, TWR uses gravity, and the generator keeps
  `g = GM/R²` and `escape = √(2GM/R)`. A fixture that sets these inconsistently
  is evaluated by mass for orbits and gravity for thrust, not by a blended
  value.

## Minimal-design check

The required 2 engines / 4 tanks / 1 supplies / 1 shields design is
5,750 kg dry, 21,750 kg wet, 400 kN, 4,175.01 m/s available, and 720 h
endurance. Across the stated compact-moon corners (g 3–6, escape ≤7,000 m/s,
moon axis 10–18 home radii):

| g (m/s²) | escape (m/s) | moon axis (R) | home R (km) | need (m/s) | hours | dose (mSv) | TWR | dv/need |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 5,000 | 10 | 4,167 | 1,873.1 | 13.27 | 0.60 | 6.13 | 2.23 |
| 4.5 | 6,000 | 14 | 4,000 | 2,273.8 | 16.90 | 0.76 | 4.09 | 1.84 |
| 6 | 7,000 | 18 | 4,083 | 2,651.7 | 21.08 | 0.95 | 3.07 | 1.57 |

The worst corner still has 1.57× the available delta-v, 34× the endurance, and
a TWR above 3. The 8/8/8/8 interplanetary fixture (Earth–1.2 AU) needs
2,589.72 m/s and 5,056.83 h, within 3,642.05 m/s and 8 × 720 = 5,760 h.

## Tests

`src/flight.test.ts` uses only synthetic fixtures and type imports from
`./model`. It covers:

- the minimal 2/4/1/1 design on all three compact-moon corners and on a
  3×3 g/factor grid at escape 7,000 m/s, plus the 8/8/8/8 upper-bound design;
- the Tsiolkovsky identity `dv = ISP*G0*ln(wet/dry)` and the 5,750/21,750/400,000
  baseline masses;
- Hohmann `need` and `hours` against an independent implementation for
  surface-to-moon, moon-to-surface, moon-to-moon, outbound and inbound
  interplanetary legs, a star-parented home, and parentless planets with axes;
- design rejection for 9, −1, 2.5 and 8.5, with finite numeric outputs;
- rejection of the same body, an unresolved parent chain, infinite axis, zero
  mass, zero radius, zero engines, zero tanks and zero supplies;
- the life-support gate on a 5,056.83 h interplanetary trip with 720 h;
- monotonic dose reduction from 0 to 1 shield;
- finite numeric fields on valid and rejected routes.

Run with:

```sh
npm test -- flight
```

All 14 flight tests pass on the current tree. The suite was written first and
observed red before the implementation was complete: the initial star-centred
path used solar mass directly instead of `G * mass`, making interplanetary
`need` orders of magnitude too large. After the central-mass fix the suite is
green; that is the red-before-green record for this module.

## Web verification (2026-12-19)

- **Tsiolkovsky**: Wikipedia and NASA pages confirm
  `Δv = Isp·g0·ln(m0/mf)`, `ve = Isp·g0`, `g0 = 9.80665 m/s²`, and the
  mass-ratio/propellant inversion. The HSM lesson gives the equivalent
  `m_p = m0(1 - e^(-Δv/(Isp·g0)))`.
- **Hohmann**: The Orbital Mechanics page describes the two tangential impulses
  and the transfer ellipse; MATLAB and HSM state the transfer time as
  `π√(a_t³/mu)` and the vis-viva burn magnitudes. The HSM page also confirms
  that Hohmann is the most economical two-burn transfer between circular
  orbits in most practical cases.
- **Constants**: NIST's 2022 CODATA listing gives
  `G = 6.67430e-11 m³ kg⁻¹ s⁻²` and exact `g0 = 9.80665 m/s²`. Astropy lists
  `G = 6.6743e-11`, `M_sun = 1.98840987e30 kg`, and
  `GM_sun = 1.3271244e20 m³/s²`; the implementation's
  `M_SUN = 1.98841e30 kg` matches Astropy's `1.98840987e30 kg` to five
  significant figures. Wikipedia's solar-mass page gives an IAU nominal
  `1.988416e30 kg` and a best estimate `(1.988475 ± 0.000092)e30 kg`; the
  spread is far below the game's synthetic tolerances.

Links:

- https://en.wikipedia.org/wiki/Tsiolkovsky_rocket_equation
- https://en.wikipedia.org/wiki/Mass_of_the_Sun
- https://www.nasa.gov/aeronautics/aeronautics-stem/bga/ideal-rocket-equation
- https://orbital-mechanics.space/orbital-maneuvers/hohmann-transfer.html
- https://www.mathworks.com/help/aeroblks/hohmann-transfer-with-the-spacecraft-dynamics-block.html
- https://hsmuniversity.org/us/course/aero-420-spacecraft-and-orbital-mechanics/lesson-4-orbital-maneuvers-and-hohmann-transfers
- https://physics.nist.gov/cuu/Constants/Table/allascii.txt
- https://docs.astropy.org/en/latest/constants/
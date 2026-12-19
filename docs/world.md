# World generation: source ledger and model

Status: implemented in `src/world.ts` (no external dependencies), tested in
`src/world.test.ts`, documented in this file. This is the source ledger for the
deterministic astronomy and planet generator: constants, formulas, distributions,
game assumptions, real-world cross-checks, and the actual `Pelagos` output.

Companion data ledger: [`DATA_SOURCES.md`](../DATA_SOURCES.md) lists the raw
measurements and links. This file records how those numbers are used, where a
number is tuned for gameplay, and which parts are invented.

## 1. Contract, units and determinism

`generate(seed: string): System` is pure: same seed and same process build the
same object. There is no `Math.random`, `Date`, `performance.now`, network or
storage access. A deep JSON round-trip of a generated system equals the original.

Units are the `Body` / `Star` contract:

| Field | Unit | Meaning |
|---|---|---|
| `axis` | metres | circular orbital radius around the primary |
| `period` | hours | circular Keplerian period (`2π sqrt(a³/GM)`) |
| `phase` | radians, `[0, 2π)` | starting mean anomaly |
| `mass` | kg | `4/3 π r³ ρ` for solids/moons, `gR²/G` for the home |
| `radius` | m | mean/spherical radius |
| `gravity` | m/s² | `GM/r²` |
| `escape` | m/s | `sqrt(2GM/r)` |
| `flux` | Earth solar constants | `L/(d/AU)²` |
| `temp` | K | equilibrium plus tuned greenhouse |
| `pressure` | kPa | surface pressure; `0` means none |
| `dose` | mSv/day | tuned game dose proxy, not a measured dosimetry value |
| `belt` | metres | asteroid-belt centre; an axis, not a ring width |

IDs are seed-scoped and safe: `b-<7 base36 of a 32-bit hash of seed+index>-p<i>`
for planets and `b-<hash>-m<planetIndex>-<moonIndex>` for moons. Names come from
a fixed 80-word pool plus `" 2"`, `" 3"`, … on collision. The test enforces:

```text
ID:    /^[a-z0-9][a-z0-9-]*$/
Name:  /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/
Color: /^#[0-9a-f]{6}$/i
```

Every generated body has a unique ID and a unique display name; names never
contain `< > & " ' ` or line breaks. `seed` is stored verbatim, so hostile or
unicode seeds are accepted but only affect the RNG stream.

The special seed `Pelagos` is the showcase: a Sun-like G star, exactly six
planets, the home first, and the home moon first in the moon list. Every other
seed gets 5-7 planets and a home that may be interior or exterior.

### RNG

- `hash32` is FNV-1a 32-bit over `` `${seed}\0${stream}` ``.
- `splitmix32` is a stateless 32-bit PRNG; each named stream gets its own
  independent sequence.
- Streams: `star`, `layout`, `axes`, `classes`, `names`, `home`, `planet-i`,
  `moons-pi`, `moon-pi-mi`.
- Choosing independent streams (rather than one global stream) keeps a change in
  one stage from silently reshuffling every later stage.

## 2. Generation pipeline

1. **Star** (`src/world.ts:makeStar`)
   - `Pelagos` is fixed: G dwarf, 1 M☉, 1 L☉, 5772 K, `#fff2d0`, name
     `Pelagos`; home is fixed `Pelagos Major`.
   - Otherwise, pick a weighted star class; sample mass (3 decimals), temperature
     (integer K), and a color from the class.
   - Main-sequence luminosity uses the piecewise mass-luminosity relation in
     §3.3. Compact stars use an effective luminosity: white dwarf 0.005, neutron
     star 0.001, black hole 0.0001 L☉.
   - Radius uses a mass-radius approximation for normal stars, 0.01 R☉ for a
     white dwarf, 10 km for a neutron star, and 2GM/c² for a black hole.
   - Minimum orbit is `1.5 × R_star` (floored at 0.0002 AU); the anchor count is
     limited so inner planets do not cross that boundary.

2. **Layout** (`rng(seed, "layout")`, `axesFor`)
   - Count: 6 for `Pelagos`, otherwise 5 + `layout.int(0, 2)`.
   - Anchor count: 0 for `Pelagos`, otherwise `layout.int(1, count - 2)`.
   - aHZ = `sqrt(L) × AU`. Inner axes are aHZ divided by factors 1.2-1.9 (reversed);
     outer axes are aHZ multiplied by factors 1.2-1.9.
   - Planets are sorted by axis. The home is the exact aHZ axis.

3. **Classes** (`rng(seed, "classes")`, `assignKinds`)
   - Home is forced `rock`.
   - Inner planets: rock 0.62, ice 0.12, giant 0.26.
   - Outer planets: rock 0.30, ice 0.22, giant 0.48.
   - Then force one non-home ice and one non-home giant (chosen uniformly), so
     every system shows all three classes and has a moon-bearing giant.
   - Ice/giant planets get moons; the first giant gets at least one; home gets
     exactly one moon.

4. **Home** (`makeHome`)
   - Radius 4.8-5.8 × 10⁶ m; gravity 4.0-4.8 m/s², capped so escape ≤ 6900 m/s;
     mass = gR²/G; escape = `sqrt(2GM/R)`.
   - Flux 1 by construction (axis = aHZ). Temperature:
     `278.5 × (1 × 0.7)^0.25 × 1.13 = 287.858 K`.
   - Pressure 101.3 kPa for normal stars, 60 kPa for compact stars; atmosphere
     `N2/O2` (or `N2/O2 (thin)` for compact); magnetic true for normal, false
     for compact; dose uses the normal/radiation rules with a 12× compact boost.
   - Home color: fixed green `#7fa37a` for `Pelagos`, otherwise one of five
     muted earth tones.

5. **Planets** (`makePlanet`)
   - Radius: giant 5-13 R⊕, ice 1.2-4.5 R⊕, rock 0.45-1.8 R⊕.
   - Density: giant 700-1600 kg/m³, ice 1200-2200, rock 3500-5500.
   - Mass, gravity and escape are derived; pressure/atmosphere/magnetic are
     sampled from rules; albedo is sampled by class; temperature is
     `278.5 × (F(1-A))^0.25` plus a greenhouse multiplier (1.6 for >100 kPa,
     1.13 for 1-100 kPa, 1.0 for vacuum; giants ×1.05).
   - Dose uses the same radiation model; compact stars get a 12× boost.

6. **Moons** (`makeMoons`)
   - Counts: home 1; giant 1-2 (first giant at least 1); ice 0 or 1 (50%); rock
     0 or 1 (35%).
   - Every moon is at 10-18 planet radii, a deliberately bounded "close moon"
     zone. The home moon is moved to index 0 of the moons array (the first moon
     in `bodies`).
   - Radius: home 1.6-1.9 × 10⁶ m; others 0.2-1.4 × 10⁶ m. Density: home
     3000-3500 kg/m³; others 1000-3500 kg/m³.
   - Mass = `4/3 πr³ρ`; g/escape derived; temperature
     `278.5 × (0.9 F_planet)^0.25` (min 40 K); pressure 0, atmosphere `none`,
     magnetic false; dose = base × 3 + 0.2 (plus compact boost).

7. **Belt** (`beltAU`)
   - `max(0.5, 1.25 × max planet axis, 2.5 × sqrt(L))` in AU, converted to
     metres. This is always greater than every planet axis, which the test
     checks.

### Star and planet class weights

Star-class weights are game-tuned but informed by the local census; they sum
to 1.0. Compact classes are deliberately rare hazardous scenarios.

| Class | Weight | Mass (M☉) | T (K) | L (L☉) |
|---|---|---|---|---|
| O dwarf | 0.003 | 12-30 | 30,000-50,000 | mass-luminosity |
| B dwarf | 0.020 | 3-12 | 10,000-30,000 | mass-luminosity |
| A dwarf | 0.060 | 1.5-2.5 | 7,500-10,000 | mass-luminosity |
| F dwarf | 0.100 | 1.0-1.4 | 6,000-7,500 | mass-luminosity |
| G dwarf | 0.140 | 0.8-1.1 | 5,300-6,000 | mass-luminosity |
| K dwarf | 0.180 | 0.5-0.8 | 3,900-5,300 | mass-luminosity |
| M dwarf | 0.437 | 0.08-0.5 | 2,400-3,900 | mass-luminosity |
| white dwarf | 0.030 | 0.6-1.4 | 20,000-100,000 | 0.005 effective |
| neutron star | 0.015 | 1.4-2.1 | 500,000-1,000,000 | 0.001 effective |
| black hole | 0.015 | 5-50 | 2.7 (CMB) | 0.0001 quiescent |

For non-home planets, the class draw is weighted by whether the orbit is inside
or outside aHZ: inner rock 0.62 / ice 0.12 / giant 0.26; outer rock 0.30 /
ice 0.22 / giant 0.48. One non-home ice and one non-home giant are then forced,
so every system has all three classes and a moon-bearing giant.

### Distributions at a glance

| Quantity | Distribution / rule |
|---|---|
| Planet count | 5-7 (6 for Pelagos) |
| Star count | 1 |
| Moons | 1 home; 1-2 per giant (first giant ≥1); 0/1 ice (50%); 0/1 rock (35%) |
| Moon radius | home 1.6-1.9 × 10⁶ m; others 0.2-1.4 × 10⁶ m |
| Moon density | home 3000-3500; others 1000-3500 kg/m³ |
| Moon orbit | 10-18 planet radii (all moons) |
| Planet radius | rock 0.45-1.8 R⊕; ice 1.2-4.5 R⊕; giant 5-13 R⊕ |
| Planet density | rock 3500-5500; ice 1200-2200; giant 700-1600 kg/m³ |
| Planet orbit | anchored at aHZ; adjacent factors 1.2-1.9 |
| Belt | max(0.5, 1.25 max axis, 2.5√L) AU |

## 3. Constants, formulas and real-world checks

### 3.1 Physical constants

| Constant | Value | Source / check |
|---|---|---|
| G | 6.67430 × 10⁻¹¹ m³ kg⁻¹ s⁻² | CODATA 2018; JPL Astrodynamic Parameters |
| AU | 149,597,870,700 m | IAU 2012 nominal astronomical unit |
| M☉ | 1.98847 × 10³⁰ kg | NASA Sun Fact Sheet (1,988,400 × 10²⁴ kg) |
| R☉ | 6.957 × 10⁸ m | IAU 2015 Resolution B3 (695,700 km) |
| L☉ | 3.828 × 10²⁶ W | IAU 2015 nominal solar luminosity |
| S☉ | 1361 W/m² | NASA Earth Fact Sheet / IAU 2015 |
| T☉ | 5772 K | NASA Sun Fact Sheet effective temperature |
| M⊕ | 5.9722 × 10²⁴ kg | NASA Earth Fact Sheet |
| R⊕ | 6.371 × 10⁶ m | NASA Earth Fact Sheet volumetric mean radius |
| c | 299,792,458 m/s | SI defining constant |

### 3.2 Orbital mechanics and gravity

```text
T(hours) = 2π sqrt(a³ / (G M)) / 3600
g(m/s²)  = G M / r²
v_escape(m/s) = sqrt(2 G M / r)
```

`keplerPeriodHours` validates finite positive inputs and throws `RangeError`
otherwise. `surfaceGravity` and `escapeVelocity` are exported for tests and
other modules.

**Check fixtures**

- Earth at 1 AU around M☉+M⊕: 8766.0 h = 365.25 d. The NASA Earth Fact Sheet
  gives a 365.256 d sidereal period; the 0.002% difference is the Earth's mass
  and the nominal vs actual semimajor axis.
- Moon at 384,400 km around M⊕+M☾: 654.8 h = 27.28 d. NASA's sidereal month is
  27.32 d; the small difference is the two-body mass and the mean distance.
- Earth's actual g/escape from the fact sheet: 9.820 m/s² and 11.186 km/s.
  Our formula for Earth mass/radius gives the same values to round-off.

**Primary-mass approximation.** Planet periods use the star mass only; moon
periods use the planet mass only. The satellite mass is neglected, matching
`src/flight.ts`'s two-body routes. This is a deliberate game simplification, not
an n-body integration.

### 3.3 Stellar luminosity, mass-luminosity, compact objects

```text
L/L☉ = 0.23 M^2.3        M < 0.43 M☉
L/L☉ = M^4               0.43 ≤ M ≤ 2 M☉
L/L☉ = 1.4 M^3.5         2 < M < 55 M☉
L/L☉ = 32000 M           M > 55 M☉
```

This is the standard piecewise relation from Wikipedia's mass-luminosity article,
cross-checked against the `luminosityFromMass` implementation. The test samples
500 seeds and compares `star.luminosity` to the same formula using the rounded
mass.

Compact objects use effective/accretion luminosities rather than a thermal
mass-luminosity law:

| Class | Mass range (M☉) | T (K) | L (L☉) | Radius used |
|---|---|---|---|---|
| white dwarf | 0.6-1.4 | 20,000-100,000 | 0.005 (effective) | 0.01 R☉ |
| neutron star | 1.4-2.1 | 500,000-1,000,000 | 0.001 (effective/accretion) | 10 km |
| black hole | 5-50 | 2.7 (CMB) | 0.0001 (quiescent) | 2GM/c² |

Real-world anchors: Chandrasekhar limit ~1.44 M☉; TOV limit ~2.2-2.9 M☉;
observed neutron-star masses ~1.44-2.35 M☉ and radius ~10 km; a 10 M☉ stellar
black hole has a Schwarzschild radius of ~30 km (2GM/c²); the Sun's is ~2.95 km.
The test enforces WD ≤ 1.45, NS 1.4-2.15, BH ≥ 3 M☉ over 3000 seeds. These
ranges are deliberately inside the real limits but not an exhaustive model.

The compact luminosities are a **tuned game assumption**, not measured thermal
luminosities. They place the habitable zone at 0.0707, 0.0316 and 0.01 AU for
WD/NS/BH respectively, so the home still has flux 1 and a 10-18 R moon. A real
accreting WD/NS or AGN can be far brighter; the game abstracts the host's
effective radiation environment.

### 3.4 Insolation, temperature and atmosphere

```text
flux = L / (d/AU)²
T_eq = 278.5 × (F × (1 - albedo))^0.25
surface T = T_eq × greenhouse
```

The coefficient 278.5 K is the standard blackbody-equivalent at 1 AU for zero
albedo; Wikipedia's exact constant is 278.3296 K. The home uses albedo 0.3 and a
1.13 greenhouse multiplier, giving 287.858 K. Greenhouse rules are game-tuned:
1.6 for pressure > 100 kPa, 1.13 for 1-100 kPa, 1.0 for vacuum; giants get a
further 1.05. These are not a radiative-convective climate model; they reproduce
the right qualitative behavior (Venus-like >700 K, Earth-like ~288 K, Mars-like
~210 K) without simulating absorption bands.

Pressure/atmosphere/magnetic are heuristic rules, not empirical fits:

- Giant: 101-10,000 kPa, `H2/He`, magnetic true.
- Ice: 0 or 0.1-10 kPa (25% vacuum), `N2/CH4` or `CO2`, magnetic false.
- Rock: 18% vacuum; otherwise lognormal-ish `exp(U(log 0.2, log 200))` kPa;
  atmosphere by pressure band; magnetic if pressure > 20 kPa, radius > 0.8 R⊕,
  g > 3, with 55% probability.

The `atmosphere` string is a label (`none`, `H2/He`, `N2/O2`, `CO2`,
`thin CO2`, …), not a partial pressure table.

### 3.5 Dose proxy

```text
base = (0.02 + 0.15 × flux^0.6) × (magnetic ? 0.5 : 1.5) × (pressure > 1 ? 0.8 : 3.0)
dose = base × (compact ? 12 : 1) + (moon ? 0.2 : 0)
```

This is a **tuned relative dose proxy**, not dosimetry. For calibration, the
lunar global dose is ~58.7-71.5 mSv/yr neutrons plus ~3.33-3.76 mSv/yr gamma
rays, with worst-case ~420 mSv/yr; LEO is ~200 mSv/yr and deep space ~660 mSv/yr
(PMC10427620; NASA RAD). The game's Pelagos home moon is 0.455 mSv/day
(~166 mSv/yr), between LEO and lunar worst-case; compact home moons are
~9.4 mSv/day (hazardous; compact homes are ~2.4 mSv/day), matching the fiction
that compact hosts are lethal.
The formula's purpose is ranking, severity bands and UI, not medical doses.

### 3.6 Mass-radius, minimum orbit, compact radii

- Normal stars: `R/R☉ ≈ M^0.8` for M < 1, `1.3 M^0.55` for M ≥ 1 (tuned
  approximation).
- White dwarf: 0.01 R☉; neutron star: 10 km; black hole: 2GM/c².
- Minimum planetary orbit: 1.5 R_star (floor 0.0002 AU), to keep inner planets
  outside the stellar surface. The anchor is clamped by
  `floor(log(aHZ/aMin)/log(1.9))` so the 1.2-1.9 factors cannot cross it.
- A black hole's `2GM/c²` is the Schwarzschild radius; the Sun's is ~2.95 km,
  Earth's ~8.9 mm, and a 10 M☉ BH's is ~30 km.

## 4. Source ledger

Statuses: **measured** (published value), **derived** (formula from measured
constants), **empirical** (observed relation/fit), **census** (population
statistics), **tuned** (game design, not an empirical claim), **invented** (game
specific).

| Quantity | Used value / formula | Status | Source / check |
|---|---|---|---|
| G | 6.67430e-11 | measured | CODATA 2018; JPL Astrodynamic Parameters, https://ssd.jpl.nasa.gov/astro/parmsymbols.html |
| AU | 149,597,870,700 m | measured | IAU 2012 Resolution B3, https://iau.org/common/Uploaded%20files/IAUGA2015-Resolution-B3-recommended-nominal-conversion.pdf |
| M☉, R☉, L☉, T☉, S☉ | 1.98847e30 kg, 6.957e8 m, 3.828e26 W, 5772 K, 1361 W/m² | measured | NASA Sun Fact Sheet, https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html; IAU 2015; NASA Earth Fact Sheet, https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html |
| M⊕, R⊕, g, v_esc, Bond albedo, T_eq | 5.9722e24 kg, 6.371e6 m, 9.820 m/s², 11.186 km/s, 0.294, 254 K | measured | NASA Earth Fact Sheet (above) |
| Equilibrium temperature | 278.3296 × (1-A)^0.25 / √d_AU | derived | Wikipedia, https://en.wikipedia.org/wiki/Planetary_equilibrium_temperature; Venus 226 K eq/740 K surface, Earth 255/288, Mars 210/215, Moon 271 eq |
| Mass-luminosity | 0.23M^2.3; M^4; 1.4M^3.5; 32000M | empirical | Wikipedia, https://en.wikipedia.org/wiki/Mass%E2%80%93luminosity_relation |
| M dwarf census | ~75% of stars within 10 pc; G 5.1%, K 11.2%, F 1.9%, A 1.1%, WD 5.6% | census | Annual Review census review, https://annualreviews.org/content/journals/10.1146/annurev-astro-052722-102740; Wikipedia Red dwarf, https://en.wikipedia.org/wiki/Red_dwarf |
| Chandrasekhar / TOV | ~1.44 M☉ / ~2.2-2.9 M☉ | empirical | Wikipedia Chandrasekhar limit, https://en.wikipedia.org/wiki/Chandrasekhar_mass_limit |
| Neutron star | 1.44-2.2/2.9 M☉, ~10 km, T ≥ 42,000 K | measured/derived | Wikipedia Neutron star, https://en.wikipedia.org/wiki/Neutron_star |
| Black hole / Schwarzschild | 2GM/c²; 10 M☉ ~30 km; Sun ~2.95 km | derived | Wikipedia Schwarzschild radius, https://en.wikipedia.org/wiki/Schwarzschild_radius |
| Lunar dose | 58.7-71.5 mSv/yr neutrons + 3.33-3.76 mSv/yr gamma; worst-case 420 mSv/yr | modeled/measured | PMC10427620, https://pmc.ncbi.nlm.nih.gov/articles/PMC10427620 |
| LEO / deep-space dose | ~200 / ~660 mSv/yr | modeled/measured | same PMC10427620; NASA RAD |
| Home contract | flux 1, 270-300 K, g 3-6, v_esc ≤7000, moon 10-18 R | tuned | Game design constraint, not astrophysics |
| Planet radius/density ranges | rock 0.45-1.8 R⊕ / 3500-5500; ice 1.2-4.5 / 1200-2200; giant 5-13 / 700-1600 | tuned | Game design; mass/g/escape derived |
| Greenhouse multipliers | 1.6 / 1.13 / 1.0; home 0.7 albedo + 1.13 | tuned | Game design; equilibrium formula derived |
| Pressure/atmosphere/magnetic rules | bands and 55% magnetic draw | tuned | Game design heuristic |
| Compact luminosities | WD 0.005, NS 0.001, BH 0.0001 L☉ | tuned | Effective/accretion values; not thermal mass-luminosity |
| Moon radius/density/factor | home 1.6-1.9e6 / 3000-3500; others 0.2-1.4e6 / 1000-3500; 10-18 R_p | tuned | Game design; mass/g/escape derived |
| Belt formula | max(0.5, 1.25 max axis, 2.5√L) AU | tuned | Game design |
| Dose formula | base × 12 compact + 0.2 moon | tuned | Game proxy; calibrated against lunar/LEO ranges |

## 5. `Pelagos` actual generated ledger

Generated with `generate('Pelagos')`; values rounded for display. This is the
showcase the task asks for, not a hand-authored ideal.

| Object | Kind | Mass | Radius | g (m/s²) | v_esc (m/s) | Temp (K) | Flux | Pressure (kPa) | Atmosphere | Mag | Dose (mSv/day) | Period (h) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pelagos (star) | G dwarf | 1 M☉ | 1 R☉ | 274 | 617,600 | 5772 | — | — | — | — | — | — | — |
| Pelagos Major (home) | rock | 0.3359 M⊕ | 0.8829 R⊕ | 4.2321 | 6900 | 287.858 | 1.0000 | 101.3 | N2/O2 | true | 0.068 | 8766.033 |
| Ember 2 (home moon) | moon | ≈0.012 M⊕ | ≈0.27 R⊕ | 1.422 | 2139 | 271 | 1.0000 | 0 | none | false | 0.455 | 123.717 |

Planets, in order:

| Name | Kind | a (AU) | Mass (M⊕) | Radius (R⊕) | g | v_esc | Temp | Flux | Pressure | Atmosphere | Mag | Dose | Period (h) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pelagos Major | rock | 1.00000 | 0.336 | 0.883 | 4.232 | 6900 | 288 | 1.0000 | 101.3 | N2/O2 | true | 0.068 | 8766.0 |
| Coral | ice | 1.26212 | 2.588 | 2.050 | 6.04 | 12,565 | 186 | 0.6278 | 0 | none | false | 0.6005 | 12,429.5 |
| Willow | ice | 1.92546 | 15.473 | 4.030 | 9.37 | 21,925 | 165 | 0.2697 | 5.45 | CO2 | false | 0.106 | 23,421 |
| Ember | giant | 3.58146 | 239.273 | 10.850 | 19.95 | 52,525 | 216 | 0.0780 | 9,091.9 | H2/He | true | 0.021 | 59,414.5 |
| Drift | giant | 6.31043 | 203.841 | 11.260 | 15.80 | 47,604 | 158 | 0.0251 | 4,695.5 | H2/He | true | 0.0146 | 138,960.6 |
| Elm | ice | 11.02385 | 17.765 | 3.960 | 11.10 | 23,682 | 79 | 0.0082 | 8.92 | CO2 | false | 0.0341 | 320,850.8 |

Moons (home moon first; all 10-18 planet radii):

| Moon | Parent | Factor (R_p) | Period (h) | g | v_esc | Temp | Dose |
|---|---|---|---|---|---|---|---|
| Ember 2 | Pelagos Major | 15.578 | 123.717 | 1.422 | 2139 | 271 | 0.455 |
| Hollow | Willow | 12.37 | 125.6 | 0.321 | 506 | 195 | — |
| Tarn | Ember | 14.68 | 182.7 | 0.583 | 1257 | 143 | — |
| Fern | Ember | 11.10 | 120.2 | 1.000 | 1556 | 143 | — |
| Quarry | Drift | 10.50 | 126.5 | 0.318 | 817 | 108 | — |
| Holly | Elm | 12.88 | 121.6 | 0.139 | 237 | 82 | — |

Belt: 13.78 AU = 2.061 × 10¹² m. Bodies: 12 (6 planets + 6 moons). The home
is planet index 0 and the home moon is the first moon, so a naive
`bodies.find(kind === "moon")` returns the home moon.

Note: the Pelagos home mass/radius are tuned (0.336 M⊕, 0.883 R⊕) rather than
Earth-like; the contract is the flux/temperature/gravity/escape range, not an
exact Earth copy. The moon density is 3000-3500 kg/m³ and radius 1.6-1.9 × 10⁶ m.

### Compact-object examples (one seed each, actual values)

| Host | Mass (M☉) | L (L☉) | T (K) | Home | a_HZ (AU) | Home period (h) | Home g | Home v_esc | Home temp | Home pressure | Home moon factor | Moon period (h) | Belt (AU) | Bodies |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| white dwarf (Sage) | 1.336 | 0.005 | 52,617 | Morrow | 0.07071 | 142.603 | 4.135 | 6900 | 287.858 | 60 | 11.286 | 78.08 | 0.5 | 14 |
| neutron star (Cairn) | 1.753 | 0.001 | 786,461 | Drift | 0.03162 | 37.232 | 4.130 | 6597 | 287.858 | 60 | 13.857 | 101.696 | 0.5 | 10 |
| black hole (Arc) | 29.22 | 0.0001 | 3 | Halcyon | 0.01000 | 1.622 | 4.025 | 6400 | 287.858 | 60 | 11.158 | 73.138 | 0.5 | 13 |

All compact homes satisfy flux 1, 287.858 K, g 4.0-4.14, v_esc 6400-6900, and
a 10-18 R home moon; their inner planets are much hotter and closer, as expected
for a compact host. The compact examples use the tuned effective luminosities
above; their Hill spheres can be tiny, so the 10-18 R moon is a gameplay orbit
(see §7).

## 6. Invariants and test map

`assertWorld` / the tests enforce:

- 5-7 planets; 1 star; home exists and is `rock`; belt > max planet axis.
- Home: flux ≈ 1 (8 decimals), 270-300 K, 3-6 m/s², escape ≤ 7000 m/s; Pelagos
  home pressure > 50, N2/O2-family atmosphere, magnetic true.
- Home moon: parent is home, 10-18 R_home, positive period; it is the first
  moon; all moons are 10-18 R_parent.
- Planet axes sorted; belt outside; body count = planets + moons.
- Unique IDs/names/safe patterns; colors `#rrggbb`; finite positive mass/radius/
  axis/period/temp/pressure/dose/flux; formulas g = GM/r² and v_esc =
  sqrt(2GM/r) to 9 decimals.
- Kepler: every body's period matches `2π sqrt(a³/GM)` around its parent mass
  (primary-mass approximation) to 0.1%.
- Mass-luminosity for non-compact stars; WD ≤ 1.45, NS 1.4-2.15, BH ≥ 3 M☉.
- Determinism/replay; seed-scoped IDs; hostile seeds (empty, space, script,
  emoji, 500 chars, SQL-ish) still produce safe names/IDs and valid worlds.
- 120 seeds valid; 60 seeds mixed kinds/plural moons; 200 Kepler; 200 surface;
  200 order/belt; 500 luminosity; 3000 seeds with all compact classes and
  assertions on compact worlds. Runtime ~1.2 s for the world suite.

Commands:

```text
npx vitest run src/world.test.ts  # focused acceptance: 15/15, ~1.1 s
npm test -- world                 # repo script filter; note it also loads
                                  # e2e/loop.spec.ts, which fails under Vitest
                                  # because of the Playwright dual runner
                                  # (pre-existing, unrelated to world)
npx tsc --noEmit                  # no diagnostics in world files;
                                  # repo-wide currently has unrelated
                                  # debug.test.ts -> flight.test.ts export errors
```

The suite was observed failing on the stub (`Pelagos opens on a solar primary`
red) and then green after implementation. `npx vitest run src/world.test.ts` is
the clean acceptance command; `npm test -- world` inherits the repo's e2e/Playwright
loading issue.

## 7. Gameplay assumptions and limitations

1. **Two-body circular orbits only.** No eccentricity, inclination, precession,
   tides, n-body integration, collisions or Hill stability. `flight.ts` routes
   with the same primary-mass Kepler periods, so generated periods are
   consistent with the flight planner.
2. **Moon zone is a game abstraction.** Every moon is 10-18 planet radii and the
   home moon is first. For compact hosts the Hill sphere can be much smaller
   than 10 planet radii; the generated moon is therefore reachable in the game's
   route model, not guaranteed to be a dynamically stable satellite. The PRD
   excludes n-body/Hill simulation, so this is a documented limitation rather
   than a bug.
3. **Compact luminosities are effective.** WD/NS/BH hosts use 0.005/0.001/0.0001
   L☉ to place the HZ at 0.0707/0.0316/0.01 AU. Real accretion or AGN luminosity
   can be orders of magnitude higher; the game treats the host's effective
   radiation environment, not a measured spectrum.
4. **Greenhouse/dose are tuned proxies.** They reproduce qualitative regimes and
   severity bands; they are not radiative-convective or dosimetry models. Dose
   is mSv/day on a relative scale, with a 12× compact boost and a 3× moon factor.
5. **No atmosphere optics, clouds, seasons, axial tilt, oceans or geology.**
   `temp`, `pressure`, `atmosphere` and `magnetic` are state fields for UI, life
   and flight, not a climate simulation.
6. **Names/IDs are deterministic and seed-scoped.** The 80-word pool plus numeric
   suffixes keeps names safe and unique; IDs include a hash of seed+index. There
   is no external name service or random rename.
7. **No external dependencies.** `src/world.ts` is pure TypeScript with only
   `model` type imports; `world.test.ts` uses Vitest (already a project
   dependency). Generation is O(bodies) per seed with 3000-seed stress runs
   completing in seconds.

## 8. Reproduction / verification notes

- Run `npx vitest run src/world.test.ts` after any change; the suite includes
  the 3000-seed compact sweep, so a regression in class ranges, home constraints
  or moon factors fails quickly. (`npm test -- world` also loads the pre-existing
  e2e/Playwright spec under Vitest, so use the explicit file filter for a clean
  world signal.)
- `Pelagos` is deterministic and first-class; `generate('Pelagos')` can be used
  as a save/replay fixture.
- To add a star class or distribution, update `STAR_CLASSES`/ranges in
  `src/world.ts`, the distribution table here, and the relevant assertions; the
  3000-seed test will catch out-of-contract compact mass/home/moon changes.
- Source links were checked on 2026-12-19; values may be revised if a primary
  source is updated. This file is the ledger; `DATA_SOURCES.md` is the raw-data
  companion.
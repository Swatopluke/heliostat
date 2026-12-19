# Life support and habitat simulation — formulas, data ledger, tuning

This is the life-support half of the data ledger referenced by `PRD.md`
(`DATA_SOURCES.md` was not present in the working tree). It covers
`src/life.ts` only: one aggregate habitat, 12 ordered slots, four crew by
default, integer-hour ticks. `src/model.ts` remains the wire boundary; this
module imports types from it and nothing else.

All rates advance on the same integer hour whether the base is visible or not.
There is no randomness, no wall-clock catch-up and no frame-rate dependence.
A one-hour loop and a single `step` call that jumps forward are equivalent
after the first call: a first call of 24 hours or more fast-forwards whole
hours from 0 so a long mission can be advanced in one call; a smaller first
call is one hour.

Units follow `model.ts`: `o2`, `co2`, `water`, `food`, `ore` are kg;
`charge` is kWh; `temp` is K; `dose` is mSv; `health` is %; `power`/`load`
are kW. `air()` returns kPa.

## Public API

| Export | Purpose |
|---|---|
| `createBase(body: Body): Base` | Four crew, 12 empty slots, 30,000 kg ore, 1,200 kg water, 300 kg food, 40 kWh charged, 21.00 kPa O2, 0.04 kPa CO2, 101.3 kPa, `temp = body.temp`. |
| `build(base, body, slot, unit): string` | Places or removes a unit. Returns `''` on success, else an error string. Mutates `slots` and `ore`. Dismantling refunds the full current `cost(unit, body)`. |
| `cost(unit, body): number` | Ore mass in kg for one unit, rounded to an integer. Pure. |
| `step(base, body, hour): void` | Advances one hour (or fast-forwards on the first/jumped call). Mutates one base. |
| `air(base): { o2, co2, pressure }` | Partial pressures and total pressure in kPa from the ideal gas law. |
| `capacity(base): number` | Bus capacity in kWh: 40 kWh emergency bus + 25 kWh per `battery` unit. |

`createBase` is the only constructor. `air` and `step` use non-enumerable
`WeakMap` metadata (cabin N2 moles, tick clock, last casualty cause) so the
serialized `Base` stays exactly the `model.ts` shape. A hand-built `Base`
without metadata still gets a 60 m³ cabin and a 285 K N2 reference.

## 1. Reference crew rates (NASA BVAD)

Nominal average values, kg per crewmember per day (CM-d):

| Stream | Value | Notes |
|---|---:|---|
| O2 consumed | 0.84 | BVAD nominal; 82 kg reference astronaut is 0.895 in the 2022 revision. |
| CO2 produced | 1.00 | BVAD nominal; 1.085 for the 82 kg reference. |
| Food solids | 0.62 | Dry edible mass. |
| Drinking + food-prep water | 3.52 | BVAD 2016 table. |
| Urine flush water | 0.50 | BVAD 2016 table. |
| Wash water | 1.29 | BVAD 2016 table. |
| **Total potable/use water** | **5.31** | Sum of the three BVAD lines. |
| Respiration + perspiration condensate | 2.28 | Wastewater stream. |
| Urine + flush | 2.00 | Wastewater stream. |
| Used wash | 1.29 | Wastewater stream. |
| Metabolic water returned | 0.25 used | BVAD tables show ~0.35; 0.25 is a small tuning-down. |

The model uses a single 5.31 kg/CM-d water use and a 4.8 kg/CM-d wastewater
collection (condensate + urine/flush + wash), 93% recovery by the `recycler`.
The 0.51 kg/CM-d difference between use and collection is the food water and
net metabolic overshoot that the simple ledger does not track. With the
recycler, the high-g water balance is:

```
water loss/CM-d = 5.31 - 4.8*0.93 - 0.25 + (1.125*0.84 - 0.81818*1.00)
                = 5.31 - 4.464 - 0.25 + 0.127
                = 0.723 kg/CM-d
```

The last term is electrolysis water (1.125 kg per kg O2) minus Sabatier water
(0.81818 kg per kg CO2 processed) at nominal 0.84 O2 and 1.00 CO2.

Sources: NASA/TP-2015-218570/Rev1, *Life Support Baseline Values and Assumptions
Document* (2018), and the AIAA 2016 deep-space LSS paper's Table 1
(0.84 O2, 1.00 CO2, 0.62 food, 3.52/0.50/1.29 water, 2.28/2.00/1.29 wastes).
BVAD values are averages with roughly ±25% individual variation; the 2022
revision uses 0.895 O2 and 1.085 CO2 for an 82 kg crewmember. This ledger uses
the older nominal 0.84/1.00 because it is the widely used planning rate and
keeps the 4-crew ISS-scale load near 9.6 kW.

## 2. Cabin atmosphere and ideal gas

Cabin volume is fixed at 60 m³ (15 m³ per crew at four people). The cabin is
one mixed gas volume with buffer gas; there are no leaks, hatches or pipe
paths (PRD abstraction).

For species mass `m_i`, molar mass `M_i`, gas constant `R = 8.314462618`,
temperature `T` in K and volume `V` in m³:

```
p_i = (m_i / M_i) * R * T / V        [Pa]
p_i[kPa] = p_i[Pa] / 1000
P_total = p_O2 + p_CO2 + p_N2
```

`createBase` fills the cabin to 101.3 kPa at `body.temp` with O2 = 21.00 kPa,
CO2 = 0.04 kPa and N2 as the remainder (79.23% by the fixture's exact 21.00 kPa
target). Because N2 moles are fixed, doubling `temp` doubles total pressure
(101.3 → 202.6 kPa) at constant masses, which the landing test checks.

The PRD/ NASA design point is 101.3 kPa with 21% O2; the game uses 21.00 kPa
exact and a 0.04 kPa CO2 setpoint. Warning thresholds are deliberately looser
than flight limits so a player sees a trend before a casualty:

| Quantity | Warning | Casualty cause | Flight reference |
|---|---:|---:|---|
| ppO2 | < 19.5 kPa | < 12 kPa | 145–155 mmHg (19.3–20.7 kPa) normoxia; suit/prebreathe exceptions |
| ppCO2 | > 0.7 kPa | > 5 kPa | 3 mmHg (0.4 kPa) average 1-h limit; 10–15 mmHg impairment range |
| water | < 100 kg | <= 0 kg | consumable reserve |
| food | < 50 kg | <= 0 kg | consumable reserve |
| temp | outside 270–300 K | < 250 or > 330 K | habitat band |

These thresholds are game risk abstractions, not clinical limits. The PRD
non-goals include engineering-grade dosimetry and medical prediction.

## 3. Per-hour mass balance

Let `c = base.crew`, `h = 1 h`, and `gW`, `gF` be the low-g water and farm
multipliers (Section 7). All rates below are per hour; multiply by 24 for a
crew-day.

```
o2Use        = 0.84 * c / 24
co2Prod      = 1.00 * c / 24
waterUse     = 5.31 * c * gW / 24
wastewater   = 4.80 * c * gW / 24
metabolic    = 0.25 * c / 24
foodUse      = 0.62 * c / 24
```

### 3.1 Electrolysis (`oxygen`)

The oxygen module is demand-driven with a deadband around 21 kPa:

```
pO2 = air(base).o2
rate = o2Use
if pO2 < 19.5 kPa: rate = 1.5 * o2Use
if pO2 > 22.5 kPa: rate = 0.6 * o2Use
O2Produced = min(rate, water / 1.125)        // cannot electrolyze what it lacks
waterForElectrolysis = 1.125 * O2Produced
hydrogen = 0.125 * O2Produced                // 4 kg H2 per 32 kg O2
```

Only when power is available does the module run. If water is zero, O2 falls.

### 3.2 Scrubber and Sabatier (`scrubber`, `recycler`)

```
scrubberRate = 1.15 * c / 24                  // kg CO2/h, 15% margin over 1.00
nTotal       = 101300 * 60 / (R * T)           // moles in the 60 m3 cabin
co2Target    = 0.0004 * nTotal * M_CO2         // mass for the 0.04 kPa setpoint
co2Removed   = co2Prod * (co2 / co2Target)     // below setpoint: proportional
             = min(scrubberRate, co2Prod + co2 - co2Target)
                                                       // above: production + excess
co2Processed = min(co2Removed, 11 * hydrogen)  // Sabatier needs 4 H2 per CO2
waterFromSabatier = 0.81818 * co2Processed     // 36 kg water per 44 kg CO2
```

Without a scrubber, CO2 accumulates. With a scrubber but no recycler, CO2 is
removed but no Sabatier water is made and wastewater recovery is zero. With a
recycler but no oxygen generator there is no electrolysis hydrogen, so Sabatier
does not run.

Stoichiometry used:

```
2 H2O -> 2 H2 + O2       36 kg water -> 32 kg O2 + 4 kg H2
CO2 + 4 H2 -> CH4 + 2 H2O  44 kg CO2 + 4 kg H2 -> 16 kg CH4 + 36 kg H2O
```

The methane and any excess hydrogen are vented. That is the only intentional
mass export in the closed loop; it is why total habitat mass is not strictly
conserved. At nominal rates, Sabatier processes 1.00 kg CO2, returns 0.818 kg
water, and the O2 it enables is 0.727 kg (0.818 * 32/36). Against 0.84 kg O2
demand this is ~86% closure; the remaining 0.113 kg O2 comes from additional
electrolysis whose hydrogen is vented. The ISS operational figure is often
quoted near 50% because flight Sabatier throughput processed about half of
crew CO2, not because the stoichiometry caps at 50%. Our model processes all
captured CO2 and vents the small H2 excess.

### 3.3 Water, O2, CO2, food

```
water_new = max(0, water - waterUse + wastewater*recovery + metabolic
                - waterForElectrolysis + waterFromSabatier)
o2_new    = max(0, o2 - o2Use + O2Produced)
co2_new   = max(0, co2 - co2Removed + co2Prod)
food      = max(0, food - foodUse)
```

`recovery` is 0.93 with a `recycler`, else 0. Food is capped at 10,000 kg;
surplus is not tracked as a separate store.

### 3.4 Farm light yield

```
day        = 0.5 - 0.5*cos(2*pi*((hour mod 24)/24))
light      = (0.35 + 0.65*day) * min(1.4, 0.6 + 0.8*max(0, body.flux))
farmYield  = (20 m² * 0.21 kg/m²/day * light * gF) / 24   // kg per hour
food      += farmYield                     // only with power and a farm
```

At flux 1 and solar noon, `light = 1.0*1.4 = 1.4`; the daily average is about
0.95. The 0.35 night term is artificial grow-light/ambient yield, not a
photoperiod model. The 20 m² and 0.21 kg/m²/day values are tuning, not a NASA
crop model; the PRD explicitly uses daily averages instead of a crop calendar.

### 3.5 Mine

With power, a `mine` adds 0.5 kg ore per hour (12 kg/day). Ore is also the
construction material; mining is the recovery path from the surface.

## 4. Power, battery and heat

```
dayFrac    = 0.5 - 0.5*cos(2*pi*((hour mod 24)/24))
generation = 12*(reactor) + 6*flux*dayFrac*(solar)
load       = 0.8 + 0.6*crew
           + 0.6*oxygen + 0.4*scrubber + 0.8*recycler
           + 1.5*farm + 0.5*thermal + 3.0*mine
charge    += generation - load
charge     = clamp(charge, 0, 40 + 25*batteries)
powerOut   = (charge == 0 and generation < load)
```

A 4-crew full fit with a mine draws 10.0 kW: 0.8 base + 2.4 crew + 0.6 O2 +
0.4 scrubber + 0.8 recycler + 1.5 farm + 0.5 thermal + 3.0 mine. A 12 kW
reactor therefore nets +2 kW, and solar adds daylight output. The NASA ISS
ECLSS average is about 9.6 kW, with the OGA near 4 kW, CDRA near 1 kW and the
water processor near 0.3 kW; the module draws here are aggregated, tuned
values, not those component ratings.

If `powerOut`, the base is offline, life-support production/farm/thermal stop,
and the hour applies a 100%/h health loss (immediate casualty). The 40 kWh
emergency bus at the unfitted 3.2 kW load lasts about 12.5 h, which is why an
unfitted base is alive at 12 h and failing by the mid-teen hours.

Thermal control:

```
with thermal and power:
  waste = 2.5*(reactor) + 0.5*(solar) + 0.5*(farm)
  target = 295 + (waste - 3)*0.2
  temp += clamp(target - temp, -6, 6) * 0.15
without thermal:
  target = body.temp + 5 + 12*(reactor)
  temp += (target - temp) * (1 - exp(-1/24))
```

This is a pooled thermostat/heat-capacity abstraction, not CFD. At 285 K a
reactorless no-thermal habitat drifts toward 290 K; with a reactor toward
302 K, which is why the thermal unit is in the required survival set and why
the no-thermal test exceeds 300 K after 100 h.

## 5. Radiation, flares and shielding

```
shieldCount = number of shield units
GCR rate    = body.dose * (body.magnetic ? 0.5 : 1) * 0.93^shieldCount   [mSv/day]
SPE burst   = 25 * 0.5^min(shieldCount, 2) mSv, added at each 30-day boundary
              when hour > 0, body.flux > 0.6 and !body.magnetic
dose       += GCR rate/24 + (burst on the flare hour)
```

NASA's surface GCR environment is about 0.5 mSv/day, with a 0.05 mSv/day
10% design value; 5–20 g/cm² of aluminum/polyethylene gives about 50% SPE
reduction but only about 7% GCR reduction. The model approximates one `shield`
as that 5–20 g/cm² class: 0.93 per shield for GCR and 0.5 per shield for the
SPE burst, capped at two shields (75% SPE reduction, 13.5% GCR reduction). A
magnetic body halves the background and has no deterministic flare.

The 25 mSv burst is a design-event tuning, not the 1972 August event (roughly
443 mSv at 5 g/cm² in the cited Human Research Program analysis) and not the
250 mSv NASA short-term SPE limit. The 600 mSv career limit is used only for
the `career dose limit reached` warning; dose does not linearly kill crew in
this abstraction, consistent with the PRD's risk-meter non-goal.

## 6. Health, casualties and warnings

Each hour, after stocks and temperature update:

```
cause = first of: ppO2 < 12, ppCO2 > 5, water <= 0, food <= 0,
                 powerOut, temp < 250 or > 330
healthLoss =
    1.5*(19.5 - ppO2)                 if ppO2 < 19.5
  + (ppCO2 - 1)                       if ppCO2 > 1
  + 0.5*(270 - temp)                  if temp < 270
  + 0.1*(temp - 300)                  if temp > 300
  + 100                              if powerOut
  + 20                               if water <= 0 or food <= 0
  + 0.02                              if low-g penalty active
health = max(0, health - healthLoss)
if health == 0 and crew > 0:
    crew -= 1; health = 100; record cause
    if crew == 0: online = false, warning = 'colony lost'
    else: warning = 'casualty: <cause>'
```

Warnings are set in priority order each hour: colony lost; no oxygen generator
or ppO2 < 19.5; no scrubber or ppCO2 > 0.7; water < 100; food < 50; no farm;
power failure; no recycler with water < 800; temperature out of range; dose
rate > 2 mSv/day; health < 50; career dose >= 600 mSv; recent casualty. A
stable full base has `warning === ''`.

These health-loss rates are game risk curves, not a clinical dose-response
model. The PRD explicitly excludes medical prediction and engineering-grade
dosimetry.

## 7. Low gravity

Home worlds in the PRD are 3–6 m/s². Below 7.5 m/s² (~0.76 g), penalties ease
linearly from 3 m/s² to 7.5:

```
t = clamp((7.5 - gravity) / 4.5, 0, 1)
farm multiplier  = 1 - (1 - 0.80)*t      // 0.80 at 3 m/s², 1.0 at 7.5+
water multiplier = 1 + (1.10 - 1)*t      // 1.10 at 3 m/s², 1.0 at 7.5+
```

At 3 m/s² the farm yields 80% and water use is 11% higher; at 6 m/s² the
penalties are about 6.7% and 3.3%. This is tuning based on the PRD's 3–6 m/s²
home range and hydroponic/low-g experience, not a flown NASA surface crop
coefficient. The gravity value in `model.ts` is m/s², not Earth g.

## 8. Build, cost and ore

Base costs (kg), before body factors:

| Unit | Cost |
|---|---:|
| solar | 450 |
| reactor | 1,400 |
| oxygen | 900 |
| scrubber | 700 |
| recycler | 800 |
| farm | 1,100 |
| thermal | 800 |
| shield | 400 |
| mine | 650 |
| battery | 500 |

```
gravityFactor = 0.90 + 0.10*min(max(gravity,0),9)/9
cost = round(baseCost * gravityFactor)
if shield: cost *= 1 + 0.5*max(0, flux - 1)
if mine:   cost *= 1 + 0.2*max(0, gravity - 3)/6
```

`createBase` starts with 30,000 kg ore, enough to fill all 12 slots with a
full mixed set and with repeated heavy units. `build` rejects invalid slots,
occupied slots, unknown units and insufficient ore without mutating; a
successful placement subtracts exactly `cost`; dismantling adds exactly that
same amount. The mine's 0.5 kg/h is the in-game recovery rate. These costs,
the 30,000 kg starting stock and the 0.5 kg/h mining rate are tuning, not
NASA mass breakdowns.

## 9. Tuning versus real values

| Parameter | Game value | Real / NASA reference | Why the difference |
|---|---:|---:|---|
| O2 use | 0.84 kg/CM-d | BVAD 0.84; 0.895 for 82 kg reference | Nominal planning rate; ±25% individual variation. |
| CO2 production | 1.00 kg/CM-d | BVAD 1.00; 1.085 reference | Same. |
| Food | 0.62 kg/CM-d dry | BVAD 0.62 | Same. |
| Water use | 5.31 kg/CM-d | BVAD 3.52+0.50+1.29 = 5.31 | Same total. |
| Wastewater/recovery | 4.80 kg/CM-d at 93% | ISS water recovery ~93–98% | 93% is a conservative round number; 4.80 aggregates the listed streams. |
| Scrubber capacity | 1.15 kg/CM-d | CDRA ~1.0 kg/CM-d; 4.16 kg/day for 4 | 15% margin for trends and transients. |
| Sabatier closure | all captured CO2, ~86% O2 closure | ~50% operational ISS; stoichiometry ~86% at RQ 0.92 | Model processes all CO2 and vents H2/CH4; flight throughput was the limiter. |
| Electrolysis water | 1.125 kg/kg O2 | 36/32 = 1.125 exact | Stoichiometric. |
| Sabatier water | 0.81818 kg/kg CO2 | 36/44 exact | Stoichiometric. |
| ECLSS power | 10.0 kW for 4 crew + mine | ~9.6 kW ISS average; OGA 4, CDRA 1, WPA 0.3 | Aggregated, tuned module draws; not component ratings. |
| Reactor/solar | 12 kW / 6 kW at flux 1 | Not a spacecraft rating | Game-scale generation; battery covers nights. |
| Battery | 40 kWh + 25 kWh each | Not a NASA rating | Emergency bus plus modular storage. |
| Farm | 20 m², 0.21 kg/m²/day, 0.35 night term | NASA BVAD plant models; daily averages per PRD | Game crop model, not a cultivar/light-response model. |
| Low-g | 20% yield loss / 10% water gain at 3 m/s², linear to 7.5 | Low-g/hydroponic experience; no flown surface coefficient | Tuning for the PRD's 3–6 m/s² range. |
| Thermal | 295 K target, 24 h tau, 12 K reactor offset | Pooled thermal control, not CFD | Game abstraction per PRD. |
| Flare | 25 mSv every 30 d when flux > 0.6 | 1972 event ~443 mSv at 5 g/cm²; 250 mSv/SPE limit; 600 mSv career | Design-event tuning, sparse and deterministic. |
| Shield | 0.5 SPE / 0.93 GCR per shield, max 2 | 50% SPE / 7% GCR for 5–20 g/cm² | One shield ≈ that class; cap keeps cost meaningful. |
| CO2/O2 limits | warn 0.7 kPa / 19.5 kPa; cause 5 / 12 kPa | 3 mmHg (0.4 kPa) CO2 1-h limit; 145–155 mmHg O2 | Looser game thresholds so warnings precede casualties. |
| Health loss | 1.5/ kPa O2, 1/ kPa CO2, etc. | Not clinical | Risk curve, not dosimetry/medicine. |
| Ore | 30,000 kg start; 0.5 kg/h mine | Not a NASA mass breakdown | Economy tuning. |

## 10. Verification and conservation

`src/life.test.ts` has 28 tests. Key checks:

- Landing fixture: 4 crew, 12 null slots, charge = capacity, 21.00/0.04/101.3
  kPa, pressure doubling with temperature.
- Build/refund: exact ore delta equals `cost`, occupied/invalid/insufficient
  errors, full dismantling refund, 12-slot fill.
- Unfitted: alive at 12 h (4 crew, online), offline with zero crew by 36 h;
  the 40 kWh bus at 3.2 kW gives the ~12.5 h boundary.
- Full seven-module home (reactor, oxygen, scrubber, recycler, farm, thermal,
  mine in slots 0–6): 31 days at 4 crew, then crew set to 3 and another 31
  days, across gravity 3/4/6 and temperature 270/300 K. All stay online with
  ppO2 > 19, ppCO2 < 0.5, water > 500 kg, food > 100 kg.
- Closed-loop water: 100 days on a high-gravity base with reactor, oxygen,
  scrubber, recycler, thermal; loss matches the 0.723 kg/CM-d formula within
  30 kg (expected ~289 kg).
- Closed-loop O2: 100 days, O2 mass drift < 1 kg, ppCO2 < 0.25 kPa.
- Shortages: no scrubber → CO2 rises and warns; no oxygen → O2 falls and
  warns; no farm → food falls and warns; no recycler → water falls faster and
  warns below 800 kg; solar-only has a daylight power cycle; solar-heavy load
  without a reactor loses the bus and colony; losing O2 causes a casualty and
  warning.
- Radiation: shield reduces 31-day dose; a 31st-day flare adds > 5 mSv;
  low-g reduces farm yield and raises water use relative to high-g.
- Thermal: controlled base holds 293–297 K; no-thermal base with reactor
  exceeds 300 K after 100 h.
- Long run: 100 days finite and non-negative; a single `step` can
  fast-forward 62 days; all stocks finite and non-negative.
- Power: solar-only charge is higher at noon than after a full day-night cycle;
  reactor keeps the bus charged; power shortage sheds the bus.

Verified snapshot (home, 31 d at 4 crew then 31 d at 3, seven modules in
slots 0–6): crew 3, online, ppO2 21.74 kPa, ppCO2 0.0405 kPa, water 1,028.9 kg,
food 373.3 kg, 295.0 K, 40/40 kWh, 12 kW generation vs 9.4 kW load, 24,726 kg
ore, 87.2 mSv, 97.0% health, warning `''`.

Run:

```
npm test -- life
npx tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution Bundler --types vite/client,node src/life.ts src/life.test.ts
```

The isolated typecheck covers this module and its tests. A whole-project
`tsc --noEmit` also includes other teams' in-flight files (`src/world.ts`,
`src/debug.test.ts`) and is not a gate for this deliverable.

The suite is deterministic; repeated runs give identical final stocks. The
only state outside `Base` is a `WeakMap` tick clock/casualty cause/N2 moles,
which is intentionally not serialized (the game saves `Base`, not derivation
caches).

## 11. Sources

Accessed 2026-12-19. Values are nominal averages; check the primary documents
for ranges and mission-specific assumptions.

1. NASA, *Life Support Baseline Values and Assumptions Document*,
   NASA/TP-2015-218570/Rev1, January 2018 (Anderson, Ewert, Keener).
   https://ntrs.nasa.gov/api/citations/20180001338/downloads/20180001338.pdf
2. AIAA, *Developing a LSS for FP into Deep Space* (2016), Table 1,
   kg per CM-d: 0.84 O2, 1.00 CO2, 0.62 food, 3.52/0.50/1.29 water,
   2.28/2.00/1.29 wastes.
   https://ntrs.nasa.gov/api/citations/20100036823/downloads/20100036823.pdf
3. NASA OCHMO Technical Memorandum, *Crew Survivability* (BVAD ranges,
   0.84/1.00 nominal, ±25% individual variation, CO2 3 mmHg limit).
   https://nasa.gov/wp-content/uploads/2024/07/ochmo-tb-047-crew-survivability.pdf
4. NASA, *Radiation Protection* technical brief (600 mSv career, 250 mSv/SPE,
   5–20 g/cm² ≈ 50% SPE / 7% GCR, ~0.5 mSv/day surface).
   https://nasa.gov/wp-content/uploads/2023/03/radiation-protection-technical-brief-ochmo.pdf
5. NASA, *Radiation Protection* OCHMO presentation (same limits and shielding
   percentages; 1972 event context).
   https://nasa.gov/wp-content/uploads/2023/12/ochmo-tb-020-radiation-protection.pdf
6. NASA-STD-3001 Volume 1 Rev B, space flight radiation requirements
   (V1 4030: 600 mSv career; V1 4031: 250 mSv design SPE).
   https://nasa.gov/wp-content/uploads/2020/10/2022-01-05_nasa-std-3001_vol.1_rev._b_final_draft_with_signature_010522.pdf
7. NASA, *The Oxygen Generation Assembly and the CO2 Reduction Assembly*
   (2018): without CRA ~0.891 kg H2O/CM-day, with CRA ~0.459; ~670 kg/year
   water for four crew just for O2; ~50% operational recovery.
   https://ntrs.nasa.gov/api/citations/20180001134/downloads/20180001134.pdf
8. *Review of carbon dioxide removal and recycling in space* (2026), Nature
   Communications Earth & Environment: ECLSS ~9.6 kW, OGA ~4 kW, CDRA ~1 kW,
   WPA ~0.3 kW, 4.16 kg/day CO2 for four, Sabatier ~50% operational,
   CH4/H2 venting.
   https://www.nature.com/articles/s41526-026-00608-x
9. NASA HRPR, *Acute* (1972 August event ~443 mSv at 5 g/cm²; 250 mSv BFO
   design SPE; 5–10 g/cm² storm shelter).
   https://humanresearchroadmap.nasa.gov/evidence/other/Acute.pdf

The 2022 BVAD revision (0.895 O2 / 1.085 CO2 for an 82 kg crewmember) is the
main sensitivity check: substituting those values raises O2/CO2 loads about
7%, which the 15% scrubber margin and 12 kW reactor absorb; water/food and
power draws would need a matching tuning pass.
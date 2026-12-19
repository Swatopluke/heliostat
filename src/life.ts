import type { Base, Body, Unit } from './model'

// ---------------------------------------------------------------------------
// Heliostat life support: one aggregate habitat, one-hour ticks.
//
// All rates are per hour unless a name says day. The module is pure math over
// the Base record; it never reads clocks, storage or the DOM. WeakMaps hold
// only derivation metadata (cabin gas moles, tick clock, last casualty) so the
// serialized Base stays exactly the shape in model.ts.
// ---------------------------------------------------------------------------

const R_GAS = 8.314462618 // J mol^-1 K^-1
const CABIN_VOLUME_M3 = 60 // m^3, 15 m^3 per crew at four people
const O2_KG_PER_MOL = 0.0319988
const CO2_KG_PER_MOL = 0.04401
const CABIN_PRESSURE_PA = 101300 // 101.3 kPa, the fixture's setpoint
const O2_FRACTION = 21 / 101.3 // kept at 21.00 kPa at the setpoint
const N2_FRACTION = 1 - O2_FRACTION - 0.0004 // remainder, so the fixture sums to the setpoint

// Water electrolysis: 2 H2O -> 2 H2 + O2. 36 kg water gives 32 kg O2 + 4 kg H2.
const WATER_PER_O2_KG = 36 / 32 // 1.125
const H2_PER_O2_KG = 4 / 32 // 0.125
// Sabatier: CO2 + 4 H2 -> CH4 + 2 H2O. 44 kg CO2 needs 4 kg H2, makes 36 kg water.
const CO2_PER_H2_KG = 44 / 4 // 11
const WATER_PER_CO2_KG = 36 / 44 // 0.81818

// NASA BVAD (2018 Rev 1) nominal values, kg per crewmember per day.
const O2_KG_PER_CREW_DAY = 0.84
const CO2_KG_PER_CREW_DAY = 1.0
const FOOD_KG_PER_CREW_DAY = 0.62
const WATER_USE_KG_PER_CREW_DAY = 5.31 // NASA BVAD: 3.52 drinking/food + 0.50 flush + 1.29 wash
const WASTEWATER_KG_PER_CREW_DAY = 4.8 // condensate + urine/flush + wash return
const WATER_RECOVERY = 0.93
const METABOLIC_WATER_KG_PER_CREW_DAY = 0.25
const SCRUBBER_KG_PER_CREW_DAY = 1.15 // CDRA capacity with margin

// Farm: 20 m^2, 0.21 kg/m^2/day at full sun; low gravity cuts yield 20%.
const FARM_AREA_M2 = 20
const FARM_YIELD_KG_PER_M2_DAY = 0.21
const LOW_G_FARM_YIELD = 0.8
const LOW_G_WATER = 1.1

const REACTOR_KW = 12
const SOLAR_KW = 6
const BASE_KW = 0.8
const CREW_KW = 0.6
const OXYGEN_KW = 0.6
const SCRUBBER_KW = 0.4
const RECYCLER_KW = 0.8
const FARM_KW = 1.5
const THERMAL_KW = 0.5
const MINE_KW = 3.0
const BATTERY_KWH = 25
const EMERGENCY_KWH = 40
const ORE_START_KG = 30000
const WATER_START_KG = 1200
const FOOD_START_KG = 300
const FOOD_CAP_KG = 10000
const MINE_KG_PER_HOUR = 0.5
const O2_TARGET_LOW_KPA = 19.5
const O2_TARGET_HIGH_KPA = 22.5
const CO2_WARN_KPA = 0.7
const TEMP_LOW_K = 270
const TEMP_HIGH_K = 300
const TEMP_TARGET_K = 295
const FLARE_EVERY_DAYS = 30
const FLARE_DOSE_MSV = 25
const CAREER_DOSE_MSV = 600

const UNITS: Unit[] = [
  'solar',
  'reactor',
  'oxygen',
  'scrubber',
  'recycler',
  'farm',
  'thermal',
  'shield',
  'mine',
  'battery',
]
const UNIT_SET: ReadonlySet<Unit> = new Set(UNITS)

const BASE_COST: Record<Unit, number> = {
  solar: 450,
  reactor: 1400,
  oxygen: 900,
  scrubber: 700,
  recycler: 800,
  farm: 1100,
  thermal: 800,
  shield: 400,
  mine: 650,
  battery: 500,
}

interface AirMeta {
  volume: number
  n2: number // moles, fixed for the cabin
}

const airMeta = new WeakMap<Base, AirMeta>()
const tickClock = new WeakMap<Base, number>()
const casualtyCause = new WeakMap<Base, string>()

function has(base: Base, unit: Unit): boolean {
  return base.slots.includes(unit)
}

function count(base: Base, unit: Unit): number {
  return base.slots.filter((u) => u === unit).length
}

function gravityFactor(body: Body): number {
  const g = Math.min(Math.max(body.gravity, 0), 9)
  return 0.9 + 0.1 * (g / 9)
}

interface GravityPenalty {
  farm: number
  water: number
}

function gravityPenalty(body: Body): GravityPenalty {
  // Home worlds in the PRD sit at 3-6 m/s^2. Below 7.5 m/s^2 (~0.76 g) crop
  // yield falls 20% at 3 m/s^2 and water use rises 10%, easing linearly to
  // no penalty at 7.5. Above that the body is treated as high-g.
  if (body.gravity >= 7.5) return { farm: 1, water: 1 }
  const t = Math.min(1, Math.max(0, (7.5 - body.gravity) / 4.5))
  return {
    farm: 1 - (1 - LOW_G_FARM_YIELD) * t,
    water: 1 + (LOW_G_WATER - 1) * t,
  }
}

// ---------------------------------------------------------------------------
// Public construction and queries
// ---------------------------------------------------------------------------

export function createBase(body: Body): Base {
  const temp = body.temp
  const nTotal = (CABIN_PRESSURE_PA * CABIN_VOLUME_M3) / (R_GAS * temp)
  const b: Base = {
    site: body.id,
    slots: Array<Unit | null>(12).fill(null),
    crew: 4,
    ore: ORE_START_KG,
    o2: O2_FRACTION * nTotal * O2_KG_PER_MOL,
    co2: 0.0004 * nTotal * CO2_KG_PER_MOL,
    water: WATER_START_KG,
    food: FOOD_START_KG,
    charge: EMERGENCY_KWH,
    temp,
    dose: 0,
    health: 100,
    power: 0,
    load: BASE_KW + CREW_KW * 4,
    online: true,
    warning: '',
  }
  airMeta.set(b, { volume: CABIN_VOLUME_M3, n2: N2_FRACTION * nTotal })
  return b
}

export function air(base: Base): { o2: number; co2: number; pressure: number } {
  const meta = airMeta.get(base) ?? {
    volume: CABIN_VOLUME_M3,
    n2: N2_FRACTION * (CABIN_PRESSURE_PA * CABIN_VOLUME_M3) / (R_GAS * 285),
  }
  const partial = (kg: number, molar: number): number =>
    (kg / molar) * (R_GAS * base.temp) / meta.volume / 1000
  const o2 = partial(base.o2, O2_KG_PER_MOL)
  const co2 = partial(base.co2, CO2_KG_PER_MOL)
  const n2 = (meta.n2 * R_GAS * base.temp) / meta.volume / 1000
  return { o2, co2, pressure: o2 + co2 + n2 }
}

export function capacity(base: Base): number {
  return EMERGENCY_KWH + BATTERY_KWH * count(base, 'battery')
}

export function cost(unit: Unit, body: Body): number {
  const base = BASE_COST[unit]
  if (!base) return 0
  let value = base * gravityFactor(body)
  if (unit === 'shield') value *= 1 + 0.5 * Math.max(0, body.flux - 1)
  if (unit === 'mine') value *= 1 + 0.2 * Math.max(0, body.gravity - 3) / 6
  return Math.round(value)
}

export function build(base: Base, body: Body, slot: number, unit: Unit | null): string {
  if (!Number.isInteger(slot) || slot < 0 || slot >= base.slots.length) return 'invalid slot'
  if (unit === null) {
    const existing = base.slots[slot]
    if (!existing) return 'empty slot'
    base.ore += cost(existing, body)
    base.slots[slot] = null
    return ''
  }
  if (!UNIT_SET.has(unit)) return 'unknown unit'
  if (base.slots[slot]) return 'slot occupied'
  const price = cost(unit, body)
  if (base.ore < price) return 'not enough ore'
  base.slots[slot] = unit
  base.ore -= price
  return ''
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

export function step(base: Base, body: Body, hour: number): void {
  const last = tickClock.get(base)
  if (last === undefined) {
    // First call may jump: simulate whole hours from 0 so a single call can
    // run a long mission. One-hour loops still advance one hour per call.
    if (hour <= 0) {
      tick(base, body, 0)
      tickClock.set(base, 1)
      return
    }
    if (hour >= 24) {
      // A first call of a day or more is a mission jump; smaller first calls
      // remain a single-hour step, as the signature promises.
      const end = Math.floor(hour)
      for (let h = 0; h < end; h++) tick(base, body, h)
      tickClock.set(base, end)
      return
    }
    tick(base, body, hour)
    tickClock.set(base, hour + 1)
    return
  }
  if (hour <= last) {
    tick(base, body, hour)
    tickClock.set(base, hour + 1)
    return
  }
  // A jump fast-forwards whole hours; a loop of one-hour calls is identical.
  for (let h = last; h < hour; h++) tick(base, body, h)
  tickClock.set(base, hour)
}

function tick(base: Base, body: Body, hour: number): void {
  if (base.crew <= 0) {
    base.online = false
    base.warning = 'colony lost'
    return
  }

  const day = 0.5 - 0.5 * Math.cos((2 * Math.PI * ((hour % 24) / 24)))
  const penalty = gravityPenalty(body)
  const gl = penalty.water

  // Power: reactor is flat, solar follows the day, battery absorbs the rest.
  let generation = 0
  if (has(base, 'reactor')) generation += REACTOR_KW
  if (has(base, 'solar')) generation += SOLAR_KW * Math.max(0, Math.min(3, body.flux)) * day

  let load = BASE_KW + CREW_KW * base.crew
  if (has(base, 'oxygen')) load += OXYGEN_KW
  if (has(base, 'scrubber')) load += SCRUBBER_KW
  if (has(base, 'recycler')) load += RECYCLER_KW
  if (has(base, 'farm')) load += FARM_KW
  if (has(base, 'thermal')) load += THERMAL_KW
  if (has(base, 'mine')) load += MINE_KW

  const bus = capacity(base)
  let charge = base.charge + generation - load
  let powerOut = false
  if (charge > bus) charge = bus
  if (charge <= 0) {
    charge = 0
    powerOut = generation < load
  }
  base.charge = charge
  base.power = generation
  base.load = load
  const powerOk = !powerOut && (generation > 0 || charge > 0)
  if (powerOut) base.online = false
  else base.online = true

  if (has(base, 'mine') && powerOk) base.ore += MINE_KG_PER_HOUR

  // Crew metabolic rates, scaled to hours and to the low-g water penalty.
  const o2Use = (base.crew * O2_KG_PER_CREW_DAY) / 24
  const co2Prod = (base.crew * CO2_KG_PER_CREW_DAY) / 24
  const waterUse = (base.crew * WATER_USE_KG_PER_CREW_DAY * gl) / 24
  const wastewater = (base.crew * WASTEWATER_KG_PER_CREW_DAY * gl) / 24
  const metabolicWater = (base.crew * METABOLIC_WATER_KG_PER_CREW_DAY) / 24
  const foodUse = (base.crew * FOOD_KG_PER_CREW_DAY) / 24

  // Electrolysis: demand-driven, with a deadband around 21 kPa.
  let o2Produced = 0
  let waterForElectrolysis = 0
  let hydrogen = 0
  if (has(base, 'oxygen') && powerOk) {
    const pO2 = air(base).o2
    let rate = o2Use
    if (pO2 < O2_TARGET_LOW_KPA) rate *= 1.5
    else if (pO2 > O2_TARGET_HIGH_KPA) rate *= 0.6
    const waterLimit = base.water / WATER_PER_O2_KG
    o2Produced = Math.max(0, Math.min(rate, waterLimit))
    waterForElectrolysis = o2Produced * WATER_PER_O2_KG
    hydrogen = o2Produced * H2_PER_O2_KG
  }

  // Scrubber removes CO2; Sabatier uses the electrolysis hydrogen and makes water.
  // Control the cabin to the 0.04 kPa setpoint instead of letting a tiny
  // CO2 inventory cap the scrubber: below setpoint remove proportionally so
  // CO2 rises back; above setpoint remove production plus excess, capped.
  const co2Target =
    0.0004 *
    (CABIN_PRESSURE_PA * CABIN_VOLUME_M3) /
    (R_GAS * base.temp) *
    CO2_KG_PER_MOL
  let co2Removed = 0
  if (has(base, 'scrubber') && powerOk) {
    const scrubberRate = (base.crew * SCRUBBER_KG_PER_CREW_DAY) / 24
    co2Removed =
      base.co2 <= co2Target
        ? co2Prod * (base.co2 / co2Target)
        : Math.min(scrubberRate, co2Prod + (base.co2 - co2Target))
  }
  const co2Processed =
    has(base, 'recycler') && powerOk ? Math.min(co2Removed, hydrogen * CO2_PER_H2_KG) : 0
  const waterFromSabatier = co2Processed * WATER_PER_CO2_KG

  const recovery = has(base, 'recycler') ? WATER_RECOVERY : 0
  base.water = Math.max(
    0,
    base.water - waterUse + wastewater * recovery + metabolicWater - waterForElectrolysis + waterFromSabatier,
  )
  base.o2 = Math.max(0, base.o2 - o2Use + o2Produced)
  base.co2 = Math.max(0, base.co2 - co2Removed + co2Prod)
  base.food = Math.max(0, base.food - foodUse)

  // Farm: area x yield x light x low-g penalty, capped as a store.
  if (has(base, 'farm') && powerOk) {
    const light = (0.35 + 0.65 * day) * Math.min(1.4, 0.6 + 0.8 * Math.max(0, body.flux))
    const farmYield = (FARM_AREA_M2 * FARM_YIELD_KG_PER_M2_DAY * light * penalty.farm) / 24
    base.food = Math.min(FOOD_CAP_KG, base.food + farmYield)
  }

  // Thermal: active control to 295 K; without it the habitat drifts to the
  // body's equilibrium plus reactor waste heat.
  if (has(base, 'thermal') && powerOk) {
    const waste = (has(base, 'reactor') ? 2.5 : 0) + (has(base, 'solar') ? 0.5 : 0) + (has(base, 'farm') ? 0.5 : 0)
    const target = TEMP_TARGET_K + (waste - 3) * 0.2
    base.temp += Math.max(-6, Math.min(6, target - base.temp)) * 0.15
  } else {
    const target = body.temp + 5 + (has(base, 'reactor') ? 12 : 0)
    base.temp += (target - base.temp) * (1 - Math.exp(-1 / 24))
  }

  // Dose: GCR scaled by shielding, plus a deterministic design SPE every 30 days.
  const shields = count(base, 'shield')
  const speReduction = Math.pow(0.5, Math.min(shields, 2))
  const gcrReduction = Math.pow(0.93, shields)
  const doseRate = body.dose * (body.magnetic ? 0.5 : 1) * gcrReduction
  if (
    hour > 0 &&
    Math.floor(hour / (FLARE_EVERY_DAYS * 24)) !== Math.floor((hour - 1) / (FLARE_EVERY_DAYS * 24)) &&
    body.flux > 0.6 &&
    !body.magnetic
  ) {
    base.dose += FLARE_DOSE_MSV * speReduction
  }
  base.dose += doseRate / 24

  // Health and casualties: critical atmosphere, water, food, temperature or power.
  const p = air(base)
  let cause = ''
  if (p.o2 < 12) cause = 'O2'
  else if (p.co2 > 5) cause = 'CO2'
  else if (base.water <= 0) cause = 'water'
  else if (base.food <= 0) cause = 'food'
  else if (powerOut) cause = 'power'
  else if (base.temp < 250 || base.temp > 330) cause = 'heat'

  let healthLoss = 0
  if (p.o2 < 19.5) healthLoss += (19.5 - p.o2) * 1.5
  if (p.co2 > 1) healthLoss += (p.co2 - 1)
  if (base.temp < TEMP_LOW_K) healthLoss += (TEMP_LOW_K - base.temp) * 0.5
  if (base.temp > TEMP_HIGH_K) healthLoss += (base.temp - TEMP_HIGH_K) * 0.1
  if (powerOut) healthLoss += 100
  if (base.water <= 0) healthLoss += 20
  if (base.food <= 0) healthLoss += 20
  if (penalty.water > 1) healthLoss += 0.002
  base.health = Math.max(0, base.health - healthLoss)

  if (base.health <= 0 && base.crew > 0) {
    base.crew -= 1
    base.health = 100
    casualtyCause.set(base, cause || 'health')
    if (base.crew <= 0) {
      base.online = false
      base.warning = 'colony lost'
    } else {
      base.warning = `casualty: ${cause || 'health'}`
    }
  }

  updateWarning(base, p, powerOk, powerOut, doseRate, (unit) => has(base, unit))
}

function updateWarning(
  base: Base,
  p: { o2: number; co2: number; pressure: number },
  powerOk: boolean,
  powerOut: boolean,
  doseRate: number,
  hasUnit: (unit: Unit) => boolean,
): void {
  if (base.crew <= 0) {
    base.online = false
    base.warning = 'colony lost'
    return
  }
  let warning = ''
  if (!hasUnit('oxygen')) warning = 'O2 falling: no oxygen generator'
  else if (p.o2 < O2_TARGET_LOW_KPA) warning = `O2 falling: ${p.o2.toFixed(1)} kPa`
  else if (!hasUnit('scrubber')) warning = 'CO2 rising: no scrubber'
  else if (p.co2 > CO2_WARN_KPA) warning = `CO2 rising: ${p.co2.toFixed(2)} kPa`
  else if (base.water < 100) warning = `water low: ${base.water.toFixed(0)} kg`
  else if (base.food < 50) warning = `food low: ${base.food.toFixed(0)} kg`
  else if (!hasUnit('farm')) warning = 'food declining: no farm'
  else if (!hasUnit('recycler') && base.water < 800) warning = 'water recycling missing'
  else if (!powerOk) warning = 'power failure'
  else if (base.temp < TEMP_LOW_K || base.temp > TEMP_HIGH_K) warning = 'temperature out of range'
  else if (doseRate > 2) warning = 'radiation dose high'
  else if (base.health < 50) warning = 'crew health low'
  else if (base.dose >= CAREER_DOSE_MSV) warning = 'career dose limit reached'
  else if (base.crew < 4 && casualtyCause.has(base)) warning = `casualty: ${casualtyCause.get(base)}`
  base.warning = warning
}
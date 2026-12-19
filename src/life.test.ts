import { expect, test } from 'vitest'
import type { Base, Body, Unit } from './model'
import { build, capacity, cost, createBase, air, step } from './life'

const home: Body = {
  id: 'home', name: 'Home', kind: 'rock', parent: null, mass: 6e23, radius: 3.3e6,
  axis: 1.5e11, period: 8760, phase: 0, gravity: 4, escape: 5000, temp: 285,
  pressure: 1, atmosphere: 'thin', magnetic: false, dose: 0.6, flux: 1, color: '#abc',
}
const highG: Body = { ...home, gravity: 9 }

const core: Unit[] = ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine']

function install(b: Base, body: Body, units: Unit[]): Base {
  for (const u of units) {
    const slot = b.slots.indexOf(null)
    expect(slot).toBeGreaterThanOrEqual(0)
    expect(build(b, body, slot, u)).toBe('')
  }
  return b
}

function fitted(body: Body = home, extra: Unit[] = []): Base {
  return install(createBase(body), body, [...core, ...extra])
}

function runFrom(b: Base, body: Body, start: number, hours: number): void {
  for (let h = start; h < start + hours; h++) step(b, body, h)
}

function run(b: Base, body: Body, hours: number): void {
  runFrom(b, body, 0, hours)
}

test('landing gives four crew an empty, charged, pressurized cabin', () => {
  const b = createBase(home)
  expect(b.site).toBe(home.id)
  expect(b.crew).toBe(4)
  expect(b.slots).toEqual(Array(12).fill(null))
  expect(b.charge).toBeGreaterThan(0)
  expect(b.charge).toBe(capacity(b))
  expect(air(b).o2).toBeCloseTo(21, 1)
  expect(air(b).co2).toBeCloseTo(0.04, 2)
  expect(air(b).pressure).toBeCloseTo(101.3, 1)
  b.temp *= 2
  expect(air(b).pressure).toBeCloseTo(202.6, 1)
})

test('createBase has enough ore to fill every slot', () => {
  const b = createBase(home)
  const fill: Unit[] = ['solar', 'reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine', 'battery', 'shield', 'solar', 'battery']
  fill.forEach((u, i) => expect(build(b, home, i, u)).toBe(''))
  expect(b.slots.every((s) => s !== null)).toBe(true)
  expect(b.ore).toBeGreaterThan(0)
})

test('build charges ore, refuses occupied slots, and dismantle refunds exactly', () => {
  const b = createBase(home)
  const before = b.ore
  expect(build(b, home, 0, 'reactor')).toBe('')
  expect(b.ore).toBe(before - cost('reactor', home))
  expect(b.slots[0]).toBe('reactor')
  expect(build(b, home, 0, 'solar')).toBe('slot occupied')
  expect(build(b, home, 12, 'solar')).toBe('invalid slot')
  expect(build(b, home, -1, 'solar')).toBe('invalid slot')
  expect(build(b, home, 0, null)).toBe('')
  expect(b.ore).toBe(before)
  expect(b.slots[0]).toBeNull()
  expect(build(b, home, 0, null)).toBe('empty slot')
})

test('build refuses to spend ore it does not have', () => {
  const b = createBase(home)
  b.ore = 10
  expect(build(b, home, 0, 'reactor')).toBe('not enough ore')
  expect(b.ore).toBe(10)
  expect(b.slots[0]).toBeNull()
})

test('cost reflects gravity for mining and flux for shielding', () => {
  const lowG = { ...home, gravity: 3 }
  const highG = { ...home, gravity: 9 }
  const bright = { ...home, flux: 4 }
  expect(cost('mine', highG)).toBeGreaterThan(cost('mine', lowG))
  expect(cost('shield', bright)).toBeGreaterThan(cost('shield', home))
  expect(cost('reactor', home)).toBeGreaterThan(0)
})

test('an unfitted base lasts at least twelve hours and then fails', () => {
  const b = createBase(home)
  run(b, home, 12)
  expect(b.crew).toBe(4)
  expect(b.online).toBe(true)
  run(b, home, 24)
  expect(b.online).toBe(false)
  expect(b.crew).toBe(0)
})

test('air tracks oxygen, carbon dioxide and temperature', () => {
  const b = createBase(home)
  b.o2 /= 2
  expect(air(b).o2).toBeCloseTo(10.5, 1)
  const co2Base = createBase(home)
  co2Base.co2 += 1.2
  expect(air(co2Base).co2).toBeGreaterThan(1.05)
  expect(air(co2Base).pressure).toBeGreaterThan(101.3)
})

test('the full module set keeps four crew alive for thirty days', () => {
  const b = fitted(home)
  run(b, home, 24 * 31)
  expect(b.crew).toBe(4)
  expect(b.online).toBe(true)
  expect(air(b).o2).toBeGreaterThan(19)
  expect(air(b).co2).toBeLessThan(0.5)
  expect(b.water).toBeGreaterThan(500)
  expect(b.food).toBeGreaterThan(100)
  expect(b.temp).toBeGreaterThan(270)
  expect(b.temp).toBeLessThan(300)
  expect(b.warning).toBe('')
})

test('the same base survives with crew reduced to three', () => {
  const b = fitted(home)
  b.crew = 3
  run(b, home, 24 * 31)
  expect(b.crew).toBe(3)
  expect(b.online).toBe(true)
  expect(air(b).o2).toBeGreaterThan(19)
  expect(air(b).co2).toBeLessThan(0.5)
  expect(b.water).toBeGreaterThan(500)
  expect(b.food).toBeGreaterThan(100)
})

test('one step can fast-forward a full mission', () => {
  const b = fitted(home)
  step(b, home, 24 * 31)
  expect(b.crew).toBe(4)
  expect(b.online).toBe(true)
  expect(air(b).o2).toBeGreaterThan(19)
  expect(air(b).co2).toBeLessThan(0.5)
  b.crew = 3
  step(b, home, 24 * 62)
  expect(b.crew).toBe(3)
  expect(b.online).toBe(true)
  expect(air(b).o2).toBeGreaterThan(19)
})

test('the seven-module home survives 31 days at gravity 3-6 and 270-300 K, then with three crew', () => {
  for (const gravity of [3, 4, 6]) {
    for (const temp of [270, 300]) {
      const body = { ...home, gravity, temp }
      const b = fitted(body)
      run(b, body, 24 * 31)
      expect(b.crew).toBe(4)
      expect(b.online).toBe(true)
      expect(air(b).o2).toBeGreaterThan(19)
      expect(air(b).co2).toBeLessThan(0.5)
      b.crew = 3
      run(b, body, 24 * 31)
      expect(b.crew).toBe(3)
      expect(b.online).toBe(true)
      expect(air(b).o2).toBeGreaterThan(19)
      expect(air(b).co2).toBeLessThan(0.5)
      expect(b.water).toBeGreaterThan(500)
      expect(b.food).toBeGreaterThan(100)
    }
  }
})

test('the closed water loop closes to the BVAD net rate', () => {
  const b = install(createBase(highG), highG, ['reactor', 'oxygen', 'scrubber', 'recycler', 'thermal'])
  const start = b.water
  run(b, highG, 24 * 100)
  // 5.31 use - 4.8 x 0.93 recovery - 0.25 metabolic + 0.127 electrolysis net
  const expectedLoss = (5.31 - 4.8 * 0.93 - 0.25 + 0.127) * 4 * 100
  expect(Math.abs((start - b.water) - expectedLoss)).toBeLessThan(30)
  expect(b.water).toBeGreaterThan(start - 400)
})

test('oxygen is held without drift when the loop is closed', () => {
  const b = install(createBase(highG), highG, ['reactor', 'oxygen', 'scrubber', 'recycler', 'thermal'])
  run(b, highG, 24 * 100)
  expect(Math.abs(b.o2 - 17.2)).toBeLessThan(1.0)
  expect(air(b).o2).toBeGreaterThan(20.5)
  expect(air(b).co2).toBeLessThan(0.25)
})

test('power shortage sheds the bus and the colony', () => {
  const b = install(createBase(home), home, [
    'solar', 'battery', 'mine', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal',
  ])
  run(b, home, 48)
  expect(b.online).toBe(false)
  expect(b.warning).toMatch(/power|colony lost/i)
})

test('a long run stays finite and never goes negative', () => {
  const b = fitted(home)
  run(b, home, 24 * 100)
  for (const v of [b.ore, b.water, b.food, b.o2, b.co2, b.charge, b.temp, b.dose, b.health]) {
    expect(Number.isFinite(v)).toBe(true)
    expect(v).toBeGreaterThanOrEqual(0)
  }
  expect(b.crew).toBe(4)
})

test('power follows daylight and the battery covers the night', () => {
  const b = createBase(home)
  expect(build(b, home, 0, 'solar')).toBe('')
  expect(build(b, home, 1, 'battery')).toBe('')
  for (let h = 0; h <= 12; h++) step(b, home, h)
  expect(b.power).toBeGreaterThan(4)
  const noon = b.charge
  for (let h = 13; h < 24; h++) step(b, home, h)
  expect(b.charge).toBeLessThan(noon)
  expect(b.online).toBe(true)
  const midnight = createBase(home)
  install(midnight, home, ['solar', 'battery'])
  step(midnight, home, 0)
  expect(midnight.power).toBeLessThan(1)
})

test('a reactor keeps the bus charged through a full day', () => {
  const b = createBase(home)
  expect(build(b, home, 0, 'reactor')).toBe('')
  expect(build(b, home, 1, 'battery')).toBe('')
  const start = b.charge
  run(b, home, 24)
  expect(b.charge).toBeGreaterThanOrEqual(start)
  expect(b.power).toBeGreaterThan(b.load)
})

test('electrolysis and Sabatier hold oxygen and carbon dioxide steady', () => {
  const b = fitted(home)
  run(b, home, 24 * 20)
  const o2 = air(b).o2
  const co2 = air(b).co2
  expect(o2).toBeGreaterThan(20)
  expect(o2).toBeLessThan(22)
  expect(co2).toBeGreaterThan(0.02)
  expect(co2).toBeLessThan(0.25)
})

test('water loss with a closed loop is far below the open-loop rate', () => {
  const closed = fitted(home)
  const openBase = install(createBase(home), home, [
    'reactor', 'oxygen', 'scrubber', 'farm', 'thermal', 'mine',
  ])
  run(closed, home, 24 * 30)
  run(openBase, home, 24 * 30)
  expect(openBase.water).toBeLessThan(closed.water - 400)
  expect(openBase.water).toBeGreaterThan(0)
})

test('no scrubber lets cabin carbon dioxide rise', () => {
  const b = install(createBase(home), home, ['reactor', 'oxygen', 'recycler', 'farm', 'thermal', 'mine'])
  run(b, home, 24)
  expect(air(b).co2).toBeGreaterThan(0.5)
  expect(b.warning).toMatch(/CO2/i)
})

test('no oxygen generator lets cabin oxygen fall', () => {
  const b = install(createBase(home), home, ['reactor', 'scrubber', 'recycler', 'farm', 'thermal', 'mine'])
  run(b, home, 24)
  expect(air(b).o2).toBeLessThan(20.9)
  expect(b.warning).toMatch(/O2/i)
})

test('no farm lets food run down', () => {
  const b = install(createBase(home), home, ['reactor', 'oxygen', 'scrubber', 'recycler', 'thermal', 'mine'])
  run(b, home, 120)
  expect(b.food).toBeLessThan(300 - 10)
  expect(b.warning).toMatch(/food/i)
})

test('low gravity reduces farm yield', () => {
  const low = { ...home, gravity: 3 }
  const high = { ...home, gravity: 9 }
  const a = fitted(low)
  const c = fitted(high)
  run(a, low, 100)
  run(c, high, 100)
  expect(a.food).toBeLessThan(c.food)
})

test('thermal holds temperature while an unthermal habitat drifts hot', () => {
  const controlled = fitted(home)
  const hot = createBase(home)
  install(hot, home, ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'mine'])
  run(controlled, home, 100)
  run(hot, home, 100)
  expect(controlled.temp).toBeGreaterThan(293)
  expect(controlled.temp).toBeLessThan(297)
  expect(hot.temp).toBeGreaterThan(300)
})

test('shielding reduces accumulated dose and a flare adds a burst', () => {
  const radiated: Body = { ...home, dose: 5, flux: 1.4 }
  const bare = fitted(radiated)
  const sheltered = createBase(radiated)
  install(sheltered, radiated, [...core, 'shield'])
  run(bare, radiated, 24 * 31)
  run(sheltered, radiated, 24 * 31)
  expect(sheltered.dose).toBeLessThan(bare.dose)

  const a = createBase(radiated)
  install(a, radiated, core)
  run(a, radiated, 24 * 30)
  const before = a.dose
  runFrom(a, radiated, 24 * 30, 2)
  expect(a.dose).toBeGreaterThan(before + 5)
})

test('low gravity adds a water penalty', () => {
  const low = { ...home, gravity: 3 }
  const high = { ...home, gravity: 9 }
  const a = fitted(low)
  const c = fitted(high)
  run(a, low, 24 * 30)
  run(c, high, 24 * 30)
  expect(a.water).toBeLessThan(c.water)
})

test('losing oxygen causes a casualty and a warning', () => {
  const b = install(createBase(home), home, ['reactor', 'scrubber', 'recycler', 'farm', 'thermal', 'mine'])
  run(b, home, 120)
  expect(b.crew).toBeLessThan(4)
  expect(b.warning).toMatch(/colony lost|O2|casualty/i)
})

test('ore is conserved across build and dismantle', () => {
  const b = createBase(home)
  const start = b.ore
  expect(build(b, home, 0, 'farm')).toBe('')
  const afterBuild = b.ore
  expect(start - afterBuild).toBe(cost('farm', home))
  expect(build(b, home, 0, null)).toBe('')
  expect(b.ore).toBe(start)
})

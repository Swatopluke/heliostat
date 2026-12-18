import { expect, test } from 'vitest'
import type { Body, Unit } from './model'
import { build, capacity, cost, createBase, air, step } from './life'

const home: Body = {
  id: 'home', name: 'Home', kind: 'rock', parent: null, mass: 6e23, radius: 3.3e6,
  axis: 1.5e11, period: 8760, phase: 0, gravity: 4, escape: 5000, temp: 285,
  pressure: 1, atmosphere: 'thin', magnetic: false, dose: 0.6, flux: 1, color: '#abc',
}

const core: Unit[] = ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine']

function fitted(body: Body = home, extra: Unit[] = []): Base {
  const b = createBase(body)
  for (const u of [...core, ...extra]) {
    const slot = b.slots.indexOf(null)
    expect(slot).toBeGreaterThanOrEqual(0)
    expect(build(b, body, slot, u)).toBe('')
  }
  return b
}

function run(b: Base, body: Body, hours: number): void {
  for (let h = 0; h < hours; h++) step(b, body, h)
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
  b.co2 += 1
  expect(air(b).co2).toBeGreaterThan(0.9)
  expect(air(b).pressure).toBeGreaterThan(101.3)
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
  step(b, home, 11)
  const midday = b.charge
  step(b, home, 23)
  expect(b.charge).toBeLessThan(midday)
  expect(b.online).toBe(true)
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
  expect(co2).toBeLessThan(0.1)
})

test('water loss with a closed loop is far below the open-loop rate', () => {
  const closed = fitted(home)
  const open = fitted(home, []) // replace recycler below
  // rebuild without recycler by constructing a separate base
  const openBase = createBase(home)
  for (const u of ['reactor', 'oxygen', 'scrubber', 'farm', 'thermal', 'mine']) {
    expect(build(openBase, home, openBase.slots.indexOf(null), u)).toBe('')
  }
  run(closed, home, 24 * 30)
  run(openBase, home, 24 * 30)
  expect(openBase.water).toBeLessThan(closed.water - 400)
  expect(openBase.water).toBeGreaterThan(0)
})

test('no scrubber lets cabin carbon dioxide rise', () => {
  const b = createBase(home)
  for (const u of ['reactor', 'oxygen', 'recycler', 'farm', 'thermal', 'mine']) {
    expect(build(b, home, b.slots.indexOf(null), u)).toBe('')
  }
  run(b, home, 24)
  expect(air(b).co2).toBeGreaterThan(0.5)
  expect(b.warning).toMatch(/CO2/i)
})

test('no oxygen generator lets cabin oxygen fall', () => {
  const b = createBase(home)
  for (const u of ['reactor', 'scrubber', 'recycler', 'farm', 'thermal', 'mine']) {
    expect(build(b, home, b.slots.indexOf(null), u)).toBe('')
  }
  run(b, home, 24)
  expect(air(b).o2).toBeLessThan(20.9)
  expect(b.warning).toMatch(/O2/i)
})

test('no farm lets food run down', () => {
  const b = createBase(home)
  for (const u of ['reactor', 'oxygen', 'scrubber', 'recycler', 'thermal', 'mine']) {
    expect(build(b, home, b.slots.indexOf(null), u)).toBe('')
  }
  run(b, home, 48)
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
  for (const u of ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'mine']) {
    expect(build(hot, home, hot.slots.indexOf(null), u)).toBe('')
  }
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
  for (const u of [...core, 'shield']) {
    expect(build(sheltered, radiated, sheltered.slots.indexOf(null), u)).toBe('')
  }
  run(bare, radiated, 24 * 31)
  run(sheltered, radiated, 24 * 31)
  expect(sheltered.dose).toBeLessThan(bare.dose)

  const a = createBase(radiated)
  const b2 = createBase(radiated)
  for (const u of ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine']) {
    expect(build(a, radiated, a.slots.indexOf(null), u)).toBe('')
    expect(build(b2, radiated, b2.slots.indexOf(null), u)).toBe('')
  }
  run(a, radiated, 24 * 30)
  const before = a.dose
  run(a, radiated, 2)
  expect(a.dose).toBeGreaterThan(before + 5)
  expect(b2.dose).toBeGreaterThan(0)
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
  const b = createBase(home)
  for (const u of ['reactor', 'scrubber', 'recycler', 'farm', 'thermal', 'mine']) {
    expect(build(b, home, b.slots.indexOf(null), u)).toBe('')
  }
  run(b, home, 120)
  expect(b.crew).toBeLessThan(4)
  expect(b.warning).toMatch(/casualty|O2/i)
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

import { expect, test } from 'vitest'
import type { Body, Unit } from './model'
import { createBase, air, capacity } from './life'

const home: Body = {
  id: 'home', name: 'Home', kind: 'rock', parent: null, mass: 6e23, radius: 3.3e6,
  axis: 1.5e11, period: 8760, phase: 0, gravity: 4, escape: 5000, temp: 285,
  pressure: 1, atmosphere: 'thin', magnetic: false, dose: 0.6, flux: 1, color: '#abc',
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

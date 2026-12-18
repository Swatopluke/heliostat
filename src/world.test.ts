import { describe, expect, test } from 'vitest'
import type { Body, System } from './model'
import { generate, keplerPeriodHours } from './world'

const AU = 149597870700
const G = 6.67430e-11
const MSUN = 1.98847e30
const ME = 5.9722e24

const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/
const HEX = /^#[0-9a-f]{6}$/i

const planets = (s: System) => s.bodies.filter((b) => b.parent === s.star.name)
const moons = (s: System) => s.bodies.filter((b) => b.kind === 'moon')
const home = (s: System) => {
  const b = s.bodies.find((b) => b.id === s.home)
  if (!b) throw new Error(`missing home ${s.home}`)
  return b
}
const homeMoon = (s: System) => moons(s).find((m) => m.parent === s.home)
const byId = (s: System) => new Map(s.bodies.map((b) => [b.id, b]))

function expectConsistent(b: Body, label: string) {
  expect(b.mass, `${label}: mass`).toBeGreaterThan(0)
  expect(b.radius, `${label}: radius`).toBeGreaterThan(0)
  expect(b.axis, `${label}: axis`).toBeGreaterThan(0)
  expect(b.period, `${label}: period`).toBeGreaterThan(0)
  expect(Number.isFinite(b.phase), `${label}: phase`).toBe(true)
  expect(b.phase, `${label}: phase range`).toBeGreaterThanOrEqual(0)
  expect(b.phase, `${label}: phase range`).toBeLessThan(2 * Math.PI)
  expect(b.gravity, `${label}: gravity`).toBeGreaterThan(0)
  expect(b.escape, `${label}: escape`).toBeGreaterThan(0)
  expect(Number.isFinite(b.temp), `${label}: temp`).toBe(true)
  expect(b.temp, `${label}: temp`).toBeGreaterThan(0)
  expect(b.pressure, `${label}: pressure`).toBeGreaterThanOrEqual(0)
  expect(b.atmosphere.length, `${label}: atmosphere`).toBeGreaterThan(0)
  expect(typeof b.magnetic, `${label}: magnetic`).toBe('boolean')
  expect(b.dose, `${label}: dose`).toBeGreaterThanOrEqual(0)
  expect(Number.isFinite(b.dose), `${label}: dose`).toBe(true)
  expect(b.flux, `${label}: flux`).toBeGreaterThan(0)
  expect(b.color, `${label}: color`).toMatch(HEX)

  const g = (G * b.mass) / (b.radius * b.radius)
  expect(b.gravity / g, `${label}: gravity formula`).toBeCloseTo(1, 9)
  const e = Math.sqrt((2 * G * b.mass) / b.radius)
  expect(b.escape / e, `${label}: escape formula`).toBeCloseTo(1, 9)
}

function assertWorld(s: System, label: string) {
  expect(s.seed, `${label}: seed`).toBeTypeOf('string')
  expect(s.star.color, `${label}: star color`).toMatch(HEX)
  expect(s.star.mass, `${label}: star mass`).toBeGreaterThan(0)
  expect(s.star.luminosity, `${label}: star luminosity`).toBeGreaterThan(0)
  expect(Number.isFinite(s.star.temp), `${label}: star temp`).toBe(true)

  const ps = planets(s)
  expect(ps.length, `${label}: planet count`).toBeGreaterThanOrEqual(5)
  expect(ps.length, `${label}: planet count`).toBeLessThanOrEqual(7)
  expect(new Set(ps.map((p) => p.id)).size, `${label}: unique planet ids`).toBe(ps.length)
  expect(new Set(ps.map((p) => p.name)).size, `${label}: unique planet names`).toBe(ps.length)
  for (const p of ps) {
    expect(p.id, `${label}: ${p.name} id`).toMatch(SAFE_ID)
    expect(p.name, `${label}: ${p.id} name`).toMatch(SAFE_NAME)
    expect(p.parent, `${label}: ${p.id} parent`).toBe(s.star.name)
    expect(['rock', 'ice', 'giant']).toContain(p.kind)
    expectConsistent(p, `${label}: ${p.name}`)
  }

  const ms = moons(s)
  expect(ms.length, `${label}: moon count`).toBeGreaterThanOrEqual(2)
  for (const m of ms) {
    expect(m.kind, `${label}: ${m.name} kind`).toBe('moon')
    expect(m.id, `${label}: ${m.name} id`).toMatch(SAFE_ID)
    expect(m.name, `${label}: ${m.id} name`).toMatch(SAFE_NAME)
    expect(m.parent, `${label}: ${m.name} parent`).toBeTruthy()
    const p = byId(s).get(m.parent)
    expect(p, `${label}: ${m.name} parent exists`).toBeDefined()
    expect(m.axis, `${label}: ${m.name} orbit`).toBeGreaterThan(3 * p!.radius)
    expectConsistent(m, `${label}: ${m.name}`)
  }

  const h = home(s)
  expect(h.kind, `${label}: home kind`).toBe('rock')
  expect(h.flux, `${label}: home flux`).toBeCloseTo(1, 8)
  expect(h.temp, `${label}: home temp`).toBeGreaterThanOrEqual(270)
  expect(h.temp, `${label}: home temp`).toBeLessThanOrEqual(300)
  expect(h.gravity, `${label}: home gravity`).toBeGreaterThanOrEqual(3)
  expect(h.gravity, `${label}: home gravity`).toBeLessThanOrEqual(6)
  expect(h.escape, `${label}: home escape`).toBeLessThanOrEqual(7000)

  const hm = homeMoon(s)
  expect(hm, `${label}: home moon`).toBeDefined()
  expect(hm!.parent, `${label}: home moon parent`).toBe(h.id)
  expect(hm!.axis, `${label}: home moon orbit`).toBeGreaterThanOrEqual(10 * h.radius)
  expect(hm!.axis, `${label}: home moon orbit`).toBeLessThanOrEqual(18 * h.radius)
  expect(hm!.period, `${label}: home moon period`).toBeGreaterThan(0)

  expect(s.belt, `${label}: belt`).toBeGreaterThan(0)
  expect(s.belt, `${label}: belt beyond planets`).toBeGreaterThan(
    Math.max(...ps.map((p) => p.axis)),
  )

  expect(new Set(s.bodies.map((b) => b.id)).size, `${label}: unique ids`).toBe(s.bodies.length)
  expect(new Set(s.bodies.map((b) => b.name)).size, `${label}: unique names`).toBe(s.bodies.length)
  for (const b of s.bodies) expectConsistent(b, `${label}: ${b.name}`)
}

describe('world generation', () => {
  test('Pelagos opens on a solar primary', () => {
    const system = generate('Pelagos')
    expect(system.seed).toBe('Pelagos')
    expect(system.star).toMatchObject({ kind: 'G dwarf', mass: 1, luminosity: 1, temp: 5772 })
  })

  test('Pelagos is a sunlike showcase with a habitable home and close moon', () => {
    const s = generate('Pelagos')
    assertWorld(s, 'Pelagos')
    expect(planets(s)).toHaveLength(6)
    expect(new Set(planets(s).map((p) => p.kind))).toEqual(new Set(['rock', 'ice', 'giant']))
    const h = home(s)
    expect(h.flux).toBeCloseTo(1, 12)
    expect(h.temp).toBeGreaterThan(275)
    expect(h.temp).toBeLessThan(300)
    expect(h.gravity).toBeGreaterThanOrEqual(3)
    expect(h.gravity).toBeLessThanOrEqual(6)
    expect(h.escape).toBeLessThanOrEqual(7000)
    expect(h.pressure).toBeGreaterThan(50)
    expect(h.atmosphere).toMatch(/N2|O2|CO2/)
    expect(h.magnetic).toBe(true)
    const hm = homeMoon(s)!
    expect(hm.axis / h.radius).toBeGreaterThanOrEqual(10)
    expect(hm.axis / h.radius).toBeLessThanOrEqual(18)
    expect(s.belt).toBeGreaterThan(Math.max(...planets(s).map((p) => p.axis)))
  })

  test('Kepler fixture: Earth at one AU and the Moon at 384400 km', () => {
    expect(keplerPeriodHours(AU, MSUN + ME)).toBeCloseTo(8766.1, 1)
    expect(keplerPeriodHours(384400e3, ME + 7.342e22)).toBeCloseTo(27.32 * 24, 1)
  })

  test('generation is deterministic and replays from a save', () => {
    const a = generate('replay-42')
    const b = generate('replay-42')
    expect(a).toEqual(b)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
    expect(generate('replay-43')).not.toEqual(a)
  })

  test('every seed has a habitable home, a close moon, a belt and safe identities', () => {
    for (let i = 0; i < 120; i++) {
      assertWorld(generate(`many-${i}`), `many-${i}`)
    }
  })

  test('planet kinds are mixed and moons are plural', () => {
    for (let i = 0; i < 60; i++) {
      const s = generate(`mix-${i}`)
      expect(new Set(planets(s).map((p) => p.kind))).toEqual(new Set(['rock', 'ice', 'giant']))
      expect(moons(s).length).toBeGreaterThanOrEqual(2)
    }
  })
})
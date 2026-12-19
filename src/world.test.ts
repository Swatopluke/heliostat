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
    const parentId = m.parent
    if (!parentId) throw new Error(`moon ${m.name} has no parent`)
    const p = byId(s).get(parentId)
    expect(p, `${label}: ${m.name} parent exists`).toBeDefined()
    expect(m.axis, `${label}: ${m.name} orbit`).toBeGreaterThanOrEqual(10 * p!.radius)
    expect(m.axis, `${label}: ${m.name} orbit`).toBeLessThanOrEqual(18 * p!.radius)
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
  expect(ms[0]!.parent, `${label}: first moon is the home moon`).toBe(h.id)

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
    expect(keplerPeriodHours(AU, MSUN + ME)).toBeCloseTo(8766.0, 0)
    expect(keplerPeriodHours(384400e3, ME + 7.342e22)).toBeCloseTo(654.8, 0)
  })

  test('generation is deterministic and replays from a save', () => {
    const a = generate('replay-42')
    const b = generate('replay-42')
    expect(a).toEqual(b)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
    expect(generate('replay-43')).not.toEqual(a)
  })

  test('ids are seed-scoped and stable across replays', () => {
    const a = generate('id-a')
    const b = generate('id-b')
    expect(a.bodies[0]!.id).not.toBe(b.bodies[0]!.id)
    expect(generate('id-a')).toEqual(a)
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

  test('three thousand seeds stay valid and all compact classes appear', () => {
    const counts = new Map<string, number>()
    const compact = new Set(['white dwarf', 'neutron star', 'black hole'])
    for (let i = 0; i < 3000; i += 1) {
      const label = `all-${i}`
      const s = generate(label)
      counts.set(s.star.kind, (counts.get(s.star.kind) ?? 0) + 1)
      if (s.star.kind === 'white dwarf') {
        expect(s.star.mass).toBeGreaterThan(0.5)
        expect(s.star.mass).toBeLessThanOrEqual(1.45)
      }
      if (s.star.kind === 'neutron star') {
        expect(s.star.mass).toBeGreaterThanOrEqual(1.4)
        expect(s.star.mass).toBeLessThanOrEqual(2.15)
      }
      if (s.star.kind === 'black hole') {
        expect(s.star.mass).toBeGreaterThanOrEqual(3)
      }
      if (compact.has(s.star.kind)) assertWorld(s, label)
    }
    for (const kind of [
      'O dwarf',
      'B dwarf',
      'A dwarf',
      'F dwarf',
      'G dwarf',
      'K dwarf',
      'M dwarf',
      'white dwarf',
      'neutron star',
      'black hole',
    ]) {
      expect(counts.get(kind) ?? 0, kind).toBeGreaterThan(0)
    }
    expect(counts.get('M dwarf')!).toBeGreaterThan(counts.get('G dwarf')!)
    expect(counts.get('white dwarf')!).toBeGreaterThan(10)
    expect(counts.get('neutron star')!).toBeGreaterThan(0)
    expect(counts.get('black hole')!).toBeGreaterThan(0)
  }, 30000)

  test('every orbit follows Kepler around its parent', () => {
    for (let i = 0; i < 200; i += 1) {
      const s = generate(`kepler-${i}`)
      const parents = new Map(s.bodies.map((b) => [b.id, b]))
      for (const b of s.bodies) {
        if (!b.parent) throw new Error(`body ${b.name} has no parent`)
        const parent =
          b.parent === s.star.name ? { mass: s.star.mass * MSUN } : parents.get(b.parent)
        if (!parent) throw new Error(`missing parent ${b.parent} for ${b.name}`)
        const expected = keplerPeriodHours(b.axis, parent.mass)
        expect(b.period / expected, `${b.name} period`).toBeGreaterThan(0.999)
        expect(b.period / expected, `${b.name} period`).toBeLessThan(1.001)
      }
    }
  })

  test('surface properties and radiation stay finite and plausible', () => {
    for (let i = 0; i < 200; i += 1) {
      const s = generate(`surface-${i}`)
      for (const b of s.bodies) {
        expect(Number.isFinite(b.temp)).toBe(true)
        expect(b.temp).toBeGreaterThan(0)
        expect(b.pressure).toBeGreaterThanOrEqual(0)
        expect(b.pressure).toBeLessThan(20000)
        expect(b.atmosphere).toMatch(/^[A-Za-z0-9 /()+-]{1,40}$/)
        expect(typeof b.magnetic).toBe('boolean')
        expect(Number.isFinite(b.dose)).toBe(true)
        expect(b.dose).toBeGreaterThanOrEqual(0)
        expect(b.dose).toBeLessThan(1000)
        expect(b.flux).toBeGreaterThan(0)
        expect(b.color).toMatch(HEX)
      }
    }
  })

  test('safe ids and names hold for hostile seeds', () => {
    const seeds = [
      '',
      ' ',
      'a&b\n<script>alert(1)</script>',
      '🚀',
      'x'.repeat(500),
      'Seed; DROP TABLE',
      'Pelagos',
    ]
    for (const seed of seeds) {
      const s = generate(seed)
      assertWorld(s, JSON.stringify(seed))
      for (const b of s.bodies) {
        expect(b.id).toMatch(SAFE_ID)
        expect(b.name).toMatch(SAFE_NAME)
        expect(b.name).not.toMatch(/[<>&"'`\n\r]/)
      }
    }
  })

  test('planet axes are ordered and the belt lies outside them', () => {
    for (let i = 0; i < 200; i += 1) {
      const s = generate(`order-${i}`)
      const axes = planets(s).map((p) => p.axis)
      expect(axes).toEqual([...axes].sort((a, b) => a - b))
      expect(s.belt).toBeGreaterThan(Math.max(...axes))
    }
  })

  test('main-sequence luminosity follows the documented mass-luminosity relation', () => {
    for (let i = 0; i < 500; i += 1) {
      const s = generate(`ml-${i}`)
      if (['white dwarf', 'neutron star', 'black hole'].includes(s.star.kind)) continue
      const m = s.star.mass
      const expected =
        m < 0.43 ? 0.23 * m ** 2.3 : m <= 2 ? m ** 4 : 1.4 * m ** 3.5
      expect(s.star.luminosity).toBeCloseTo(expected, 9)
    }
  })

  test('home temperature is flux, albedo and greenhouse driven', () => {
    const s = generate('Pelagos')
    const h = home(s)
    expect(h.flux).toBe(1)
    expect(h.temp).toBeCloseTo(278.5 * Math.pow(0.7, 0.25) * 1.13, 6)
    expect(h.temp).toBeGreaterThan(270)
    expect(h.temp).toBeLessThan(300)
  })

  test('Pelagos is a six-world sunlike showcase with the home first', () => {
    const s = generate('Pelagos')
    expect(planets(s)).toHaveLength(6)
    expect(planets(s)[0]!.id).toBe(s.home)
    expect(home(s).kind).toBe('rock')
    expect(new Set(planets(s).map((p) => p.kind))).toEqual(new Set(['rock', 'ice', 'giant']))
    expect(moons(s).length).toBeGreaterThanOrEqual(2)
  })
})
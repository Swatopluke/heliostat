import { describe, expect, test } from 'vitest'
import type { Body, Route, Ship, System } from './model'
import { G, G0, ISP, M_SUN, route } from './flight'

const SHIP: Ship = { engines: 2, tanks: 4, supplies: 1, shields: 1 }

const NUMERIC: readonly (keyof Route)[] = [
  'dry',
  'wet',
  'thrust',
  'dv',
  'need',
  'hours',
  'endurance',
  'dose',
]

function body(
  overrides: Partial<Body> &
    Pick<Body, 'id' | 'name' | 'mass' | 'radius' | 'axis' | 'gravity' | 'escape'>,
): Body {
  const base: Body = {
    id: overrides.id,
    name: overrides.name,
    kind: 'rock',
    parent: null,
    mass: overrides.mass,
    radius: overrides.radius,
    axis: overrides.axis,
    period: 24,
    phase: 0,
    gravity: overrides.gravity,
    escape: overrides.escape,
    temp: 300,
    pressure: 101.3,
    atmosphere: 'thin',
    magnetic: false,
    dose: 0.6,
    flux: 1,
    color: '#abcdef',
  }
  return { ...base, ...overrides }
}

/** A body whose mass, radius, gravity and escape are mutually consistent. */
function rocky(
  id: string,
  opts: {
    g: number
    escape: number
    radius?: number
    flux?: number
    kind?: Body['kind']
    parent?: string | null
    axis?: number
    name?: string
  },
): Body {
  const radius = opts.radius ?? (opts.escape ** 2) / (2 * opts.g)
  const mass = (opts.g * radius * radius) / G
  return body({
    id,
    name: opts.name ?? id,
    kind: opts.kind ?? 'rock',
    parent: opts.parent ?? null,
    mass,
    radius,
    axis: opts.axis ?? 0,
    gravity: opts.g,
    escape: opts.escape,
    flux: opts.flux ?? 1,
  })
}

function moon(parent: Body, factor: number, id = `${parent.id}-moon`): Body {
  const radius = 1.7374e6
  const mass = 7.342e22
  const gravity = (G * mass) / (radius * radius)
  return body({
    id,
    name: 'Moon',
    kind: 'moon',
    parent: parent.id,
    mass,
    radius,
    axis: factor * parent.radius,
    gravity,
    escape: Math.sqrt(2 * gravity * radius),
    flux: 1,
  })
}

function system(...bodies: Body[]): System {
  return {
    seed: 'synthetic',
    star: { name: 'Sun', kind: 'G dwarf', mass: 1, luminosity: 1, temp: 5772, color: '#fff4d6' },
    bodies,
    home: bodies[0].id,
    belt: 0,
  }
}

function compactWorld(
  g: number,
  escape: number,
  factor: number,
): { home: Body; moon: Body; world: System } {
  const home = rocky('home', { g, escape, name: 'Home', kind: 'rock' })
  const m = moon(home, factor)
  return { home, moon: m, world: system(home, m) }
}

function interplanetaryWorld(): { earth: Body; mars: Body; world: System } {
  const earth = body({
    id: 'earth',
    name: 'Earth',
    kind: 'rock',
    parent: 'Sun',
    mass: 5.972e24,
    radius: 6.371e6,
    axis: 1.496e11,
    gravity: 9.81,
    escape: 11186,
    flux: 1,
  })
  const mars = body({
    id: 'mars',
    name: 'Mars',
    kind: 'rock',
    parent: 'Sun',
    mass: 6.417e23,
    radius: 3.39e6,
    axis: 1.2 * 1.496e11,
    gravity: 3.71,
    escape: 5030,
    flux: 0.43,
  })
  return { earth, mars, world: system(earth, mars) }
}

function hohmann(mu: number, r1: number, r2: number): { dv: number; hours: number } {
  const a = (r1 + r2) / 2
  const v1 = Math.sqrt(mu / r1)
  const v2 = Math.sqrt(mu / r2)
  const vp = Math.sqrt(mu * (2 / r1 - 1 / a))
  const va = Math.sqrt(mu * (2 / r2 - 1 / a))
  return {
    dv: Math.abs(vp - v1) + Math.abs(v2 - va),
    hours: (Math.PI * Math.sqrt((a ** 3) / mu)) / 3600,
  }
}

describe('route', () => {
  test('2 engines, 4 tanks, 1 supplies, 1 shields crosses the compact moon', () => {
    const { world, home, moon: destination } = compactWorld(6, 7000, 18)
    const r = route(world, home, destination, SHIP)

    expect(r.reason).toBe('')
    expect(r.dry).toBeCloseTo(5750, 9)
    expect(r.wet).toBeCloseTo(21750, 9)
    expect(r.thrust).toBe(400000)
    expect(Number.isFinite(r.dv)).toBe(true)
    expect(r.need).toBeLessThan(r.dv)
    expect(r.hours).toBeGreaterThan(0)
    expect(r.endurance).toBe(720)
    expect(Number.isFinite(r.dose)).toBe(true)
  })

  test('available dv is Tsiolkovsky from wet and dry mass', () => {
    const { world, home, moon: destination } = compactWorld(4.5, 6000, 12)
    const r = route(world, home, destination, SHIP)

    expect(r.reason).toBe('')
    expect(r.dry).toBeCloseTo(3000 + 2 * 250 + 4 * 350 + 250 + 600, 9)
    expect(r.wet).toBeCloseTo(r.dry + 4 * 4000, 9)
    expect(r.thrust).toBe(2 * 200000)
    expect(r.dv).toBeCloseTo(ISP * G0 * Math.log(r.wet / r.dry), 10)
    expect(r.dv).toBeGreaterThan(r.need)
  })

  test('hours and need follow the timed Hohmann ellipse', () => {
    const { world, home, moon: destination } = compactWorld(4.5, 6000, 12)
    const r = route(world, home, destination, SHIP)

    expect(r.reason).toBe('')
    const mu = G * home.mass
    const expected = hohmann(mu, home.radius, destination.axis)
    expect(r.need).toBeCloseTo(expected.dv, 6)
    expect(r.hours).toBeCloseTo(expected.hours, 6)
  })

  test('interplanetary legs use the star mass and the same ellipse', () => {
    const { earth, mars, world } = interplanetaryWorld()
    const heavy: Ship = { engines: 8, tanks: 8, supplies: 8, shields: 8 }
    const r = route(world, earth, mars, heavy)
    console.log('DEBUG', earth.axis, mars.axis, earth.parent, mars.parent, world.star.name, world.star.mass, r.need, r.hours, r.dv, r.reason)

    expect(r.reason).toBe('')
    const expected = hohmann(G * M_SUN, earth.axis, mars.axis)
    expect(r.need).toBeCloseTo(expected.dv, 6)
    expect(r.hours).toBeCloseTo(expected.hours, 6)
    expect(r.endurance).toBe(8 * 720)
    expect(r.dose).toBeLessThan(100)
  })

  test('rejects designs outside the integer 0-8 range', () => {
    const { world, home, moon: destination } = compactWorld(4.5, 6000, 12)
    const cases: Array<[Ship, RegExp]> = [
      [{ ...SHIP, engines: 9 }, /design/],
      [{ ...SHIP, tanks: -1 }, /design/],
      [{ ...SHIP, supplies: 2.5 }, /design/],
      [{ ...SHIP, shields: 8.5 }, /design/],
    ]

    for (const [ship, pattern] of cases) {
      const r = route(world, home, destination, ship)
      expect(r.reason).toMatch(pattern)
      for (const key of NUMERIC) expect(Number.isFinite(r[key])).toBe(true)
    }
  })

  test('rejects impossible routes with a reason and finite numbers', () => {
    const { world, home, moon: destination } = compactWorld(6, 7000, 18)

    expect(route(world, home, home, SHIP).reason).toMatch(/same/i)
    expect(
      route(world, home, { ...destination, id: 'nowhere', parent: 'nowhere' }, SHIP).reason,
    ).toMatch(/unknown|path|parent/i)

    const infiniteAxis: Body = { ...destination, axis: Number.POSITIVE_INFINITY }
    const infinite = route(world, home, infiniteAxis, SHIP)
    expect(infinite.reason).toMatch(/finite|positive/i)
    for (const key of NUMERIC) expect(Number.isFinite(infinite[key])).toBe(true)

    expect(route(world, home, destination, { ...SHIP, engines: 0 }).reason).toMatch(/thrust/i)
    expect(route(world, home, destination, { ...SHIP, tanks: 0 }).reason).toMatch(/fuel|delta-v/i)
    expect(route(world, home, destination, { ...SHIP, supplies: 0 }).reason).toMatch(
      /life support|supplies/i,
    )
  })

  test('life support endurance gates long interplanetary trips', () => {
    const { earth, mars, world } = interplanetaryWorld()
    const lean: Ship = { engines: 8, tanks: 8, supplies: 1, shields: 8 }
    const r = route(world, earth, mars, lean)

    expect(r.hours).toBeGreaterThan(720)
    expect(r.endurance).toBe(720)
    expect(r.reason).toMatch(/life support/i)
  })

  test('shielding lowers the reported dose', () => {
    const { world, home, moon: destination } = compactWorld(4.5, 6000, 12)
    const bare = route(world, home, destination, { ...SHIP, shields: 0 })
    const shielded = route(world, home, destination, SHIP)

    expect(bare.reason).toBe('')
    expect(shielded.reason).toBe('')
    expect(shielded.dose).toBeGreaterThan(0)
    expect(shielded.dose).toBeLessThan(bare.dose)
  })
})
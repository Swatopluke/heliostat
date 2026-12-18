import { test } from 'vitest'
import type { Body, System } from './model'
import { G, M_SUN, route } from './flight'
import { body, interplanetaryWorld, system } from './flight.test'

test('debug interplanetary', () => {
  const { earth, mars, world } = interplanetaryWorld()
  console.log('earth.axis', earth.axis, 'mars.axis', mars.axis)
  console.log('parents', earth.parent, mars.parent)
  console.log('star', world.star.name, world.star.mass)
  console.log('mu', G * M_SUN)
  const heavy = { engines: 8, tanks: 8, supplies: 8, shields: 8 }
  const r = route(world, earth, mars, heavy)
  console.log(r)
  void (body as Body)
  void (system as (b: Body[]) => System)
})
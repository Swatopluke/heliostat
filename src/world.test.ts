import { expect, test } from 'vitest'
import { generate } from './world'

test('Pelagos opens on a solar primary', () => {
  const system = generate('Pelagos')
  expect(system.seed).toBe('Pelagos')
  expect(system.star).toMatchObject({ kind: 'G dwarf', mass: 1, luminosity: 1, temp: 5772 })
})

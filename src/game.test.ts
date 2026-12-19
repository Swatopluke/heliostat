import { expect, test } from 'vitest';
import { air } from './life';
import { buildSlot, land, launch, newGame, stepGame } from './game';

// Regression: stepHour used to clone the base every hour while the sim clock
// lived in a WeakMap keyed by object identity, so every hour re-simulated the
// base from hour 0 on top of its advanced state and starved it of water. This
// drives the real game loop (per-hour steps) with a full module set.
test('a full colony survives 31 days through the game loop', () => {
  let g = newGame('Pelagos');
  g = land(g, g.world.home);
  const order = ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine', 'shield'];
  for (const u of order) g = buildSlot(g, g.base!.slots.indexOf(null), u as any);
  for (let h = 0; h < 24 * 31; h++) g = stepGame(g, 1);
  expect(g.base!.crew).toBe(4);
  expect(g.base!.online).toBe(true);
  expect(air(g.base!).o2).toBeGreaterThan(19);
  expect(g.base!.water).toBeGreaterThan(500);
  expect(g.base!.food).toBeGreaterThan(100);
});

test('sim clock advances monotonically and survives a save round-trip', () => {
  let g = newGame('Pelagos');
  g = land(g, g.world.home);
  for (const u of ['reactor', 'oxygen', 'scrubber', 'recycler', 'farm', 'thermal', 'mine', 'shield'])
    g = buildSlot(g, g.base!.slots.indexOf(null), u as any);
  for (let h = 0; h < 100; h++) g = stepGame(g, 1);
  expect(g.hour).toBe(100);
  expect(g.base!.lastHour).toBe(99);
  const copy = structuredClone(g);
  if (!copy.base) throw new Error('base missing');
  copy.base.lastHour = g.base!.lastHour;
  let c = copy;
  for (let h = 0; h < 50; h++) c = stepGame(c, 1);
  expect(c.hour).toBe(150);
  expect(c.base!.crew).toBe(4);
});

test('launching to a reachable target starts a flight that arrives', () => {
  let g = newGame('Pelagos');
  g = land(g, g.world.home);
  g = buildSlot(g, 0, 'reactor');
  expect(g.target).not.toBe(g.base!.site);
  const before = g;
  g = launch(g);
  expect(g).not.toBe(before);
  expect(g.flight).toBeTruthy();
  for (let h = 0; h < 24 * 60 && g.flight; h++) g = stepGame(g, 1);
  expect(g.flight).toBeFalsy();
  expect(g.result).toBe('arrived');
});

import type { Body, Game, Ship, System, Unit } from "./model";
import { generate } from "./world";
import { build, createBase, step } from "./life";
import { route } from "./flight";
export const SHIP: Ship = { engines: 2, tanks: 4, supplies: 1, shields: 1 };
export function newGame(seed: string): Game {
  const world = generate(seed || "default") as System;
  return {
    version: 1,
    world,
    hour: 0,
    speed: 1,
    base: null,
    ship: { ...SHIP },
    target: world.home,
    flight: null,
    result: "",
  };
}
export const home = (w: System) => w.bodies.find((b) => b.id === w.home)!;
export function bodyById(g: Game, id: string): Body | undefined {
  return g.world.bodies.find((b) => b.id === id);
}
export function land(g: Game, id: string): Game {
  const b = bodyById(g, id);
  if (!b || (b.kind !== "rock" && b.kind !== "ice")) return g;
  // Aim at a body the *current ship* can actually reach, so the first launch
  // never silently refuses. Preference: a moon of the home world, then other
  // bodies ordered by orbital radius, keeping the first valid route.
  const candidates = g.world.bodies
    .filter((x) => x.id !== b.id)
    .sort((x, y) => x.axis - y.axis);
  const target =
    candidates.find((x) => !route(g.world, b, x, g.ship).reason)?.id ?? b.id;
  return { ...g, base: createBase(b), target };
}
export function design(g: Game, ship: Ship): Game {
  return { ...g, ship };
}
export function buildSlot(g: Game, slot: number, unit: Unit | null): Game {
  if (!g.base) return g;
  const base = structuredClone(g.base);
  if (build(base, bodyById(g, base.site)!, slot, unit)) return g;
  return { ...g, base };
}
export function launch(g: Game): Game {
  if (!g.base) return g;
  const from = bodyById(g, g.base.site)!;
  const to = bodyById(g, g.target)!;
  if (from.id === to.id) return g;
  const r = route(g.world, from, to, g.ship);
  if (r.reason) return g;
  return {
    ...g,
    flight: {
      total: r.hours,
      remaining: r.hours,
      dose: 0,
      perHour: r.dose / Math.max(1, r.hours),
    },
  };
}
export function stepHour(g: Game): Game {
  let h = g.hour;
  if (g.base) {
    const home = bodyById(g, g.base.site)!;
    step(g.base, home, h);
  }
  if (g.flight) {
    const f = g.flight;
    const remaining = Math.max(0, f.remaining - 1);
    const dose = f.dose + f.perHour;
    g = { ...g, flight: { ...f, remaining, dose } };
    if (remaining === 0)
      return { ...g, flight: null, result: "arrived", hour: h + 1 };
  }
  if (g.base && g.base.crew <= 0) return { ...g, result: "lost", hour: h + 1 };
  return { ...g, hour: h + 1 };
}
export function stepGame(g: Game, hours: number): Game {
  let cur = g;
  for (let i = 0; i < hours; i++) cur = stepHour(cur);
  return cur;
}

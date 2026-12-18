import type { Body, Game, Ship, System, Unit } from "./model";
import { generate } from "./world";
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

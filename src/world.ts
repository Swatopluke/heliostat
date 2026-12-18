import type { Body, System, Star } from "./model";

export function generate(seed: string): System {
  const star: Star = {
    name: "First Sun",
    kind: "G",
    mass: 1,
    luminosity: 1,
    temp: 5800,
    color: "#fff",
  };
  const home: Body = {
    id: "b-home",
    name: "First Home",
    kind: "rock",
    parent: null,
    mass: 6.0e24,
    radius: 6.4e6,
    axis: 1,
    period: 365.25,
    phase: 0,
    gravity: 9.81,
    escape: 11200,
    temp: 290,
    pressure: 101,
    atmosphere: "N2/O2",
    magnetic: true,
    dose: 0.5,
    flux: 1,
    color: "#8b7f72",
  };
  const moon: Body = {
    ...home,
    id: "b-moon",
    name: "First Moon",
    parent: home.id,
    mass: 7.3e22,
    radius: 1.74e6,
    axis: 6,
    period: 27.3,
    phase: 0,
    gravity: 1.62,
    escape: 2380,
    temp: 250,
    pressure: 0,
    atmosphere: "none",
    magnetic: false,
    dose: 2.0,
    flux: 1,
    color: "#a9a9a9",
  };
  return { seed, star, bodies: [home, moon], home: home.id, belt: 0 } as System;
}
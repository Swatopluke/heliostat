export interface Star {
  name: string;
  kind: string;
  mass: number;
  luminosity: number;
  temp: number;
  color: string;
} // solar, solar, K, hex
export interface Body {
  id: string;
  name: string;
  kind: "rock" | "ice" | "giant" | "moon";
  parent: string | null;
  mass: number;
  radius: number;
  axis: number;
  period: number;
  phase: number;
  gravity: number;
  escape: number;
  temp: number;
  pressure: number;
  atmosphere: string;
  magnetic: boolean;
  dose: number;
  flux: number;
  color: string;
} // kg, m, m relative to parent, hours, radians, m/s², m/s, K, kPa, mSv/day, Earth flux, hex
export interface System {
  seed: string;
  star: Star;
  bodies: Body[];
  home: string;
  belt: number;
} // belt axis metres; home recommended rock with a moon
export type Unit =
  | "solar"
  | "reactor"
  | "oxygen"
  | "scrubber"
  | "recycler"
  | "farm"
  | "thermal"
  | "shield"
  | "mine"
  | "battery";
export interface Base {
  site: string;
  slots: (Unit | null)[];
  crew: number;
  ore: number;
  o2: number;
  co2: number;
  water: number;
  food: number;
  charge: number;
  temp: number;
  dose: number;
  health: number;
  power: number;
  load: number;
  online: boolean;
  warning: string;
  lastHour: number;
} // kg, kWh, K, mSv, %, kW
export interface Ship {
  engines: number;
  tanks: number;
  supplies: number;
  shields: number;
}
export interface Route {
  dry: number;
  wet: number;
  thrust: number;
  dv: number;
  need: number;
  hours: number;
  endurance: number;
  dose: number;
  reason: string;
} // kg N m/s h mSv, reason empty if valid
export interface Game {
  version: 1;
  world: System;
  hour: number;
  speed: number;
  base: Base | null;
  ship: Ship;
  target: string;
  flight: null | {
    total: number;
    remaining: number;
    dose: number;
    perHour: number;
  };
  result: "" | "lost" | "arrived";
}
export type Command =
  | { type: "new"; seed: string }
  | { type: "load"; game: Game }
  | { type: "speed"; speed: number }
  | { type: "land" | "target"; id: string }
  | { type: "build"; slot: number; unit: Unit | null }
  | { type: "design"; ship: Ship }
  | { type: "launch" };
export interface Snapshot {
  game: Game;
  ms: number;
  error: string;
}

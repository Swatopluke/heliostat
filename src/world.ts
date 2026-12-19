import type { Body, System, Star } from "./model";

const G = 6.67430e-11; // m3 kg-1 s-2 (CODATA 2018)
const AU = 149597870700; // m (IAU 2012)
const MSUN = 1.98847e30; // kg
const RE = 6.371e6; // m
const RSUN = 6.957e8; // m
const C = 299792458; // m/s
const TAU = Math.PI * 2;
const HOURS = 3600;

/** Orbital period in hours for a circular orbit around a primary mass. */
export function keplerPeriodHours(axisMetres: number, parentMassKg: number): number {
  if (!Number.isFinite(axisMetres) || axisMetres <= 0) {
    throw new RangeError("Kepler orbit radius must be finite and positive");
  }
  if (!Number.isFinite(parentMassKg) || parentMassKg <= 0) {
    throw new RangeError("Kepler parent mass must be finite and positive");
  }
  return (TAU * Math.sqrt((axisMetres * axisMetres * axisMetres) / (G * parentMassKg))) / HOURS;
}

/** Surface gravity in m/s2 for a spherical body. */
export function surfaceGravity(massKg: number, radiusMetres: number): number {
  return (G * massKg) / (radiusMetres * radiusMetres);
}

/** Escape speed in m/s for a spherical body. */
export function escapeVelocity(massKg: number, radiusMetres: number): number {
  return Math.sqrt((2 * G * massKg) / radiusMetres);
}

interface Rng {
  next(): number;
  range(low: number, high: number): number;
  int(low: number, high: number): number;
  pick<T>(values: readonly T[]): T;
  chance(probability: number): boolean;
}

function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function splitmix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 16), 0x85ebca6b) >>> 0;
    value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35) >>> 0;
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  };
}

/** One independent, reproducible stream per named purpose. */
function rng(seed: string, stream: string): Rng {
  const next = splitmix32(hash32(`${seed}\u0000${stream}`));
  return {
    next,
    range: (low, high) => low + (high - low) * next(),
    int: (low, high) => low + Math.floor(next() * (high - low + 1)),
    pick: (values) => values[Math.floor(next() * values.length) % values.length],
    chance: (probability) => next() < probability,
  };
}

function pickWeighted<T>(source: Rng, entries: ReadonlyArray<{ value: T; weight: number }>): T {
  let total = 0;
  for (const entry of entries) total += entry.weight;
  let roll = source.next() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.value;
  }
  return entries[entries.length - 1]!.value;
}

function roundTo(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

interface StarClass {
  readonly kind: string;
  readonly weight: number;
  readonly massMin: number;
  readonly massMax: number;
  readonly tempMin: number;
  readonly tempMax: number;
  readonly compact: boolean;
  readonly color: string;
}

// Masses are solar masses; luminosities are solar luminosities. The census
// weights are informed by the local stellar census (M dwarfs ~75%) but boosted
// for G/F so a playable temperate system is not a rarity. Compact objects are
// rare hazardous scenarios; their luminosity is an effective accretion value.
const STAR_CLASSES: readonly StarClass[] = [
  { kind: "O dwarf", weight: 0.003, massMin: 12, massMax: 30, tempMin: 30000, tempMax: 50000, compact: false, color: "#b9c8ff" },
  { kind: "B dwarf", weight: 0.02, massMin: 3, massMax: 12, tempMin: 10000, tempMax: 30000, compact: false, color: "#c9d8ff" },
  { kind: "A dwarf", weight: 0.06, massMin: 1.5, massMax: 2.5, tempMin: 7500, tempMax: 10000, compact: false, color: "#e8ecff" },
  { kind: "F dwarf", weight: 0.1, massMin: 1.0, massMax: 1.4, tempMin: 6000, tempMax: 7500, compact: false, color: "#fff8e8" },
  { kind: "G dwarf", weight: 0.14, massMin: 0.8, massMax: 1.1, tempMin: 5300, tempMax: 6000, compact: false, color: "#fff2d0" },
  { kind: "K dwarf", weight: 0.18, massMin: 0.5, massMax: 0.8, tempMin: 3900, tempMax: 5300, compact: false, color: "#ffd27a" },
  { kind: "M dwarf", weight: 0.437, massMin: 0.08, massMax: 0.5, tempMin: 2400, tempMax: 3900, compact: false, color: "#ff9a5a" },
  { kind: "white dwarf", weight: 0.03, massMin: 0.6, massMax: 1.4, tempMin: 20000, tempMax: 100000, compact: true, color: "#e8f0ff" },
  { kind: "neutron star", weight: 0.015, massMin: 1.4, massMax: 2.1, tempMin: 500000, tempMax: 1000000, compact: true, color: "#a9d0ff" },
  { kind: "black hole", weight: 0.015, massMin: 5, massMax: 50, tempMin: 2.7, tempMax: 2.7, compact: true, color: "#000000" },
];

const ROCK_COLORS = ["#8b7f72", "#9c8b7a", "#6f7f8c", "#a08b6f", "#7d8b6f", "#8c6f6f", "#5f6b6a", "#9b8f86"];
const ICE_COLORS = ["#a9c7d9", "#b8d4e0", "#8fb3c7", "#c9dce5", "#7f9fb0"];
const GIANT_COLORS = ["#c9a37a", "#b98a6e", "#d9b38c", "#a97f68", "#d8c0a0"];
const HOME_COLORS = ["#7fa37a", "#8b9f7a", "#9c8b7a", "#6f8f8c", "#a08b6f"];

const NAME_WORDS = [
  "Alder", "Ash", "Birch", "Cairn", "Cobalt", "Cirrus", "Crest", "Dawn", "Ember", "Fjord",
  "Fog", "Gem", "Harbor", "Helix", "Hollow", "Iron", "Jade", "Juniper", "Kite", "Lumen",
  "Luna", "Maple", "Marsh", "Mirage", "North", "Nyssa", "Orin", "Peg", "Phoenix", "Pine",
  "Quarry", "Ridge", "Rift", "Sol", "Solace", "Stone", "Terra", "Thorne", "Umbra", "Vega",
  "Vigil", "Willow", "Wind", "Zephyr", "Arc", "Basin", "Comet", "Drift", "Eldor", "Flint",
  "Glacier", "Halcyon", "Indigo", "Jarl", "Karma", "Lodestar", "Morrow", "Nadir", "Onyx",
  "Palew", "Quest", "Raven", "Sage", "Tarn", "Unity", "Vale", "Wisp", "Yarrow", "Zeal",
  "Anvil", "Bloom", "Coral", "Dune", "Elm", "Fern", "Grove", "Holly", "Ivy", "Juniper",
];

class Namer {
  private readonly used = new Set<string>();

  constructor(private readonly source: Rng, private readonly words: readonly string[]) {}

  take(preferred?: string): string {
    if (preferred && !this.used.has(preferred)) {
      this.used.add(preferred);
      return preferred;
    }
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const base = this.source.pick(this.words);
      let name = base;
      let suffix = 2;
      while (this.used.has(name)) {
        name = `${base} ${suffix}`;
        suffix += 1;
      }
      this.used.add(name);
      return name;
    }
    throw new Error("name pool exhausted");
  }
}

function luminosityFromMass(mass: number): number {
  if (mass < 0.43) return 0.23 * mass ** 2.3;
  if (mass <= 2) return mass ** 4;
  if (mass < 55) return 1.4 * mass ** 3.5;
  return 32000 * mass;
}

function compactLuminosity(kind: string): number {
  if (kind === "white dwarf") return 0.005;
  if (kind === "neutron star") return 0.001;
  return 0.0001;
}

function starRadius(kind: string, mass: number): number {
  if (kind === "white dwarf") return 0.01 * RSUN;
  if (kind === "neutron star") return 10e3;
  if (kind === "black hole") return (2 * G * mass * MSUN) / (C * C);
  const radiiSun = mass < 1 ? mass ** 0.8 : 1.3 * mass ** 0.55;
  return radiiSun * RSUN;
}

function minOrbitAU(kind: string, mass: number): number {
  const physical = (1.5 * starRadius(kind, mass)) / AU;
  return Math.max(0.0002, physical);
}

function compactStar(star: Star): boolean {
  return (
    star.kind === "white dwarf" || star.kind === "neutron star" || star.kind === "black hole"
  );
}

function makeStar(seed: string, pelagos: boolean, names: Namer): Star {
  if (pelagos) {
    return {
      name: names.take("Pelagos"),
      kind: "G dwarf",
      mass: 1,
      luminosity: 1,
      temp: 5772,
      color: "#fff2d0",
    };
  }
  const source = rng(seed, "star");
  const starClass = pickWeighted(
    source,
    STAR_CLASSES.map((entry) => ({ value: entry, weight: entry.weight })),
  );
  const mass = roundTo(source.range(starClass.massMin, starClass.massMax), 3);
  const temp = Math.round(source.range(starClass.tempMin, starClass.tempMax));
  const luminosity = starClass.compact ? compactLuminosity(starClass.kind) : luminosityFromMass(mass);
  return {
    name: names.take(),
    kind: starClass.kind,
    mass,
    luminosity,
    temp,
    color: starClass.color,
  };
}

function pressureFor(kind: Body["kind"], source: Rng): number {
  if (kind === "giant") return source.range(101, 10000);
  if (kind === "ice") return source.chance(0.25) ? 0 : source.range(0.1, 10);
  return source.chance(0.18) ? 0 : Math.exp(source.range(Math.log(0.2), Math.log(200)));
}

function atmosphereFor(kind: Body["kind"], pressure: number, source: Rng): string {
  if (pressure === 0) return "none";
  if (kind === "giant") return "H2/He";
  if (kind === "ice") return source.chance(0.5) ? "N2/CH4" : "CO2";
  if (pressure > 100) return source.chance(0.5) ? "CO2" : "N2/O2";
  if (pressure > 10) return source.chance(0.5) ? "N2/O2" : "CO2";
  return source.chance(0.5) ? "thin CO2" : "thin N2";
}

function magneticFor(kind: Body["kind"], pressure: number, radius: number, gravity: number, source: Rng): boolean {
  if (kind === "giant") return true;
  if (kind === "ice") return false;
  return pressure > 20 && radius > 0.8 * RE && gravity > 3 && source.chance(0.55);
}

function colorFor(kind: Body["kind"], source: Rng): string {
  if (kind === "giant") return source.pick(GIANT_COLORS);
  if (kind === "ice") return source.pick(ICE_COLORS);
  return source.pick(ROCK_COLORS);
}

function makeHome(
  seed: string,
  star: Star,
  axis: number,
  index: number,
  pelagos: boolean,
  names: Namer,
): Body {
  const source = rng(seed, "home");
  const radius = 4.8e6 + source.next() * 1.0e6;
  const maxGravity = (6900 * 6900) / (2 * radius);
  const gravity = Math.min(4.0 + source.next() * 0.8, maxGravity);
  const mass = (gravity * radius * radius) / G;
  const escape = escapeVelocity(mass, radius);
  const flux = star.luminosity / ((axis / AU) ** 2);
  const temp = 278.5 * Math.pow(flux * 0.7, 0.25) * 1.13;
  const pressure = compactStar(star) ? 60 : 101.3;
  const magnetic = !compactStar(star);
  const dose =
    (0.02 + 0.15 * Math.pow(flux, 0.6)) *
    (magnetic ? 0.5 : 1.5) *
    (pressure > 1 ? 0.8 : 3.0) *
    (compactStar(star) ? 12 : 1);
  return {
    id: planetId(seed, index),
    name: names.take(pelagos ? "Pelagos Major" : undefined),
    kind: "rock",
    parent: star.name,
    mass,
    radius,
    axis,
    // Primary-mass approximation, matching the flight planner's two-body routes.
    period: keplerPeriodHours(axis, star.mass * MSUN),
    phase: source.range(0, TAU),
    gravity,
    escape,
    temp,
    pressure,
    atmosphere: compactStar(star) ? "N2/O2 (thin)" : "N2/O2",
    magnetic,
    dose,
    flux,
    color: pelagos ? "#7fa37a" : source.pick(HOME_COLORS),
  };
}

function makePlanet(
  seed: string,
  star: Star,
  axis: number,
  kind: Body["kind"],
  index: number,
  names: Namer,
): Body {
  const source = rng(seed, `planet-${index}`)
  const radius =
    kind === "giant"
      ? RE * source.range(5, 13)
      : kind === "ice"
        ? RE * source.range(1.2, 4.5)
        : RE * source.range(0.45, 1.8)
  const density =
    kind === "giant"
      ? source.range(700, 1600)
      : kind === "ice"
        ? source.range(1200, 2200)
        : source.range(3500, 5500)
  const mass = (4 / 3) * Math.PI * radius ** 3 * density
  const gravity = surfaceGravity(mass, radius)
  const escape = escapeVelocity(mass, radius)
  const flux = star.luminosity / ((axis / AU) ** 2);
  const pressure = pressureFor(kind, source);
  const atmosphere = atmosphereFor(kind, pressure, source);
  const magnetic = magneticFor(kind, pressure, radius, gravity, source);
  const albedo =
    kind === "rock"
      ? source.range(0.12, 0.45)
      : kind === "ice"
        ? source.range(0.45, 0.75)
        : source.range(0.25, 0.55);
  const equilibrium = 278.5 * Math.pow(flux * (1 - albedo), 0.25);
  const greenhouse = pressure > 100 ? 1.6 : pressure > 1 ? 1.13 : 1;
  const temp = Math.max(10, equilibrium * greenhouse * (kind === "giant" ? 1.05 : 1));
  const dose =
    (0.02 + 0.15 * Math.pow(flux, 0.6)) *
    (magnetic ? 0.5 : 1.5) *
    (pressure > 1 ? 0.8 : 3.0) *
    (compactStar(star) ? 12 : 1);
  return {
    id: planetId(seed, index),
    name: names.take(),
    kind,
    parent: star.name,
    mass,
    radius,
    axis,
    // Primary-mass approximation, matching the flight planner's two-body routes.
    period: keplerPeriodHours(axis, star.mass * MSUN),
    phase: source.range(0, TAU),
    gravity,
    escape,
    temp,
    pressure,
    atmosphere,
    magnetic,
    dose,
    flux,
    color: colorFor(kind, source),
  };
}

function planetId(seed: string, index: number): string {
  return `b-${hash32(`${seed}\u0000planet-${index}`).toString(36).padStart(7, "0").slice(0, 7)}-p${index}`;
}

function moonId(seed: string, planetIndex: number, moonIndex: number): string {
  return `b-${hash32(`${seed}\u0000moon-${planetIndex}-${moonIndex}`).toString(36).padStart(7, "0").slice(0, 7)}-m${planetIndex}-${moonIndex}`;
}

function axesFor(aHZ: number, anchor: number, count: number, source: Rng): number[] {
  const inner: number[] = [];
  let axis = aHZ;
  for (let i = 0; i < anchor; i += 1) {
    axis /= 1.2 + source.next() * 0.7;
    inner.push(axis);
  }
  const outer: number[] = [];
  axis = aHZ;
  for (let i = 0; i < count - 1 - anchor; i += 1) {
    axis *= 1.2 + source.next() * 0.7;
    outer.push(axis);
  }
  return [...inner.reverse(), aHZ, ...outer];
}

function assignKinds(seed: string, axes: readonly number[], aHZ: number): Body["kind"][] {
  const source = rng(seed, "classes");
  const kinds: Body["kind"][] = axes.map((axis) => {
    if (axis === aHZ) return "rock";
    const weights =
      axis < aHZ
        ? [
            { value: "rock" as const, weight: 0.62 },
            { value: "ice" as const, weight: 0.12 },
            { value: "giant" as const, weight: 0.26 },
          ]
        : [
            { value: "rock" as const, weight: 0.3 },
            { value: "ice" as const, weight: 0.22 },
            { value: "giant" as const, weight: 0.48 },
          ];
    return pickWeighted(source, weights);
  });

  const nonHome = axes.map((axis, index) => ({ axis, index })).filter((entry) => entry.axis !== aHZ);
  const iceIndex = nonHome[source.int(0, nonHome.length - 1)]!.index;
  kinds[iceIndex] = "ice";
  const giantPool = nonHome.filter((entry) => entry.index !== iceIndex);
  const giantSource = giantPool.length ? giantPool : nonHome;
  const giantIndex = giantSource[source.int(0, giantSource.length - 1)]!.index;
  kinds[giantIndex] = "giant";
  return kinds;
}

function makeMoons(
  seed: string,
  star: Star,
  planets: readonly Body[],
  homeId: string,
  names: Namer,
): Body[] {
  const moons: Body[] = [];
  let giantMooned = false;

  planets.forEach((planet, planetIndex) => {
    const source = rng(seed, `moons-${planetIndex}`);
    let count = 0;
    if (planet.id === homeId) {
      count = 1;
    } else if (planet.kind === "giant") {
      count = source.int(1, 2);
      if (!giantMooned) {
        count = Math.max(count, 1);
        giantMooned = true;
      }
    } else if (planet.kind === "ice") {
      count = source.chance(0.5) ? 1 : 0;
    } else if (source.chance(0.35)) {
      count = 1;
    }

    for (let moonIndex = 0; moonIndex < count; moonIndex += 1) {
      const moonSource = rng(seed, `moon-${planetIndex}-${moonIndex}`);
      const isHomeMoon = planet.id === homeId;
      const factor = 10 + moonSource.next() * 8;
      const axis = factor * planet.radius;
      const radius = isHomeMoon
        ? 1.6e6 + moonSource.next() * 0.3e6
        : 2e5 + moonSource.next() * 1.2e6
      const density = isHomeMoon
        ? 3000 + moonSource.next() * 500
        : 1000 + moonSource.next() * 2500
      const mass = (4 / 3) * Math.PI * radius ** 3 * density
      const gravity = surfaceGravity(mass, radius)
      const escape = escapeVelocity(mass, radius)
      const flux = planet.flux
      const temp = Math.max(40, 278.5 * Math.pow(flux * 0.9, 0.25))
      const dose =
        (0.02 + 0.15 * Math.pow(flux, 0.6)) *
        (planet.magnetic ? 0.5 : 1.5) *
        3.0 *
        (compactStar(star) ? 12 : 1) +
        0.2;
      moons.push({
        id: moonId(seed, planetIndex, moonIndex),
        name: names.take(),
        kind: "moon",
        parent: planet.id,
        mass,
        radius,
        axis,
        // Primary-mass approximation, matching the flight planner's two-body routes.
        period: keplerPeriodHours(axis, planet.mass),
        phase: moonSource.range(0, TAU),
        gravity,
        escape,
        temp,
        pressure: 0,
        atmosphere: "none",
        magnetic: false,
        dose,
        flux,
        color: moonSource.pick(["#a9a9a9", "#b8b8b8", "#8f8f8f", "#c0b0a0", "#7f8f9a"]),
      });
    }
  });

  const homeMoon = moons.find((moon) => moon.parent === homeId);
  if (homeMoon) {
    const index = moons.indexOf(homeMoon);
    if (index > 0) {
      moons.splice(index, 1);
      moons.unshift(homeMoon);
    }
  }

  return moons;
}

export function generate(seed: string): System {
  const pelagos = seed === "Pelagos";
  const names = new Namer(rng(seed, "names"), NAME_WORDS);
  const star = makeStar(seed, pelagos, names);
  const layout = rng(seed, "layout");
  const count = pelagos ? 6 : 5 + layout.int(0, 2);
  const aHZ = Math.sqrt(star.luminosity) * AU;
  const aMin = minOrbitAU(star.kind, star.mass) * AU;
  const maxInner = Math.floor(Math.log(aHZ / aMin) / Math.log(1.9));
  const anchorMax = Math.min(count - 2, Math.max(1, maxInner));
  const anchor = pelagos ? 0 : layout.int(1, anchorMax);
  const axes = axesFor(aHZ, anchor, count, rng(seed, "axes"));
  const kinds = assignKinds(seed, axes, aHZ);
  const homeIndex = axes.indexOf(aHZ);

  const planets = axes.map((axis, index) =>
    index === homeIndex
      ? makeHome(seed, star, axis, index, pelagos, names)
      : makePlanet(seed, star, axis, kinds[index]!, index, names),
  );
  const moons = makeMoons(seed, star, planets, planets[homeIndex]!.id, names);
  const maxAxis = Math.max(...axes);
  const beltAU = Math.max(0.5, (maxAxis / AU) * 1.25, Math.sqrt(star.luminosity) * 2.5);

  return {
    seed,
    star,
    bodies: [...planets, ...moons],
    home: planets[homeIndex]!.id,
    belt: beltAU * AU,
  };
}
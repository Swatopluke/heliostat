import type { Body, Route, Ship, System } from "./model";

/**
 * Physical constants used by the flight planner.
 *
 * G and G0 are CODATA 2022 / IAU values. M_SUN is the nominal solar mass in
 * kilograms. The model stores star masses in solar masses, so the planner
 * converts with M_SUN; a star record already in kilograms is accepted when it
 * is larger than 1e20 kg (no star is that light).
 */
export const G = 6.67430e-11; // m^3 kg^-1 s^-2
export const G0 = 9.80665; // m s^-2, standard gravity
export const ISP = 380; // s, synthetic engine specific impulse
export const M_SUN = 1.98847e30; // kg

/** Design limits: every Bay slot is an integer from 0 to 8. */
const MAX_UNITS = 8;

/** Synthetic masses and capacities (kg, N, s, h). These are invented game
 *  coefficients, not engineering predictions; see docs/flight.md. */
const HULL_KG = 3000;
const ENGINE_KG = 250;
const ENGINE_THRUST_N = 200_000;
const TANK_KG = 350;
const TANK_PROP_KG = 4_000;
const SUPPLIES_KG = 250;
const SUPPLIES_HOURS = 720; // one crew, one supplies unit
const SHIELD_KG = 600;

/** Life support and radiation policy. */
const MIN_TWR = 1.05;
const DOSE_RATE_MSV_PER_HOUR = 0.05;
const DOSE_LIMIT_MSV = 100;
const SHIELD_REDUCTION_PER_UNIT = 0.10;

interface Path {
  /** Gravitational parameter of the central body, m^3/s^2. */
  mu: number;
  /** Inner transfer radius, m. */
  r1: number;
  /** Outer transfer radius, m. */
  r2: number;
  /** Human-readable path kind, for documentation and debugging. */
  label: string;
}

function rejected(reason: string): Route {
  return {
    dry: 0,
    wet: 0,
    thrust: 0,
    dv: 0,
    need: 0,
    hours: 0,
    endurance: 0,
    dose: 0,
    reason,
  };
}

function designProblem(ship: Ship | null | undefined): string {
  if (ship === null || typeof ship !== "object") {
    return "invalid design: engines, tanks, supplies and shields must be integers from 0 to 8";
  }
  const fields: ReadonlyArray<readonly [keyof Ship, string]> = [
    ["engines", "engines"],
    ["tanks", "tanks"],
    ["supplies", "supplies"],
    ["shields", "shields"],
  ];
  for (const [key, label] of fields) {
    const value = ship[key];
    if (!Number.isInteger(value) || value < 0 || value > MAX_UNITS) {
      return `invalid design: ${label} must be an integer from 0 to ${MAX_UNITS}`;
    }
  }
  return "";
}

function isBody(value: Body | null | undefined): value is Body {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof value.id === "string" &&
    value.id.length > 0
  );
}

/**
 * Mass of a central body in kg. Star masses are solar masses in the model;
 * body masses are kilograms. Returns null when the mass is unusable.
 */
function centralMass(world: System, id: string): number | null {
  // Returns the gravitational parameter mu = G * mass, matching what the
  // two-body path resolver expects. Star masses are stored in solar masses;
  // body masses are kilograms.
  if (id === world.star.name) {
    const solar = world.star.mass;
    if (!Number.isFinite(solar) || solar <= 0) return null;
    const kg = solar > 1e20 ? solar : solar * M_SUN;
    return Number.isFinite(kg) ? G * kg : null;
  }
  const body = world.bodies.find((candidate) => candidate.id === id);
  return body !== undefined && Number.isFinite(body.mass) && body.mass > 0
    ? G * body.mass
    : null;
}

function makePath(
  mu: number | null,
  r1: number,
  r2: number,
): Path | string {
  if (mu === null || !Number.isFinite(mu) || mu <= 0) {
    return "invalid route: central mass must be finite and positive";
  }
  if (!Number.isFinite(r1) || r1 <= 0 || !Number.isFinite(r2) || r2 <= 0) {
    return "invalid route: orbit radii must be finite and positive";
  }
  const a = (r1 + r2) / 2;
  if (!Number.isFinite(a) || a <= 0) {
    return "invalid route: transfer orbit is not finite and positive";
  }
  return { mu, r1, r2, label: "hohmann" };
}

/**
 * Resolve a two-body, circular-orbit Hohmann path.
 *
 * Parent links decide the central body and the two radii:
 * - to.parent === from.id: surface of `from` to a moon of `from`.
 * - from.parent === to.id: a moon of `to` to the surface of `to`.
 * - same non-null parent: orbit to orbit around that parent (moons of one
 *   planet, or planets around the star).
 * - both parentless with recorded axes: heliocentric around the star.
 * - one parentless body with an axis and the other parented to the star:
 *   heliocentric, tolerating a missing parent link.
 *
 * Anything else has no direct two-impulse Hohmann path and is rejected.
 */
function resolvePath(world: System, from: Body, to: Body): Path | string {
  if (to.parent === from.id) {
    return makePath(G * from.mass, from.radius, to.axis);
  }
  if (from.parent === to.id) {
    return makePath(G * to.mass, from.axis, to.radius);
  }

  const fromParent = from.parent;
  const toParent = to.parent;

  if (fromParent !== null && fromParent === toParent) {
    return makePath(centralMass(world, fromParent), from.axis, to.axis);
  }
  if (fromParent === null && toParent === null) {
    return makePath(centralMass(world, world.star.name), from.axis, to.axis);
  }
  if (fromParent === world.star.name && toParent === null) {
    return makePath(centralMass(world, world.star.name), from.axis, to.axis);
  }
  if (toParent === world.star.name && fromParent === null) {
    return makePath(centralMass(world, world.star.name), from.axis, to.axis);
  }
  return `no direct Hohmann path between ${from.id} and ${to.id}`;
}

/**
 * Ideal two-impulse Hohmann transfer between circular orbits.
 *
 * a_t is the transfer ellipse semi-major axis; v1/v2 are circular speeds and
 * vp/va are the transfer ellipse speeds at periapsis/apoapsis. The delta-v
 * sum uses magnitudes so the same code serves outbound and inbound legs.
 * The coast time is half the transfer ellipse period.
 */
function hohmann(
  mu: number,
  r1: number,
  r2: number,
): { dv: number; hours: number } {
  const a = (r1 + r2) / 2;
  const v1 = Math.sqrt(mu / r1);
  const v2 = Math.sqrt(mu / r2);
  const vp = Math.sqrt(mu * (2 / r1 - 1 / a));
  const va = Math.sqrt(mu * (2 / r2 - 1 / a));
  return {
    dv: Math.abs(vp - v1) + Math.abs(v2 - va),
    hours: (Math.PI * Math.sqrt((a ** 3) / mu)) / 3600,
  };
}

function shipMasses(ship: Ship): { dry: number; wet: number; thrust: number } {
  const dry =
    HULL_KG +
    ship.engines * ENGINE_KG +
    ship.tanks * TANK_KG +
    ship.supplies * SUPPLIES_KG +
    ship.shields * SHIELD_KG;
  const fuel = ship.tanks * TANK_PROP_KG;
  return {
    dry,
    wet: dry + fuel,
    thrust: ship.engines * ENGINE_THRUST_N,
  };
}

function averageFlux(from: Body, to: Body): number {
  const values = [from.flux, to.flux].filter((value) => Number.isFinite(value));
  if (values.length === 0) return 1;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function doseFor(
  hours: number,
  from: Body,
  to: Body,
  shields: number,
): number {
  const reduction =
    Math.min(Math.max(shields, 0), MAX_UNITS) * SHIELD_REDUCTION_PER_UNIT;
  return (
    hours *
    DOSE_RATE_MSV_PER_HOUR *
    averageFlux(from, to) *
    (1 - reduction)
  );
}

function thrustToWeight(
  thrust: number,
  mass: number,
  gravity: number,
): number {
  if (!Number.isFinite(gravity) || gravity <= 0 || mass <= 0) return 0;
  return thrust / (mass * gravity);
}

function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Estimate a one-way, two-impulse Hohmann route.
 *
 * `dry` and `wet` are kilograms with the tanks full; `thrust` is newtons;
 * `dv` is the ship's available delta-v from Tsiolkovsky; `need` is the
 * maneuver's required delta-v in m/s; `hours` is coast time; `endurance` is
 * life-support hours for one crew; `dose` is mSv. `reason` is empty only
 * when the design, thrust, fuel, life support and radiation limits all pass.
 *
 * All geometry is patched-conic and idealized: circular, coplanar orbits,
 * the surface radius used as the inner parking radius, no plane change,
 * ascent/descent time, or gravity/drag losses. See docs/flight.md.
 */
export function route(
  world: System,
  from: Body,
  to: Body,
  ship: Ship,
): Route {
  const invalidDesign = designProblem(ship);
  if (invalidDesign) return rejected(invalidDesign);

  if (
    world === null ||
    world === undefined ||
    world.star === null ||
    world.star === undefined ||
    !Array.isArray(world.bodies)
  ) {
    return rejected("invalid route: world must contain a star and bodies");
  }
  if (!isBody(from) || !isBody(to)) {
    return rejected("invalid route: from and to must be bodies with a non-empty id");
  }
  if (from.id === to.id) {
    return rejected("invalid route: from and to are the same body");
  }

  const path = resolvePath(world, from, to);
  if (typeof path === "string") return rejected(`invalid route: ${path}`);

  const transfer = hohmann(path.mu, path.r1, path.r2);
  if (
    !Number.isFinite(transfer.dv) ||
    !Number.isFinite(transfer.hours) ||
    transfer.hours <= 0
  ) {
    return rejected("invalid route: transfer geometry must give a finite positive time");
  }

  const { dry, wet, thrust } = shipMasses(ship);
  const dv = ISP * G0 * Math.log(wet / dry);
  const endurance = ship.supplies * SUPPLIES_HOURS;
  const dose = doseFor(transfer.hours, from, to, ship.shields);

  if (
    !Number.isFinite(dry) ||
    !Number.isFinite(wet) ||
    dry <= 0 ||
    wet <= 0 ||
    !Number.isFinite(dv) ||
    dv < 0 ||
    !Number.isFinite(dose)
  ) {
    return rejected("invalid route: ship mass, delta-v or dose is not finite");
  }

  const base: Route = {
    dry,
    wet,
    thrust,
    dv,
    need: transfer.dv,
    hours: transfer.hours,
    endurance,
    dose,
    reason: "",
  };

  if (thrust <= 0) {
    return {
      ...base,
      reason: "insufficient thrust: the ship has no engines",
    };
  }
  if (!Number.isFinite(from.gravity) || from.gravity <= 0) {
    return {
      ...base,
      reason: "invalid route: departure gravity must be finite and positive",
    };
  }
  if (thrustToWeight(thrust, wet, from.gravity) < MIN_TWR) {
    return {
      ...base,
      reason: `insufficient thrust: ${rounded(thrust)} N cannot lift ${rounded(
        wet,
      )} kg at ${rounded(from.gravity)} m/s^2 (TWR ${rounded(
        thrustToWeight(thrust, wet, from.gravity),
      )})`,
    };
  }
  if (transfer.dv > dv) {
    return {
      ...base,
      reason: `insufficient fuel (delta-v): need ${rounded(
        transfer.dv,
      )} m/s, ${rounded(dv)} m/s available`,
    };
  }
  if (transfer.hours > endurance) {
    return {
      ...base,
      reason: `insufficient life support: trip ${rounded(
        transfer.hours,
      )} h exceeds ${rounded(endurance)} h`,
    };
  }
  if (dose > DOSE_LIMIT_MSV) {
    return {
      ...base,
      reason: `radiation dose ${rounded(dose)} mSv exceeds ${DOSE_LIMIT_MSV} mSv`,
    };
  }

  return base;
}
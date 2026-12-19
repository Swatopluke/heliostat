import "./style.css";
import { Camera } from "./camera";
import {
  bodyById,
  design,
  buildSlot,
  land,
  launch,
  newGame,
  stepGame,
} from "./game";
import type { Body, Game, Ship, Unit } from "./model";
import { load, save } from "./store";

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>("#sky");
const ctx = canvas.getContext("2d")!;
const cam = new Camera(canvas, (x, y, held) => {
  if (!held) selectAt(x, y);
});

let game: Game =
  load() ??
  newGame(new URLSearchParams(location.search).get("seed") ?? "Pelagos");
let selected = game.base?.site ?? game.world.home;
let speed = 1;
let last = performance.now();
let acc = 0;
let msg = "";
let fps = 0;
let fpsTimer = 0;
let fpsFrames = 0;
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("#speed button"));
let lastDraw = 0;
let lastReadout = 0;

const UNIT_LABEL: Record<string, string> = {
  reactor: "Reactor",
  oxygen: "O₂ plant",
  scrubber: "CO₂ scrubber",
  recycler: "Water recycler",
  farm: "Farm",
  thermal: "Heat radiator",
  shield: "Radiation shield",
  mine: "Mine",
};

const DECK_UNITS: Unit[] = [
  "reactor",
  "oxygen",
  "scrubber",
  "recycler",
  "farm",
  "thermal",
  "shield",
  "mine",
];

// ---- star field, built once per size ---------------------------------------

let stars: { x: number; y: number; a: number }[] = [];
let starsW = 0;
let starsH = 0;

function buildStars(w: number, h: number) {
  stars = [];
  for (let i = 0; i < 110; i++) {
    stars.push({
      x: (i * 377) % Math.max(1, w),
      y: (i * 193) % Math.max(1, h),
      a: 0.2 + ((i * 37) % 60) / 100,
    });
  }
  starsW = w;
  starsH = h;
}

// ---- positions -------------------------------------------------------------

function bodyPos(b: Body, hour: number) {
  let px = 0;
  let py = 0;
  const a = b.phase + (hour * 2 * Math.PI) / b.period;
  const r = 70 + Math.log10(1 + b.axis) * 26;
  px = 450 + Math.cos(a) * r;
  py = 260 + Math.sin(a) * r * 0.62;
  if (b.parent) {
    const p = game.world.bodies.find((x) => x.id === b.parent);
    if (p) {
      const pa = p.phase + (hour * 2 * Math.PI) / p.period;
      const pr = 70 + Math.log10(1 + p.axis) * 26;
      px = 450 + Math.cos(pa) * pr + Math.cos(a) * 26;
      py = 260 + Math.sin(pa) * pr * 0.62 + Math.sin(a) * 16;
    }
  }
  return { x: px, y: py };
}

// ---- canvas ---------------------------------------------------------------

function draw() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 900;
  const h = canvas.clientHeight || 520;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  if (starsW !== w || starsH !== h) buildStars(w, h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#05080c";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(220,232,248,.55)";
  for (const s of stars) {
    ctx.globalAlpha = s.a;
    ctx.fillRect(s.x, s.y, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;

  const origin = { x: w / 2 + cam.x, y: h / 2 + cam.y };
  const scale = cam.zoom;

  ctx.strokeStyle = "rgba(120,150,180,.18)";
  for (const b of game.world.bodies) {
    const p = bodyPos(b, game.hour);
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, Math.hypot(p.x - origin.x, p.y - origin.y) / scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const b of game.world.bodies) {
    const p = bodyPos(b, game.hour);
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const r = Math.max(2.5, (b.kind === "giant" ? 7 : b.kind === "moon" ? 3.4 : 5) * scale);
    if (b.id === selected) {
      ctx.strokeStyle = "#ffb456";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, lighten(b.color));
    g.addColorStop(1, b.color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (b.id === selected) {
      ctx.fillStyle = "#ffb456";
      ctx.font = "12px system-ui";
      ctx.fillText(b.name, x + r + 6, y - 6);
    }
  }

  if (game.flight) {
    const f = game.flight;
    const t = 1 - f.remaining / f.total;
    const a = bodyPos(bodyById(game, game.base?.site ?? game.world.home)!, game.hour);
    const c = bodyPos(bodyById(game, game.target)!, game.hour);
    ctx.fillStyle = "#9fe6ff";
    ctx.beginPath();
    ctx.arc(a.x + (c.x - a.x) * t - cam.x, a.y + (c.y - a.y) * t - cam.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (game.base) {
    const p = bodyPos(bodyById(game, game.base.site)!, game.hour);
    ctx.strokeStyle = "rgba(143,214,148,.55)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = "rgba(200,214,230,.75)";
  ctx.font = "13px system-ui";
  ctx.fillText(msg || "Drag to pan · pinch / wheel to zoom · tap a body", 12, h - 14);
}

function lighten(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

// ---- selection -------------------------------------------------------------

function selectAt(x: number, y: number) {
  let best: Body | null = null;
  let bestD = Infinity;
  for (const b of game.world.bodies) {
    const p = bodyPos(b, game.hour);
    const d = Math.hypot(p.x - (x + cam.x), p.y - (y + cam.y));
    if (d < 26 && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  if (best) selected = best.id;
  render();
}

// ---- UI --------------------------------------------------------------------

let uiSig = "";
let ro: Record<string, HTMLElement | null> = {};

function setRo(key: string, text: string) {
  const el = ro[key];
  if (el && el.textContent !== text) el.textContent = text;
}

function signature() {
  const b = game.base;
  return [
    b ? b.site : "-",
    b ? b.slots.join(",") : "-",
    game.target,
    game.flight ? `${game.flight.total}:${game.flight.remaining}` : "-",
    game.result,
    `${game.ship.engines}/${game.ship.tanks}/${game.ship.supplies}/${game.ship.shields}`,
  ].join("|");
}

function render(force = false) {
  const sig = signature();
  if (!force && sig === uiSig) return;
  uiSig = sig;

  const panel = $<HTMLElement>("#panel");
  panel.innerHTML = "";
  ro = {};

  if (!game.base) {
    panel.innerHTML = `<h2>${game.world.star.name} · ${game.world.bodies.length} bodies</h2>
      <p class="sub">Survey a world, then deploy a habitat.</p>
      <div class="rows">
        <dt>Star</dt><dd>${game.world.star.kind} · ${game.world.star.temp} K</dd>
        <dt>Bodies</dt><dd>${game.world.bodies.length}</dd>
        <dt>Home</dt><dd>${bodyById(game, game.world.home)!.name}</dd>
      </div>
      <div class="actions"><button class="big" id="deploy">Deploy habitat at ${bodyById(game, game.world.home)!.name}</button></div>`;
    $<HTMLButtonElement>("#deploy").onclick = () => {
      game = land(game, game.world.home);
      selected = game.world.home;
      render(true);
    };
  } else {
    const b = bodyById(game, game.base.site)!;
    const base = game.base;
    const idle = base.slots.findIndex((s) => s === null);
    panel.innerHTML = `<h2>${b.name} · habitat</h2>
      <p class="sub" data-ro="sub">${base.warning || (idle >= 0 ? `${idle + 1} open deck slot` : "Deck full")}</p>
      <div class="rows">
        <dt>Crew</dt><dd data-ro="crew">${base.crew}</dd>
        <dt>O₂ / CO₂</dt><dd data-ro="air">${base.o2.toFixed(1)} / ${base.co2.toFixed(2)} t</dd>
        <dt>Water / food</dt><dd data-ro="water">${base.water.toFixed(1)} / ${base.food.toFixed(1)} t</dd>
        <dt>Charge</dt><dd data-ro="charge">${base.charge.toFixed(0)} kWh</dd>
        <dt>Temp / dose</dt><dd data-ro="temp">${base.temp.toFixed(0)} K · ${base.dose.toFixed(2)} mSv/day</dd>
        <dt>Power / load</dt><dd data-ro="power">${base.power.toFixed(0)} / ${base.load.toFixed(0)} kW</dd>
      </div>
      <div class="deck">
        ${DECK_UNITS.map((u) => `<button data-unit="${u}"><span>${UNIT_LABEL[u]}</span><span class="n">${base.slots.includes(u) ? "installed" : "place"}</span></button>`).join("")}
      </div>
      <div class="actions">
        <button class="big" id="launch" ${game.flight ? "disabled" : ""}>${game.flight ? "In transit" : "Send ship to " + bodyById(game, game.target)!.name}</button>
        ${idle >= 0 ? `<button class="ghost" id="next">Build next module</button>` : ""}
      </div>
      <p class="statusline" data-ro="status">${game.result === "lost" ? "Colony lost. Restart with a new seed." : game.result === "arrived" ? "Arrived. Mission complete." : ""}</p>`;

    document.querySelectorAll<HTMLButtonElement>(".deck button").forEach((btn) => {
      btn.onclick = () => {
        const u = btn.dataset.unit as Unit;
        if (base.slots.includes(u)) {
          game = buildSlot(game, base.slots.indexOf(u), null);
        } else {
          game = buildSlot(game, idle >= 0 ? idle : 0, u);
        }
        render(true);
      };
    });

    const launchBtn = $<HTMLButtonElement>("#launch");
    if (launchBtn) {
      launchBtn.onclick = () => {
        const before = game;
        game = launch(game);
        msg =
          game === before
            ? "That ship cannot reach the target: mass, fuel or life support is insufficient."
            : "Transit begun. The ship coasts on a Hohmann transfer.";
        render(true);
      };
    }

    const next = $<HTMLButtonElement>("#next");
    if (next) {
      next.onclick = () => {
        const order: Unit[] = ["reactor", "oxygen", "scrubber", "recycler", "farm", "thermal", "mine", "shield"];
        const u = order.find((x) => !base.slots.includes(x))!;
        game = buildSlot(game, idle >= 0 ? idle : 0, u);
        render(true);
      };
    }

    const s = document.createElement("div");
    s.style.padding = "0 14px 14px";
    s.innerHTML = `<h2 style="font-size:13px">Ship</h2>
      <div class="rows" style="grid-template-columns:1fr;gap:4px">
        <div>Engines ${game.ship.engines} <button data-dv="engines">±</button></div>
        <div>Tanks ${game.ship.tanks} <button data-dv="tanks">±</button></div>
        <div>Supplies ${game.ship.supplies} <button data-dv="supplies">±</button></div>
        <div>Shields ${game.ship.shields} <button data-dv="shields">±</button></div>
      </div>`;
    s.querySelectorAll<HTMLButtonElement>("button[data-dv]").forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.dv as keyof Ship;
        const delta = btn.textContent?.startsWith("+") ? 1 : -1;
        game = design(game, {
          ...game.ship,
          [k]: Math.max(0, Math.min(8, game.ship[k] + delta)),
        });
        render(true);
      };
    });
    panel.append(s);
  }

  // Bind the live-readout handles to the freshly built nodes. Without this
  // every setRo() was a no-op and the panel showed stale/blank values.
  ro = {};
  for (const el of panel.querySelectorAll<HTMLElement>("[data-ro]")) {
    const key = el.dataset.ro;
    if (key) ro[key] = el;
  }

  updateReadouts();
}

let lastResult = "";
function updateReadouts() {
  $<HTMLElement>("#clock").textContent = `hour ${game.hour}`;
  $<HTMLElement>("#hud-crew").textContent = game.base ? String(game.base.crew) : "–";
  $<HTMLElement>("#hud-o2").textContent = game.base ? `${game.base.o2.toFixed(1)} t` : "–";
  $<HTMLElement>("#hud-power").textContent = game.base
    ? `${game.base.power.toFixed(0)}/${game.base.load.toFixed(0)} kW`
    : "–";
  const fpsEl = $<HTMLElement>("#hud-fps");
  if (fpsEl) fpsEl.textContent = String(fps);

  for (const b of speedButtons) b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === speed));

  if (!game.base) return;
  setRo("sub", game.base.warning || (game.base.slots.some((s) => s === null) ? "Deck has space" : "Deck full"));
  setRo("crew", String(game.base.crew));
  setRo("air", `${game.base.o2.toFixed(1)} / ${game.base.co2.toFixed(2)} t`);
  setRo("water", `${game.base.water.toFixed(1)} / ${game.base.food.toFixed(1)} t`);
  setRo("charge", `${game.base.charge.toFixed(0)} kWh`);
  setRo("temp", `${game.base.temp.toFixed(0)} K · ${game.base.dose.toFixed(2)} mSv/day`);
  setRo("power", `${game.base.power.toFixed(0)} / ${game.base.load.toFixed(0)} kW`);
  setRo(
    "status",
    game.result === "lost"
      ? "Colony lost. Restart with a new seed."
      : game.result === "arrived"
        ? "Arrived. Mission complete."
        : "",
  );
}

// ---- loop ------------------------------------------------------------------

function frame(now: number) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    fps = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
  }

  acc += dt * speed;
  const hours = Math.floor(acc);
  if (hours > 0) {
    acc -= hours;
    game = stepGame(game, Math.min(hours, 48));
    if (game.result === "lost" || game.result === "arrived") speed = 0;
  }

  // 30 Hz canvas: a starfield with orbiting dots has no need for 60 Hz, and
  // halving the rate halves fill cost on phones without changing the game.
  if (now - lastDraw >= 33) {
    lastDraw = now;
    draw();
  }
  // Re-render once when the mission result flips, then readouts at 5 Hz.
  // Writing DOM text 60×/s forces layout for no benefit.
  if (game.result !== lastResult) {
    lastResult = game.result;
    render(true);
  } else if (now - lastReadout >= 200) {
    lastReadout = now;
    updateReadouts();
  }
  requestAnimationFrame(frame);
}

for (const b of speedButtons) {
  b.onclick = () => {
    speed = Number(b.dataset.speed);
    if (game.result) speed = 0;
    updateReadouts();
  };
}

window.addEventListener("beforeunload", () => save(game));
setInterval(() => save(game), 5000);
window.addEventListener("resize", () => draw());

buildStars(900, 520);
draw();
render(true);
requestAnimationFrame(frame);

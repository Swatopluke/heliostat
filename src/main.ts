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
import { load, save, clear } from "./store";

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

function draw() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 900;
  const h = canvas.clientHeight || 520;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr))
    canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#05080c";
  ctx.fillRect(0, 0, w, h);

  // star field, deterministic
  ctx.fillStyle = "rgba(220,232,248,.55)";
  for (let i = 0; i < 90; i++) {
    const x = (((i * 377) % w) + w) % w;
    const y = (((i * 193) % h) + h) % h;
    ctx.globalAlpha = 0.25 + ((i * 37) % 60) / 100;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;

  const origin = { x: w / 2 + cam.x, y: h / 2 + cam.y };
  const scale = cam.zoom;

  // orbits
  ctx.strokeStyle = "rgba(120,150,180,.18)";
  for (const b of game.world.bodies) {
    const p = bodyPos(b, game.hour);
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, Math.hypot(dx, dy) / scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // bodies
  for (const b of game.world.bodies) {
    const p = bodyPos(b, game.hour);
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const r = Math.max(
      2.5,
      (b.kind === "giant" ? 7 : b.kind === "moon" ? 3.4 : 5) * scale,
    );
    const selectedNow = b.id === selected;
    if (selectedNow) {
      ctx.strokeStyle = "#ffb456";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(
      x - r * 0.35,
      y - r * 0.35,
      r * 0.1,
      x,
      y,
      r,
    );
    g.addColorStop(0, lighten(b.color));
    g.addColorStop(1, b.color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (selectedNow) {
      ctx.fillStyle = "#ffb456";
      ctx.font = "12px system-ui";
      ctx.fillText(b.name, x + r + 6, y - 6);
    }
  }

  // ship
  if (game.flight) {
    const f = game.flight;
    const t = 1 - f.remaining / f.total;
    const from = bodyById(game, game.base?.site ?? game.world.home)!;
    const to = bodyById(game, game.target)!;
    const a = bodyPos(from, game.hour);
    const c = bodyPos(to, game.hour);
    const x = a.x + (c.x - a.x) * t - cam.x;
    const y = a.y + (c.y - a.y) * t - cam.y;
    ctx.fillStyle = "#9fe6ff";
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (game.base) {
    const b = bodyById(game, game.base.site)!;
    const p = bodyPos(b, game.hour);
    ctx.strokeStyle = "rgba(143,214,148,.55)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // hint
  ctx.fillStyle = "rgba(200,214,230,.75)";
  ctx.font = "13px system-ui";
  ctx.fillText(
    msg || "Drag to pan · pinch / wheel to zoom · tap a body",
    12,
    h - 14,
  );
}

function lighten(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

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

function render() {
  $<HTMLElement>("#clock").textContent = `hour ${game.hour}`;
  $<HTMLElement>("#hud-crew").textContent = game.base
    ? String(game.base.crew)
    : "–";
  $<HTMLElement>("#hud-o2").textContent = game.base
    ? `${game.base.o2.toFixed(1)} t`
    : "–";
  $<HTMLElement>("#hud-power").textContent = game.base
    ? `${game.base.power.toFixed(0)}/${game.base.load.toFixed(0)} kW`
    : "–";
  document
    .querySelectorAll<HTMLButtonElement>("#speed button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === speed)),
    );

  const panel = $<HTMLElement>("#panel");
  panel.innerHTML = "";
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
      render();
    };
  } else {
    const b = bodyById(game, game.base.site)!;
    const full = game.base.slots.every((s) => s !== null);
    const base = game.base;
    const idle = base.slots.findIndex((s) => s === null);
    panel.innerHTML = `<h2>${b.name} · habitat</h2>
      <p class="sub">${game.base.warning || (idle >= 0 ? `${idle + 1} open deck slot` : "Deck full")}</p>
      <div class="rows">
        <dt>Crew</dt><dd>${game.base.crew}</dd>
        <dt>O₂ / CO₂</dt><dd>${game.base.o2.toFixed(1)} / ${game.base.co2.toFixed(2)} t</dd>
        <dt>Water / food</dt><dd>${game.base.water.toFixed(1)} / ${game.base.food.toFixed(1)} t</dd>
        <dt>Charge</dt><dd>${game.base.charge.toFixed(0)} kWh</dd>
        <dt>Temp / dose</dt><dd>${game.base.temp.toFixed(0)} K · ${game.base.dose.toFixed(2)} mSv/day</dd>
        <dt>Power / load</dt><dd>${game.base.power.toFixed(0)} / ${game.base.load.toFixed(0)} kW</dd>
      </div>
      <div class="deck">
        ${(
          [
            "reactor",
            "oxygen",
            "scrubber",
            "recycler",
            "farm",
            "thermal",
            "shield",
            "mine",
          ] as Unit[]
        )
          .map(
            (u, i) =>
              `<button data-unit="${u}"><span>${UNIT_LABEL[u]}</span><span class="n">${base.slots.includes(u) ? "installed" : "place"}</span></button>`,
          )
          .join("")}
      </div>
      <div class="actions">
        <button class="big" id="launch" ${game.flight ? "disabled" : ""}>${game.flight ? "In transit" : "Send ship to " + bodyById(game, game.target)!.name}</button>
        ${idle >= 0 ? `<button class="ghost" id="next">Build next module</button>` : ""}
      </div>
      <p class="statusline">${game.result === "lost" ? "Colony lost. Restart with a new seed." : game.result === "arrived" ? "Arrived. Mission complete." : ""}</p>`;
    document
      .querySelectorAll<HTMLButtonElement>(".deck button")
      .forEach((btn) => {
        btn.onclick = () => {
          const u = btn.dataset.unit as Unit;
          if (game.base!.slots.includes(u)) {
            // replace: find first slot with that unit and clear it
            const slot = game.base!.slots.indexOf(u);
            game = buildSlot(game, slot, null);
          } else {
            game = buildSlot(game, idle >= 0 ? idle : 0, u);
          }
          render();
        };
      });
    const launchBtn = $<HTMLButtonElement>("#launch");
    if (launchBtn) {
      launchBtn.onclick = () => {
        const before = game;
        game = launch(game);
        if (game === before)
          msg =
            "That ship cannot reach the target: mass, fuel or life support is insufficient.";
        else msg = "Transit begun. The ship coasts on a Hohmann transfer.";
        render();
      };
    }
    const next = $<HTMLButtonElement>("#next");
    if (next) {
      next.onclick = () => {
        const order: Unit[] = [
          "reactor",
          "oxygen",
          "scrubber",
          "recycler",
          "farm",
          "thermal",
          "mine",
          "shield",
        ];
        const u = order.find((x) => !base.slots.includes(x))!;
        game = buildSlot(game, idle >= 0 ? idle : 0, u);
        render();
      };
    }
  }

  // ship design strip
  if (game.base) {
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
        render();
      };
    });
    panel.append(s);
  }
}

setInterval(() => {
  const now = performance.now();
  acc += Math.min(0.25, (now - last) / 1000);
  last = now;
  const hours = Math.floor(acc * speed);
  if (hours > 0) {
    acc -= hours / speed;
    game = stepGame(game, hours);
    if (game.result === "lost" || game.result === "arrived") speed = 0;
  }
  draw();
  if (game.hour % 10 === 0 || game.result) render();
}, 200);

document.querySelectorAll<HTMLButtonElement>("#speed button").forEach((b) => {
  b.onclick = () => {
    speed = Number(b.dataset.speed);
    if (game.result) speed = 0;
    render();
  };
});

$<HTMLButtonElement>("#speed button[data-speed='0']").onclick = () => {
  speed = 0;
  render();
};

window.addEventListener("beforeunload", () => save(game));
setInterval(() => save(game), 5000);

window.addEventListener("resize", () => draw());
draw();
render();

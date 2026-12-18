import { Camera } from "./camera";
const w = new Worker(new URL("./worker.ts", import.meta.url), {
  type: "module",
});
document.body.style.cssText =
  "background:#08101a;color:white;text-align:center;font:16px system-ui";
const app = document.querySelector("#app")!;
app.innerHTML =
  '<h1>Heliostat</h1><canvas width="900" height="520" style="width:100%;height:auto;touch-action:none"></canvas><p></p><button>Pause / Resume</button>';
const c = document.querySelector("canvas")!,
  cam = new Camera(c, () => cam.reset()),
  ctx = c.getContext("2d")!;
let pause = false;
document.querySelector("button")!.onclick = () =>
  w.postMessage((pause = !pause) ? 0 : 1);
w.onmessage = (e) => {
  document.querySelector("p")!.textContent = `Mission hour ${e.data}`;
  ctx.clearRect(0, 0, 600, 400);
  ctx.fillStyle = "#ffb456";
  ctx.beginPath();
  ctx.arc(300 + cam.x, 200 + cam.y, 40 * cam.zoom, 0, Math.PI * 2);
  ctx.fill();
};

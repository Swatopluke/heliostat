export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  reset() {
    this.x = this.y = 0;
    this.zoom = 1;
  }
  scale(f: number) {
    this.zoom = Math.max(0.6, Math.min(5, this.zoom * f));
  }
  constructor(
    el: HTMLCanvasElement,
    select: (x: number, y: number, hold: boolean) => void,
  ) {
    const points = new Map<number, PointerEvent>();
    let moved = false,
      t = 0;
    const span = () => {
      const [a, b] = [...points.values()];
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
    };
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      points.set(e.pointerId, e);
      moved = points.size > 1;
      t = performance.now();
    };
    let travel = 0;
    el.onpointermove = (e) => {
      const prev = points.get(e.pointerId);
      if (!prev) return;
      const d = points.size === 2 ? span() : 1;
      points.set(e.pointerId, e);
      if (points.size === 2) this.scale(span() / d);
      else {
        const dx = e.clientX - prev.clientX,
          dy = e.clientY - prev.clientY;
        travel += Math.hypot(dx, dy);
        if (travel > 6) {
          moved = true;
          this.x += dx;
          this.y += dy;
        }
      }
    };
    el.onpointercancel = (e) => {
      moved = true;
      points.delete(e.pointerId);
      travel = 0;
    };
    el.onpointerup = (e) => {
      points.delete(e.pointerId);
      travel = 0;
      if (!moved) select(e.offsetX, e.offsetY, performance.now() - t > 450);
    };
    el.onwheel = (e) => {
      e.preventDefault();
      this.scale(Math.exp(-e.deltaY * 0.002));
    };
  }
}

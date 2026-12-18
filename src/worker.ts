import { batch } from "./clock";
let t = 0,
  s = 1;
onmessage = (e) => (s = batch(e.data));
setInterval(() => postMessage((t += s)), 250);

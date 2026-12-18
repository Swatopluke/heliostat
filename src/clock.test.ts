import { expect, test } from "vitest";
import { batch } from "./clock";
test("integer warp, no catch-up", () => {
  expect([0, 1, 6, 24, 100, NaN, -1].map(batch)).toEqual([
    0, 1, 6, 24, 0, 0, 0,
  ]);
});

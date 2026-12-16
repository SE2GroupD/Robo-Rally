import { expect, test } from "@playwright/test";
import { planProgram, type BoardState } from "../support/planner";

test("planner rejects incomplete board dimensions instead of searching indefinitely", () => {
  const state = { width: undefined, height: 3, tiles: [] } as unknown as BoardState;
  expect(() => planProgram(state, "pilot", [])).toThrow("valid board dimensions");
});

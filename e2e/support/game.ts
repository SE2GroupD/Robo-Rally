import { expect, type Page } from "@playwright/test";

/** A hand card that never stops the round for a choice. */
export const PLAIN_CARD =
  'button:not([aria-label="Weasel Routine"]):not([aria-label="Sandbox Routine"])';

/**
 * Picks the first five cards of the hand into the registers and presses Ready.
 * Weasel and Sandbox Routine are left out, so the round never stops to ask for an action.
 */
export async function programAndLockIn(page: Page) {
  const controls = page.getByRole("contentinfo", {
    name: "Programming controls",
  });
  const hand = page.getByRole("list", { name: "Programming Hand" });
  await expect(hand.getByRole("button")).toHaveCount(9);

  for (let picked = 1; picked <= 5; picked++) {
    const eligible = hand.locator(PLAIN_CARD);
    const nextCard =
      picked === 1
        ? eligible.and(hand.locator('button:not([aria-label="Again"])'))
        : eligible;
    await nextCard.first().click();
    await expect(controls.getByText(`${picked} / 5`)).toBeVisible();
  }
  await expect(hand.getByRole("button")).toHaveCount(4);

  // The final pilot's submission can advance straight to activation.
  const [submitted] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/registers") &&
        response.request().method() === "POST",
    ),
    controls.getByRole("button", { name: "Ready", exact: true }).click(),
  ]);
  expect(submitted.ok()).toBe(true);
}

export function roundStatus(page: Page) {
  return page.getByRole("banner");
}

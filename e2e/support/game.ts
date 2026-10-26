import { expect, type Page } from '@playwright/test';

/** Picks the first five cards of the hand into the registers and presses Ready. */
export async function programAndLockIn(page: Page) {
  const controls = page.getByRole('contentinfo', { name: 'Programming controls' });
  const hand = page.getByRole('list', { name: 'Programming Hand' });
  await expect(hand.getByRole('button')).toHaveCount(9);

  for (let picked = 1; picked <= 5; picked++) {
    await hand.getByRole('button').first().click();
    await expect(controls.getByText(`${picked} / 5`)).toBeVisible();
  }
  await expect(hand.getByRole('button')).toHaveCount(4);

  await controls.getByRole('button', { name: 'Ready', exact: true }).click();
  await expect(controls.getByText('Program locked in')).toBeVisible();
}

export function roundStatus(page: Page) {
  return page.getByRole('banner');
}

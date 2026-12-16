import { expect, test, type Page } from "@playwright/test";
import { programAndLockIn, watchSnapshots, PLAIN_CARD } from "../support/game";
import { chooseRobotAndStartTile, hostBattleRoom, joinBattleRoom, startBattle } from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("the first submission starts a shared deadline and an unfinished program is completed", async ({ browser }) => {
  test.setTimeout(120_000);
  const prefer2d = (page: Page) => page.addInitScript(() => localStorage.setItem("roborally.mapView", "2d"));
  const host = await signedInPilot(browser, "Timer Host", prefer2d);
  const guest = await signedInPilot(browser, "Timer Guest", prefer2d);
  type State = { programmingDeadline: string | null; lockedInPlayerIds: string[] };
  const hostSnapshot = watchSnapshots<State>(host);
  const guestSnapshot = watchSnapshots<State>(guest);
  try {
    const code = await hostBattleRoom(host, 2);
    await joinBattleRoom(guest, code);
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
    await startBattle(host, guest);
    await expect.poll(async () => Boolean(await guestSnapshot())).toBe(true);
    const hand = guest.page.getByRole("list", { name: "Programming Hand" });
    const card = hand.locator(PLAIN_CARD).and(hand.locator('button:not([aria-label="Again"])')).first();
    await card.click();
    await expect(guest.page.getByRole("contentinfo", { name: "Programming controls" }).getByText("1 / 5")).toBeVisible();
    await programAndLockIn(host.page);
    await expect.poll(async () => (await hostSnapshot())?.state.programmingDeadline).toBeTruthy();
    const deadline = (await hostSnapshot())!.state.programmingDeadline;
    await expect.poll(async () => (await guestSnapshot())?.state.programmingDeadline).toBe(deadline);
    await expect(guest.page.getByRole("region", { name: "Automatically filled registers" })).toBeVisible({ timeout: 45_000 });
    const notice = guest.page.getByRole("region", { name: "Automatically filled registers" });
    await expect(notice.getByText(/^Register 2:/)).toBeVisible();
    await expect(notice.getByText(/^Register 5:/)).toBeVisible();
    await expect(notice.getByText(/^Register 1:/)).toHaveCount(0);
  } finally {
    await Promise.all([host.context.close(), guest.context.close()]);
  }
});

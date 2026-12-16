import { expect, test } from "@playwright/test";
import { watchSnapshots } from "../support/game";
import { chooseRobotAndStartTile, hostBattleRoom, joinBattleRoom, startBattle } from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("changing a player's board view leaves the match state and the other player's view unchanged", async ({ browser }) => {
  const host = await signedInPilot(browser, "View Host");
  const guest = await signedInPilot(browser, "View Guest");
  const snapshot = watchSnapshots<{ robots: unknown[]; round: number }>(host);
  try {
    const code = await hostBattleRoom(host, 2);
    await joinBattleRoom(guest, code);
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
    await startBattle(host, guest);
    await expect.poll(async () => Boolean(await snapshot())).toBe(true);
    const before = (await snapshot())!.state;
    await guest.page.getByRole("button", { name: "2D view" }).click();
    await host.page.getByRole("button", { name: "2D view" }).click();
    await expect(host.page.getByRole("region", { name: "Game map" })).toBeVisible();
    const threeD = host.page.getByRole("button", { name: "3D view" });
    if (await threeD.isEnabled()) {
      await threeD.click();
      await expect(threeD).toHaveAttribute("aria-pressed", "true");
      await expect(guest.page.getByRole("button", { name: "2D view" })).toHaveAttribute("aria-pressed", "true");
    } else {
      await expect(host.page.getByRole("status")).toContainText("3D is unavailable");
    }
    const after = (await snapshot())!.state;
    expect(after.round).toBe(before.round);
    expect(after.robots).toEqual(before.robots);
  } finally {
    await Promise.all([host.context.close(), guest.context.close()]);
  }
});

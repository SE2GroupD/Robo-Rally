import { expect, test } from "@playwright/test";
import { programAndLockIn, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("a pilot who refreshes mid-game is put back into the same match and can keep playing", async ({
  browser,
}) => {
  // KNOWN BUG: the frontend keeps the active room only in memory, so a refresh sends the pilot
  // to the main menu with no way back in, and the other pilots wait for them forever.
  // Planned for Release 2 as US54 "Reconnect to a game". Marked as expected to fail until then;
  // Playwright will flag it as soon as it starts passing, and the marker can be removed.
  test.fail();
  const host = await signedInPilot(browser, "Steady Host");
  const guest = await signedInPilot(browser, "Refreshing Guest");

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);
  await chooseRobotAndStartTile(host.page, 1);
  await expect(
    guest.page.getByRole("button", { name: "Robot 1" }),
  ).toBeDisabled();
  await chooseRobotAndStartTile(guest.page, 2);
  await startBattle(host, guest);
  await programAndLockIn(host.page);

  await test.step("the guest refreshes the page in the middle of round 1", async () => {
    await guest.page.reload();
  });

  await test.step("the guest is back in the game, still in round 1", async () => {
    await expect(guest.page).toHaveURL(/\/game$/);
    await expect(roundStatus(guest.page).getByText("Round 1")).toBeVisible();
    await expect(roundStatus(guest.page).getByText("Your turn")).toBeVisible();
    await expect(
      guest.page.getByLabel("Game map").getByAltText("Robot Player 2"),
    ).toBeVisible();
  });

  await test.step("the host still sees both pilots in the race", async () => {
    await expect(
      roundStatus(host.page).getByText("Refreshing Guest"),
    ).toBeVisible();
    await expect(
      host.page.getByLabel("Game map").getByAltText("Robot Player 2"),
    ).toBeVisible();
  });

  await test.step("the guest finishes programming and the round resolves for both", async () => {
    await programAndLockIn(guest.page);
    for (const pilot of [host, guest]) {
      await expect(roundStatus(pilot.page).getByText("Round 2")).toBeVisible({
        timeout: 45_000,
      });
    }
  });

  await host.context.close();
  await guest.context.close();
});

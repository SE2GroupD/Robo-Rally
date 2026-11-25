import { expect, test } from "@playwright/test";
import { programAndLockIn, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("two pilots create a room, join, program their robots and play a round", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Host Pilot");
  const guest = await signedInPilot(browser, "Guest Pilot");

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);
  // The host's lobby picks up the new player by polling.
  await expect(
    host.page.getByRole("listitem").filter({ hasText: "Guest Pilot" }),
  ).toContainText("Hulk x90");

  await test.step("host cannot start until everyone is set up", async () => {
    await expect(
      host.page.getByRole("button", { name: "Start Battle" }),
    ).toBeDisabled();
  });

  await test.step("each pilot picks a robot and a start tile", async () => {
    await chooseRobotAndStartTile(host.page, 1);

    // The robot and tile the host took are no longer available to the guest.
    await expect(
      guest.page.getByRole("button", { name: "Robot 1" }),
    ).toBeDisabled();
    await expect(
      guest.page
        .getByRole("button", { name: /Start \d+ · Host Pilot/ })
        .first(),
    ).toBeDisabled();
    await chooseRobotAndStartTile(guest.page, 2);
  });

  await startBattle(host, guest);

  await test.step("both pilots see their robots on the board and are asked to program", async () => {
    for (const pilot of [host, guest]) {
      await expect(
        roundStatus(pilot.page).getByText("Your turn"),
      ).toBeVisible();
      const map = pilot.page.getByLabel("Game map");
      await expect(map.getByAltText("Robot Player 1")).toBeVisible();
      await expect(map.getByAltText("Robot Player 2")).toBeVisible();
    }
  });

  await test.step("host programs five cards and waits for the guest", async () => {
    await programAndLockIn(host.page);
    await expect(roundStatus(host.page).getByText("Waiting for")).toBeVisible();
    await expect(roundStatus(host.page).getByText("Guest Pilot")).toBeVisible();
  });

  await test.step("guest locks in, the round resolves and round 2 begins", async () => {
    await programAndLockIn(guest.page);

    for (const pilot of [host, guest]) {
      await expect(roundStatus(pilot.page).getByText("Round 2")).toBeVisible({
        timeout: 45_000,
      });
      await expect(
        roundStatus(pilot.page).getByText("Your turn"),
      ).toBeVisible();
      await expect(
        pilot.page
          .getByRole("list", { name: "Programming Hand" })
          .getByRole("button"),
      ).toHaveCount(9);
    }
  });

  await host.context.close();
  await guest.context.close();
});

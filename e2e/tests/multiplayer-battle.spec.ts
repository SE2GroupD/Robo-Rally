import { expect, test } from "@playwright/test";
import { programAndLockIn, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";
import type { GameRecoveryResponse } from "../../frontend/src/features/game/types/GameRecoveryResponse";
import type { CreatedRoom } from "../../frontend/src/features/game/api/roomApi";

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

  await test.step("host cancels an early start so both pilots can choose manually", async () => {
    await host.page.getByRole("button", { name: "Start Battle" }).click();
    const dialog = host.page.getByRole("dialog");
    await dialog
      .getByRole("button", { name: "Cancel, don't start yet" })
      .click();
    await expect(dialog).toBeHidden();
    for (const pilot of [host, guest]) {
      await expect(
        pilot.page.getByText("No tile", { exact: true }),
      ).toHaveCount(2);
      await expect(
        pilot.page.getByText("No robot", { exact: true }),
      ).toHaveCount(2);
    }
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

    // Either random program can reboot its robot before the next round starts.
    await Promise.all(
      [host, guest].map(async ({ page }) => {
        const reboot = page.getByRole("dialog", { name: "Choose your facing" });
        await expect(
          reboot.or(roundStatus(page).getByText("Round 2")),
        ).toBeVisible({ timeout: 45_000 });
        if (await reboot.isVisible())
          await reboot.getByRole("button", { name: "North" }).click();
      }),
    );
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

test("confirmed start preserves a guest's late selections and synchronizes the assigned host", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Assigned Host");
  const guest = await signedInPilot(browser, "Manual Guest");
  const roomCode = await hostBattleRoom(host, 4);
  await joinBattleRoom(guest, roomCode);
  await expect(host.page.getByLabel("2 of 4 players")).toBeVisible();
  const start = host.page.getByRole("button", { name: "Start Battle" });
  const dialog = host.page.getByRole("dialog");
  await start.click();
  await dialog.getByRole("button", { name: "Cancel, don't start yet" }).click();
  await start.click();
  await expect(dialog).toBeVisible();

  const [tileResponse] = await Promise.all([
    guest.page.waitForResponse(
      (response) =>
        response.url().endsWith("/start-tile") &&
        response.ok() &&
        response.request().method() === "POST",
    ),
    chooseRobotAndStartTile(guest.page, 4),
  ]);
  const before: CreatedRoom = await tileResponse.json();
  const manual = before.players.find((player) => player.playerId === guest.id)!;
  expect(manual.startPosition).toBeTruthy();
  const [started, boards] = await Promise.all([
    host.page.waitForResponse(
      (response) =>
        response.url().endsWith("/start") &&
        response.request().method() === "POST",
    ),
    Promise.all(
      [host, guest].map((pilot) =>
        pilot.page.waitForResponse(
          (response) =>
            response.url().endsWith("/snapshot") &&
            response.ok() &&
            response.request().method() === "GET",
        ),
      ),
    ),
    dialog.getByRole("button", { name: "Yes, start the game" }).click(),
  ]);
  expect(started.ok()).toBe(true);
  const room: CreatedRoom = await started.json();
  const assigned = room.players.find((player) => player.playerId === host.id)!;
  expect(room.players.find((player) => player.playerId === guest.id)).toEqual(
    manual,
  );
  expect(assigned.avatarId).toBeGreaterThanOrEqual(1);
  expect(assigned.avatarId).toBeLessThanOrEqual(6);
  expect(assigned.avatarId).not.toEqual(manual.avatarId);
  expect(assigned.startPosition).toBeTruthy();
  expect(assigned.startPosition).not.toEqual(manual.startPosition);
  for (const board of boards) {
    const { state }: GameRecoveryResponse = await board.json();
    for (const player of room.players) {
      expect(
        state.robots.find((robot) => robot.playerId === player.playerId),
      ).toMatchObject(player.startPosition!);
    }
  }
  for (const pilot of [host, guest]) {
    await expect(
      pilot.page.getByRole("banner").getByText("Round 1"),
    ).toBeVisible();
    await pilot.context.close();
  }
});

import { expect, test } from "@playwright/test";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("the host limits the room, a late pilot is told it is full, and the game starts once every seat is filled", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Limit Host");
  const guest = await signedInPilot(browser, "Limit Guest");
  const late = await signedInPilot(browser, "Late Pilot");

  const roomCode = await hostBattleRoom(host, 2);
  await expect(host.page.getByLabel("1 of 2 players")).toHaveText("1 / 2");
  await joinBattleRoom(guest, roomCode);
  for (const pilot of [host, guest])
    await expect(pilot.page.getByLabel("2 of 2 players")).toHaveText("2 / 2");

  await test.step("a third pilot is turned away with a room full message", async () => {
    await late.page.getByRole("button", { name: "Join Battle" }).click();
    await late.page.getByLabel("Room code").fill(roomCode);
    await late.page.getByRole("button", { name: "Join Private Room" }).click();
    const alert = late.page.getByRole("alert");
    await expect(alert).toContainText("Arena's full!");
    await expect(alert).toContainText(
      "All seats are taken. Ask the host to make room, or find another battle.",
    );
  });

  await test.step("the host raises the limit and cannot go below the players in the room", async () => {
    await expect(
      host.page.getByRole("button", { name: "2 players" }),
    ).toBeEnabled();
    await host.page.getByRole("button", { name: "4 players" }).click();
    await expect(host.page.getByLabel("2 of 4 players")).toHaveText("2 / 4");
    // The guest sees the new limit on the next lobby refresh.
    await expect(guest.page.getByLabel("2 of 4 players")).toHaveText("2 / 4");
  });

  await test.step("the battle waits for every open seat until the host lowers the limit again", async () => {
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
    await expect(
      host.page.getByText("Waiting for 2 more players to join (2/4 players)."),
    ).toBeVisible();
    await expect(
      host.page.getByRole("button", { name: "Start Battle" }),
    ).toBeDisabled();
    await host.page.getByRole("button", { name: "2 players" }).click();
    await expect(host.page.getByLabel("2 of 2 players")).toHaveText("2 / 2");
    await startBattle(host, guest);
  });

  for (const pilot of [host, guest, late]) await pilot.context.close();
});

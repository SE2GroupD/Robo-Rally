import { expect, test } from "@playwright/test";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("the host kicks a pilot with a reason, the pilot is told why, and their robot becomes free", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Kick Host");
  const guest = await signedInPilot(browser, "Kicked Pilot");

  const roomCode = await hostBattleRoom(host);
  await joinBattleRoom(guest, roomCode);
  await chooseRobotAndStartTile(guest.page, 2);
  await expect(host.page.getByLabel("2 of 6 players")).toBeVisible();

  await test.step("only the host sees Kick, and never on their own row", async () => {
    await expect(guest.page.getByRole("button", { name: /^Kick/ })).toHaveCount(
      0,
    );
    await expect(host.page.getByRole("button", { name: /^Kick/ })).toHaveCount(
      1,
    );
  });

  await test.step("the host picks a reason and confirms", async () => {
    await host.page.getByRole("button", { name: "Kick Kicked Pilot" }).click();
    const dialog = host.page.getByRole("dialog", {
      name: "Kick Kicked Pilot?",
    });
    await dialog.getByRole("button", { name: "Inactive" }).click();
    await dialog.getByRole("button", { name: "Kick player" }).click();
    await expect(dialog).toBeHidden();
    await expect(host.page.getByLabel("1 of 6 players")).toBeVisible();
  });

  await test.step("the kicked pilot sees the reason and goes back to the menu", async () => {
    await expect(
      guest.page.getByRole("heading", { name: "Removed from the room" }),
    ).toBeVisible();
    await expect(
      guest.page.getByText("You were inactive for too long."),
    ).toBeVisible();
    await guest.page.getByRole("button", { name: "Back to Menu" }).click();
    await expect(
      guest.page.getByRole("button", { name: "Join Battle" }),
    ).toBeVisible();
  });

  await test.step("the robot the pilot had is free for the host", async () => {
    await chooseRobotAndStartTile(host.page, 2);
  });

  for (const pilot of [host, guest]) await pilot.context.close();
});

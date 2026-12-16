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

test("the host kicks pilots mid-race: the race goes on with the rest and stops when only the host is left", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Race Host");
  const first = await signedInPilot(browser, "First Pilot");
  const second = await signedInPilot(browser, "Second Pilot");

  const roomCode = await hostBattleRoom(host, 3);
  await joinBattleRoom(first, roomCode);
  await joinBattleRoom(second, roomCode);
  await chooseRobotAndStartTile(host.page, 1);
  await chooseRobotAndStartTile(first.page, 2);
  await chooseRobotAndStartTile(second.page, 3);

  await test.step("the host starts the battle with three pilots", async () => {
    await expect(host.page.getByText("Ready", { exact: true })).toHaveCount(3);
    await host.page.getByRole("button", { name: "Start Battle" }).click();
    for (const pilot of [host, first, second]) {
      await expect(pilot.page).toHaveURL(/\/game$/);
      await expect(
        pilot.page.getByRole("banner").getByText("Round 1"),
      ).toBeVisible();
    }
    await expect(first.page.getByRole("button", { name: /^Kick/ })).toHaveCount(
      0,
    );
  });

  await test.step("kicking one pilot leaves the other two racing", async () => {
    const standings = host.page.getByRole("complementary", {
      name: "Race standings",
    });
    await standings.getByRole("button", { name: "Kick First Pilot" }).click();
    await host.page
      .getByRole("dialog", { name: "Kick First Pilot?" })
      .getByRole("button", { name: "Kick player" })
      .click();

    await expect(
      first.page.getByRole("heading", { name: "Removed from the room" }),
    ).toBeVisible();
    await expect(
      first.page.getByText("The host did not give a reason."),
    ).toBeVisible();
    await expect(
      host.page.getByRole("img", { name: "Robot Player 2" }),
    ).toHaveCount(0);
    await expect(
      second.page.getByRole("img", { name: "Robot Player 2" }),
    ).toHaveCount(0);
    await expect(
      host.page.getByRole("dialog", { name: "Battle stopped" }),
    ).toHaveCount(0);
    await expect(
      second.page.getByRole("banner").getByText("Round 1"),
    ).toBeVisible();
  });

  await test.step("kicking the last other pilot stops the battle", async () => {
    const standings = host.page.getByRole("complementary", {
      name: "Race standings",
    });
    await standings.getByRole("button", { name: "Kick Second Pilot" }).click();
    const dialog = host.page.getByRole("dialog", {
      name: "Kick Second Pilot?",
    });
    await dialog.getByRole("button", { name: "Other" }).click();
    await dialog.getByRole("button", { name: "Kick player" }).click();

    await expect(
      second.page.getByText("The host had another reason."),
    ).toBeVisible();
    const stopped = host.page.getByRole("dialog", { name: "Battle stopped" });
    await expect(stopped).toBeVisible();
    await stopped.getByRole("button", { name: "Back to Menu" }).click();
    await expect(
      host.page.getByRole("button", { name: "Host Battle" }),
    ).toBeVisible();
  });

  for (const pilot of [host, first, second]) await pilot.context.close();
});

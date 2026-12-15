import { expect, test } from "@playwright/test";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("pilots name their robots in the lobby and see the names in the game", async ({
  browser,
}) => {
  const host = await signedInPilot(browser, "Name Host");
  const guest = await signedInPilot(browser, "Name Guest");

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);

  await test.step("robots start with rulebook names and are named after picking a robot", async () => {
    await expect(
      host.page.getByRole("listitem").filter({ hasText: "Name Guest" }),
    ).toContainText("Hulk x90");
    await expect(
      guest.page.getByText("Pick a robot, then give it a name."),
    ).toBeVisible();
    await expect(
      guest.page.getByRole("textbox", { name: "Robot name" }),
    ).toBeHidden();
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
  });

  await test.step("the host renames their robot and the guest sees it", async () => {
    await host.page
      .getByRole("textbox", { name: "Robot name" })
      .fill("Smash Bot");
    await host.page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(host.page.getByTestId("robot-nameplate")).toContainText(
      "Smash Bot",
    );
    await expect(
      guest.page.getByRole("listitem").filter({ hasText: "Name Host" }),
    ).toContainText("Smash Bot");
  });

  await test.step("taken and invalid names are refused with a reason", async () => {
    const input = guest.page.getByRole("textbox", { name: "Robot name" });
    await input.fill("smash bot");
    await expect(
      guest.page.getByText(
        "Another robot in this room is already called smash bot.",
      ),
    ).toBeVisible();
    await expect(
      guest.page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await input.fill("   ");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(guest.page.getByRole("alert")).toHaveText(
      "Robot name must be 1 to 20 characters.",
    );
    await input.fill("Rusty");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      host.page.getByRole("listitem").filter({ hasText: "Name Guest" }),
    ).toContainText("Rusty");
  });

  await test.step("the shared name pool never offers both pilots the same name", async () => {
    const hostInput = host.page.getByRole("textbox", { name: "Robot name" });
    const guestInput = guest.page.getByRole("textbox", { name: "Robot name" });
    await guest.page.getByRole("button", { name: "Random name" }).click();
    await expect(guestInput).not.toHaveValue("Rusty");
    const offeredToGuest = await guestInput.inputValue();
    for (let i = 0; i < 5; i++) {
      // Wait for each suggestion to arrive, so every one is checked and none lands after the next step.
      const previous = await hostInput.inputValue();
      await host.page.getByRole("button", { name: "Random name" }).click();
      await expect(hostInput).not.toHaveValue(previous);
      expect((await hostInput.inputValue()).toLowerCase()).not.toBe(
        offeredToGuest.toLowerCase(),
      );
    }
    // The host sees the guest's offered name as taken straight away, over the WebSocket.
    await hostInput.fill(offeredToGuest);
    await expect(
      host.page.getByText(
        `Another robot in this room is already called ${offeredToGuest}.`,
      ),
    ).toBeVisible();
    await expect(
      host.page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
  });

  await test.step("the race positions show each pilot with their robot", async () => {
    await startBattle(host, guest);
    const positions = host.page.getByRole("region", { name: "Race positions" });
    await expect(
      positions.getByRole("button", { name: /^Smash Bot \(Name Host\)/ }),
    ).toBeVisible();
    await expect(
      positions.getByRole("button", { name: /^Rusty \(Name Guest\)/ }),
    ).toBeVisible();
  });

  for (const pilot of [host, guest]) await pilot.context.close();
});

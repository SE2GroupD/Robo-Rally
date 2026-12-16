import { expect, test } from "@playwright/test";
import { programAndLockIn, roundStatus } from "../support/game";
import { signedInPilot } from "../support/pilots";

test("a solo training run deals a hand and resolves a round", async ({
  browser,
}) => {
  const pilot = await signedInPilot(browser, "Trainee");

  await pilot.page.getByRole("button", { name: "Start Training Run" }).click();

  await expect(pilot.page).toHaveURL(/\/game$/);
  await expect(roundStatus(pilot.page).getByText("Round 1")).toBeVisible();
  await expect(
    pilot.page.getByLabel("Game map").getByAltText(/Robot Player/),
  ).toBeVisible();

  await programAndLockIn(pilot.page);

  await expect(roundStatus(pilot.page).getByText("Round 2")).toBeVisible({
    timeout: 45_000,
  });
  await pilot.context.close();
});

test("joining with a room code that does not exist shows an error", async ({
  browser,
}) => {
  const pilot = await signedInPilot(browser, "Lost Pilot");

  await pilot.page.getByRole("button", { name: "Join Battle" }).click();
  await pilot.page.getByLabel("Room code").fill("ZZZZZZ");
  await pilot.page.getByRole("button", { name: "Join Private Room" }).click();

  await expect(pilot.page.getByRole("alert")).toBeVisible();
  await expect(
    pilot.page.getByRole("button", { name: "Try Again" }),
  ).toBeVisible();
  await pilot.context.close();
});

test("leaving as host closes the room for the guest", async ({ browser }) => {
  const host = await signedInPilot(browser, "Leaving Host");
  const guest = await signedInPilot(browser, "Stranded Guest");

  await host.page.getByRole("button", { name: "Host Battle" }).click();
  const roomCode = (await host.page
    .getByText(/^[A-HJ-NP-Z2-9]{6}$/)
    .textContent())!.trim();
  await guest.page.getByRole("button", { name: "Join Battle" }).click();
  await guest.page.getByLabel("Room code").fill(roomCode);
  await guest.page.getByRole("button", { name: "Join Private Room" }).click();
  await expect(
    guest.page.getByText("Please choose a robot and a start tile."),
  ).toBeVisible();

  await host.page.getByRole("button", { name: "Leave Room" }).click();
  await expect(
    host.page.getByRole("heading", { name: "Main Menu" }),
  ).toBeVisible();

  // The guest's lobby notices on its next refresh.
  await expect(
    guest.page.getByRole("heading", { name: "Room unavailable" }),
  ).toBeVisible();
  await host.context.close();
  await guest.context.close();
});

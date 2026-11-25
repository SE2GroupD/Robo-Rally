import { expect, test } from "@playwright/test";
import { PLAIN_CARD, programAndLockIn, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import type { BoardState } from "../support/planner";
import { signedInPilot } from "../support/pilots";

const TURN_LEFT = {
  NORTH: "WEST",
  WEST: "SOUTH",
  SOUTH: "EAST",
  EAST: "NORTH",
} as const;
const ACTIONS = [
  "Move 1",
  "Move 2",
  "Move 3",
  "Back Up",
  "Turn Left",
  "Turn Right",
  "U-Turn",
];

type ReplayState = BoardState & {
  lastResolution: {
    steps: {
      phases: {
        robots: { playerId: string; card: string | null; direction: string }[];
      }[];
    }[];
  } | null;
};

test("the round stops at a Sandbox Routine until its pilot picks an action", async ({
  browser,
}) => {
  test.setTimeout(4 * 60_000);
  const host = await signedInPilot(browser, "Sandbox Host");
  const guest = await signedInPilot(browser, "Patient Guest");
  const server: { state: ReplayState | null } = { state: null };
  host.page.on("response", async (response) => {
    if (!response.ok() || !new URL(response.url()).pathname.endsWith("/state"))
      return;
    // The game keeps polling, so a reply can still arrive while the test closes the page; it is no longer needed.
    server.state = await response.json().catch(() => server.state);
  });

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);
  await chooseRobotAndStartTile(host.page, 1);
  await chooseRobotAndStartTile(guest.page, 2);
  await startBattle(host, guest);

  const hand = host.page.getByRole("list", { name: "Programming Hand" });
  const controls = host.page.getByRole("contentinfo", {
    name: "Programming controls",
  });
  const sandbox = hand.getByRole("button", { name: "Sandbox Routine" });

  // The deck holds one Sandbox Routine among 22 cards, so it is dealt within three rounds.
  let round = 1;
  for (; round <= 3; round++) {
    await expect(
      roundStatus(host.page).getByText(`Round ${round}`),
    ).toBeVisible({ timeout: 60_000 });
    await expect(roundStatus(host.page).getByText("Your turn")).toBeVisible({
      timeout: 60_000,
    });
    await expect(hand.getByRole("button")).toHaveCount(9);
    if ((await sandbox.count()) > 0) break;
    await programAndLockIn(host.page);
    await programAndLockIn(guest.page);
  }
  expect(
    round,
    "a Sandbox Routine should be dealt within three rounds",
  ).toBeLessThanOrEqual(3);

  await test.step("the host puts the Sandbox Routine in the first register", async () => {
    await sandbox.click();
    for (let picked = 2; picked <= 5; picked++) {
      await hand.locator(PLAIN_CARD).first().click();
      await expect(controls.getByText(`${picked} / 5`)).toBeVisible();
    }
    await controls.getByRole("button", { name: "Ready", exact: true }).click();
    await programAndLockIn(guest.page);
  });

  const facing = server.state!.robots.find(
    (robot) => robot.playerId === host.id,
  )!.direction;

  await test.step("only the host is offered the seven actions, and the guest sees who the round waits on", async () => {
    const choice = host.page.getByRole("dialog", {
      name: "Choose your action",
    });
    await expect(choice).toBeVisible({ timeout: 30_000 });
    await expect(choice.getByRole("button")).toHaveText(ACTIONS);
    await expect(
      roundStatus(guest.page).getByText("to pick an action"),
    ).toBeVisible();
    await expect(
      roundStatus(guest.page).getByText("Sandbox Host"),
    ).toBeVisible();
    await expect(guest.page.getByRole("dialog")).toHaveCount(0);
  });

  await test.step("picking Turn Left lets the round finish with the robot turned left", async () => {
    await host.page
      .getByRole("dialog")
      .getByRole("button", { name: "Turn Left" })
      .click();

    await expect(host.page.getByRole("dialog")).toHaveCount(0);
    await expect(
      roundStatus(host.page).getByText(`Round ${round + 1}`),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      roundStatus(guest.page).getByText(`Round ${round + 1}`),
    ).toBeVisible({ timeout: 60_000 });
    const firstCard =
      server.state!.lastResolution!.steps[0].phases[0].robots.find(
        (robot) => robot.playerId === host.id,
      )!;
    expect(firstCard).toMatchObject({
      card: "SANDBOX_ROUTINE",
      direction: TURN_LEFT[facing],
    });
  });

  await host.context.close();
  await guest.context.close();
});

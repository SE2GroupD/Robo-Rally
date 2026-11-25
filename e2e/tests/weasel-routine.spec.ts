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

const TURN_RIGHT = {
  NORTH: "EAST",
  EAST: "SOUTH",
  SOUTH: "WEST",
  WEST: "NORTH",
} as const;

type ReplayState = BoardState & {
  lastResolution: {
    steps: {
      phases: {
        robots: { playerId: string; card: string | null; direction: string }[];
      }[];
    }[];
  } | null;
};

test("the round stops at a Weasel Routine until its pilot picks a turn", async ({
  browser,
}) => {
  test.setTimeout(4 * 60_000);
  const host = await signedInPilot(browser, "Weasel Host");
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
  const weasel = hand.getByRole("button", { name: "Weasel Routine" });

  // The deck holds one Weasel Routine among 22 cards, so it is dealt within three rounds.
  let round = 1;
  for (; round <= 3; round++) {
    await expect(
      roundStatus(host.page).getByText(`Round ${round}`),
    ).toBeVisible({ timeout: 60_000 });
    await expect(roundStatus(host.page).getByText("Your turn")).toBeVisible({
      timeout: 60_000,
    });
    await expect(hand.getByRole("button")).toHaveCount(9);
    if ((await weasel.count()) > 0) break;
    await programAndLockIn(host.page);
    await programAndLockIn(guest.page);
  }
  expect(
    round,
    "a Weasel Routine should be dealt within three rounds",
  ).toBeLessThanOrEqual(3);

  await test.step("the host puts the Weasel Routine in the first register", async () => {
    await weasel.click();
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

  await test.step("only the host is asked, and the guest sees who the round waits on", async () => {
    await expect(
      host.page.getByRole("dialog", { name: "Choose your turn" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      roundStatus(guest.page).getByText("to pick a turn"),
    ).toBeVisible();
    await expect(
      roundStatus(guest.page).getByText("Weasel Host"),
    ).toBeVisible();
    await expect(guest.page.getByRole("dialog")).toHaveCount(0);
  });

  await test.step("picking Turn Right lets the round finish with the robot turned right", async () => {
    await host.page
      .getByRole("dialog")
      .getByRole("button", { name: "Turn Right" })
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
      card: "WEASEL_ROUTINE",
      direction: TURN_RIGHT[facing],
    });
  });

  await host.context.close();
  await guest.context.close();
});

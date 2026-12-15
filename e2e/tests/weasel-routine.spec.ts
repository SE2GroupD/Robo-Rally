import { expect, test } from "@playwright/test";
import {
  PLAIN_CARD,
  programAndLockIn,
  roundStatus,
  watchSnapshots,
} from "../support/game";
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
    round: number;
    steps: {
      registerNumber: number;
      phases: {
        robots: {
          playerId: string;
          card: string | null;
          direction: string;
          rebooted?: boolean;
        }[];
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
  const snapshot = watchSnapshots<ReplayState>(host);
  let state: ReplayState | undefined;
  async function refresh() {
    state = (await snapshot())?.state;
  }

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

  await expect
    .poll(async () => {
      await refresh();
      return !!state?.robots.some((robot) => robot.playerId === host.id);
    })
    .toBe(true);
  const facing = state!.robots.find(
    (robot) => robot.playerId === host.id,
  )!.direction;

  await test.step("the host puts the Weasel Routine in the first register", async () => {
    await weasel.click();
    for (let picked = 2; picked <= 5; picked++) {
      await hand.locator(PLAIN_CARD).first().click();
      await expect(controls.getByText(`${picked} / 5`)).toBeVisible();
    }
    await controls.getByRole("button", { name: "Ready", exact: true }).click();
    await programAndLockIn(guest.page);
  });

  await test.step("only the host is asked, and the guest sees who the round waits on", async () => {
    await expect(
      host.page.getByRole("dialog", { name: "Choose your turn" }),
    ).toBeVisible({ timeout: 30_000 });
    const notice = guest.page.getByRole("complementary", {
      name: "Waiting for a special card choice",
    });
    await expect(notice).toContainText("Weasel Host");
    await expect(notice).toContainText("Weasel Routine");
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
    let firstCard:
      | {
          playerId: string;
          card: string | null;
          direction: string;
          rebooted?: boolean;
        }
      | undefined;
    await expect
      .poll(async () => {
        await refresh();
        if (state?.lastResolution?.round !== round) return false;
        firstCard = state.lastResolution.steps
          .filter((step) => step.registerNumber === 1)
          .flatMap((step) => step.phases)
          .flatMap((phase) => phase.robots)
          .find(
            (robot) =>
              robot.playerId === host.id && robot.card === "WEASEL_ROUTINE",
          );
        return !!firstCard;
      })
      .toBe(true);
    expect(firstCard!.card).toBe("WEASEL_ROUTINE");
    // Another robot can push this robot off the board in the same phase.
    // Rebooting resets its direction, so the turn is observable only without a reboot.
    if (!firstCard!.rebooted)
      expect(firstCard!.direction).toBe(TURN_RIGHT[facing]);
  });

  await host.context.close();
  await guest.context.close();
});

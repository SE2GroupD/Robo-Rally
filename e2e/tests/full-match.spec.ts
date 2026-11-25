import { expect, test, type Page } from "@playwright/test";
import { programAndLockIn, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { planProgram, type BoardState } from "../support/planner";
import { signedInPilot } from "../support/pilots";

const MAX_ROUNDS = 30;

/** Keeps the latest board state and hand the app itself fetched from the server. */
function watchServer(page: Page) {
  const seen: { state: BoardState | null; hand: string[] | null } = {
    state: null,
    hand: null,
  };
  page.on("response", async (response) => {
    if (!response.ok()) return;
    const path = new URL(response.url()).pathname;
    try {
      if (path.endsWith("/state")) seen.state = await response.json();
      if (path.endsWith("/hand")) seen.hand = (await response.json()).cards;
    } catch {
      // The game keeps polling, so a reply can still arrive while the test closes the page; it is no longer needed.
    }
  });
  return seen;
}

test("two pilots race until one reaches every checkpoint and wins", async ({
  browser,
}) => {
  test.setTimeout(10 * 60_000);
  const host = await signedInPilot(browser, "Planner Host");
  const guest = await signedInPilot(browser, "Casual Guest");
  const server = watchServer(host.page);

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);
  await chooseRobotAndStartTile(host.page, 1);
  await expect(
    guest.page.getByRole("button", { name: "Robot 1" }),
  ).toBeDisabled();
  await chooseRobotAndStartTile(guest.page, 2);
  await startBattle(host, guest);

  const hand = host.page.getByRole("list", { name: "Programming Hand" });
  const controls = host.page.getByRole("contentinfo", {
    name: "Programming controls",
  });

  for (let round = 1; !server.state?.winner; round++) {
    expect(
      round,
      "the host should win within a reasonable number of rounds",
    ).toBeLessThanOrEqual(MAX_ROUNDS);

    await test.step(`round ${round}`, async () => {
      // Wait for this round's hand, after any replay of the previous round.
      await expect(
        roundStatus(host.page).getByText(`Round ${round}`),
      ).toBeVisible({ timeout: 60_000 });
      await expect(roundStatus(host.page).getByText("Your turn")).toBeVisible({
        timeout: 60_000,
      });
      await expect(hand.getByRole("button")).toHaveCount(9);
      await expect
        .poll(() => server.state?.round === round && server.hand?.length === 9)
        .toBe(true);

      // The host plays the best program it can find from the dealt hand...
      for (const index of planProgram(server.state!, host.id, server.hand!)) {
        await host.page
          .getByRole("listitem", { name: `Hand slot ${index + 1}` })
          .getByRole("button")
          .click();
      }
      server.hand = null;
      await controls
        .getByRole("button", { name: "Ready", exact: true })
        .click();
      await expect(controls.getByText("Program locked in")).toBeVisible();

      // ...while the guest just plays the first five cards.
      await programAndLockIn(guest.page);
      await expect
        .poll(
          () => server.state!.round > round || Boolean(server.state!.winner),
          { timeout: 30_000 },
        )
        .toBe(true);
    });
  }

  await test.step("both pilots see the final results", async () => {
    expect(server.state!.winner!.playerId).toBe(host.id);
    test
      .info()
      .annotations.push({
        type: "rounds played",
        description: String(server.state!.round),
      });
    await expect(
      host.page.getByRole("heading", { name: "You won!" }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      guest.page.getByRole("heading", { name: "Planner Host wins!" }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      host.page.getByRole("region", { name: "1st place" }),
    ).toContainText("Planner Host");
    // The finished match accepts no more programs.
    await expect(
      controls.getByRole("button", { name: "Match complete" }),
    ).toBeDisabled();
  });

  await host.context.close();
  await guest.context.close();
});

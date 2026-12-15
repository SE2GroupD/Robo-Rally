import { expect, test, type Page } from "@playwright/test";
import { PLAIN_CARD, roundStatus } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test.use({ actionTimeout: 15_000 });

async function programRound(page: Page, avoidFirst?: string) {
  const hand = page.getByRole("list", { name: "Programming Hand" });
  await expect(hand.getByRole("button")).toHaveCount(9);
  const controls = page.getByRole("contentinfo", {
    name: "Programming controls",
  });
  const first = hand.locator(PLAIN_CARD + ':not([aria-label="Again"])');
  const different = first.and(
    page.locator(`button:not([aria-label="${avoidFirst}"])`),
  );
  const card =
    avoidFirst && (await different.count()) ? different.first() : first.first();
  const label = await card.getAttribute("aria-label");
  for (let i = 1; i <= 5; i++) {
    await (i === 1 ? card : hand.locator(PLAIN_CARD).first()).click();
    await expect(controls.getByText(`${i} / 5`)).toBeVisible();
  }
  await controls.getByRole("button", { name: "Ready", exact: true }).click();
  return label!;
}

test("training replay restores the live register panel below standings", async ({
  browser,
}, testInfo) => {
  test.setTimeout(150_000);
  const pilot = await signedInPilot(browser, "Replay Pilot");
  const { page } = pilot;
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const panel = page.getByRole("region", { name: "Revealed registers" });
  const slider = page.getByRole("slider", { name: /Replay position/ });

  await button("Start Training Run").click();
  await programRound(page);

  const appearance = () =>
    panel.evaluate((element) => {
      const { x, width, bottom } = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x,
        width,
        bottomGap:
          element.closest("aside")!.getBoundingClientRect().bottom - bottom,
        classes: element.className,
        overflow: style.overflow,
        border: style.borderTop,
        cards: Array.from(element.querySelectorAll("button"), (card) => ({
          label: card.getAttribute("aria-label"),
          disabled: card.disabled,
          classes: card.className,
          height: card.offsetHeight,
          width: card.offsetWidth,
        })),
      };
    });

  await expect(panel.getByText("R5")).toBeVisible({ timeout: 60_000 });
  const live = await appearance();
  await page.screenshot({ path: testInfo.outputPath("live.png") });
  await expect(roundStatus(page).getByText("Round 2")).toBeVisible({
    timeout: 45_000,
  });
  await button("Leave Room").click();
  await button("Watch replay").click();
  await button("Pause replay").click();
  await slider.press("End");
  await expect(panel.getByText("R5")).toBeVisible();
  await expect(
    page
      .getByLabel("Race standings")
      .getByRole("region", { name: "Revealed registers" }),
  ).toBeVisible();
  expect(await appearance()).toEqual(live);
  await page.screenshot({ path: testInfo.outputPath("replay.png") });
  await slider.press("Home");
  await expect(panel).toHaveCount(0);
  await button("Next replay step").click();
  await expect(panel.getByText("R1")).toBeVisible();
  await expect(panel.getByText("R2")).toHaveCount(0);
  await button("Exit replay").click();
  await button("Match History").click();
  await button("Watch Replay").first().click();
  await button("Pause replay").click();
  await slider.press("End");
  await expect(panel.getByText("R5")).toBeVisible();
  expect((await appearance()).cards.map((card) => card.label)).toEqual(
    live.cards.map((card) => card.label),
  );
  await page.screenshot({ path: testInfo.outputPath("saved.png") });
  await pilot.context.close();
});

test("multiplayer replay keeps each pilot's first card with its owner", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const host = await signedInPilot(browser, "Replay Host");
  const guest = await signedInPilot(browser, "Replay Guest");
  const code = await hostBattleRoom(host, 2);
  await guest.page.getByRole("button", { name: "Join Battle" }).click();
  await guest.page.getByLabel("Room code").fill(code);
  await guest.page.getByRole("button", { name: "Join Private Room" }).click();
  await expect(guest.page.getByText(code)).toBeVisible();
  await chooseRobotAndStartTile(host.page, 1);
  await chooseRobotAndStartTile(guest.page, 2);
  await startBattle(host, guest);
  const hostCard = await programRound(host.page);
  const guestCard = await programRound(guest.page, hostCard);
  const { page } = host;
  await expect(roundStatus(page).getByText("Round 2")).toBeVisible({
    timeout: 60_000,
  });
  await page.getByRole("button", { name: "Leave Room" }).click();
  await page.getByRole("button", { name: "Watch replay" }).click();
  await page.getByRole("button", { name: "Pause replay" }).click();
  await page.getByRole("slider", { name: /Replay position/ }).press("Home");
  await page.getByRole("button", { name: "Next replay step" }).click();
  const panel = page.getByRole("region", { name: "Revealed registers" });
  for (const [name, card] of [
    [host.name, hostCard],
    [guest.name, guestCard],
  ]) {
    const row = panel.getByRole("heading", { name }).locator("..");
    await expect(row.getByRole("button", { name: card })).toBeDisabled();
    await expect(row.getByText("R2")).toHaveCount(0);
  }
  await guest.context.close();
  await host.context.close();
});

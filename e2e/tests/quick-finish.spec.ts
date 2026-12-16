import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../playwright.config";
import { programAndLockIn, PLAIN_CARD, watchSnapshots } from "../support/game";
import { hostBattleRoom, joinBattleRoom, startBattle } from "../support/lobby";
import { signedInPilot } from "../support/pilots";

// A legal custom course, deliberately short so a real victory can happen quickly.
const course = {
  mapId: "quick-finish", name: "Quick Finish",
  boards: [
    { boardId: "start", kind: "start", x: 0, y: 0, rotation: 0, tiles: [
      { x: 0, y: 0, hasAntenna: true },
      { x: 2, y: 2, isSpawnPoint: true, conveyor: { direction: "EAST", isExpress: false } },
      { x: 2, y: 4, isSpawnPoint: true },
    ] },
    { boardId: "game", kind: "game", x: 3, y: 0, rotation: 0, tiles: [
      { x: 0, y: 2, checkpointNumber: 1 },
    ] },
  ],
};

test("two players finish a real race and see the winner", async ({ browser }) => {
  test.setTimeout(150_000);
  const prefer2d = (page: Page) => page.addInitScript(() => localStorage.setItem("roborally.mapView", "2d"));
  const host = await signedInPilot(browser, "Finish Host", prefer2d);
  const guest = await signedInPilot(browser, "Finish Guest", prefer2d);
  const snapshot = watchSnapshots<{ winner: { playerId: string } | null; round: number }>(host);
  try {
    const headers = { Authorization: `Bearer ${host.token}` };
    const upload = await host.context.request.post(`${API_URL}/custom-maps`, { headers, data: course });
    expect(upload.ok(), await upload.text()).toBe(true);
    const map = await upload.json();
    const created = host.page.waitForResponse(response => response.url().endsWith("/api/games") && response.request().method() === "POST");
    const code = await hostBattleRoom(host, 2);
    const { gameId } = await (await created).json();
    const selected = await host.context.request.post(`${API_URL}/games/${gameId}/map`, { headers, data: { mapId: map.mapId } });
    expect(selected.ok(), await selected.text()).toBe(true);
    await expect(host.page.getByText("Quick Finish", { exact: true }).first()).toBeVisible();
    await joinBattleRoom(guest, code);
    for (const [pilot, robot, tile] of [[host, 1, 1], [guest, 2, 2]] as const) {
      await pilot.page.getByRole("button", { name: `Robot ${robot}` }).click();
      await pilot.page.getByRole("button", { name: `Start ${tile} · Available` }).first().click();
    }
    await startBattle(host, guest);
    const controls = host.page.getByRole("contentinfo", { name: "Programming controls" });
    const hand = host.page.getByRole("list", { name: "Programming Hand" });
    await expect(hand.getByRole("button")).toHaveCount(9);
    // Move 1 lands on the checkpoint; a turn or power-up leaves the robot on
    // the conveyor, which moves it there in the same register's board phase.
    const winningCard = hand.locator('button[aria-label="Move 1"], button[aria-label="Turn Left"], button[aria-label="Turn Right"], button[aria-label="U-Turn"], button[aria-label="Power Up"]').first();
    await expect(winningCard).toBeVisible();
    await winningCard.click();
    for (let picked = 1; picked < 5; picked++) await hand.locator(PLAIN_CARD).first().click();
    await expect(controls.getByText("5 / 5")).toBeVisible();
    await programAndLockIn(guest.page);
    await controls.getByRole("button", { name: "Ready", exact: true }).click();
    await expect.poll(async () => (await snapshot())?.state.winner?.playerId, { timeout: 45_000 }).toBe(host.id);
    await expect(host.page.getByRole("heading", { name: "You won!" })).toBeVisible({ timeout: 45_000 });
    await expect(guest.page.getByRole("heading", { name: "Finish Host wins!" })).toBeVisible({ timeout: 45_000 });
  } finally {
    await Promise.all([host.context.close(), guest.context.close()]);
  }
});

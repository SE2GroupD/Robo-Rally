import { expect, test, type Page } from "@playwright/test";
import type { Pilot } from "./pilots";

/** Host opens a battle room, optionally with a player limit; returns the room code shown on screen. */
export async function hostBattleRoom(
  host: Pilot,
  maxPlayers?: number,
): Promise<string> {
  return test.step("host creates a battle room and gets a room code", async () => {
    await host.page.getByRole("button", { name: "Host Battle" }).click();
    // Hosting goes straight into the lobby, where the player limit is set.
    await expect(
      host.page.getByRole("heading", { name: "Room code" }),
    ).toBeVisible();
    if (maxPlayers) {
      await host.page
        .getByRole("button", { name: `${maxPlayers} players` })
        .click();
      await expect(
        host.page.getByLabel(`1 of ${maxPlayers} players`),
      ).toBeVisible();
    }
    return (await host.page
      .getByText(/^[A-HJ-NP-Z2-9]{6}$/)
      .textContent())!.trim();
  });
}

export async function joinBattleRoom(guest: Pilot, roomCode: string) {
  await test.step("guest joins with the room code", async () => {
    await guest.page.getByRole("button", { name: "Join Battle" }).click();
    await guest.page.getByLabel("Room code").fill(roomCode);
    await guest.page.getByRole("button", { name: "Join Private Room" }).click();
    await expect(guest.page.getByText(roomCode)).toBeVisible();
    await expect(
      guest.page.getByText("Please choose a robot and a start tile."),
    ).toBeVisible();
  });
}

/** Picks a robot and lets the app assign a free start tile. */
export async function chooseRobotAndStartTile(page: Page, robot: number) {
  await page.getByRole("button", { name: `Robot ${robot}` }).click();
  await expect(
    page.getByRole("button", { name: `Robot ${robot}` }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Pick a free tile" }).click();
  await expect(
    page.getByRole("button", { name: /Start \d+ · You/ }).first(),
  ).toBeVisible();
}

export async function startBattle(host: Pilot, guest: Pilot) {
  await test.step("host starts the battle and both pilots enter the game", async () => {
    // Start is enabled even before the guest's last selection reaches the host.
    await expect(
      host.page
        .getByRole("listitem")
        .filter({ hasText: guest.name })
        .getByText("Ready", { exact: true }),
    ).toBeVisible();
    const start = host.page.getByRole("button", { name: "Start Battle" });
    await expect(start).toBeEnabled();
    await start.click();
    for (const pilot of [host, guest]) {
      await expect(pilot.page).toHaveURL(/\/game$/);
      await expect(
        pilot.page.getByRole("banner").getByText("Round 1"),
      ).toBeVisible();
    }
  });
}

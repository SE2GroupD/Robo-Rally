import { expect, test } from "@playwright/test";
import { chooseRobotAndStartTile, hostBattleRoom, joinBattleRoom, startBattle } from "../support/lobby";
import { signedInPilot } from "../support/pilots";

test("only a player in the match can retrieve their private game snapshot", async ({ browser }) => {
  const host = await signedInPilot(browser, "Privacy Host");
  const guest = await signedInPilot(browser, "Privacy Guest");
  const outsider = await signedInPilot(browser, "Privacy Outsider");
  try {
    const code = await hostBattleRoom(host, 2);
    await joinBattleRoom(guest, code);
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
    const snapshotResponse = host.page.waitForResponse(response =>
      response.url().endsWith("/snapshot") && response.ok() && response.request().method() === "GET",
    );
    await startBattle(host, guest);
    const url = (await snapshotResponse).url();
    const own = await host.context.request.get(url, { headers: { Authorization: `Bearer ${host.token}` } });
    expect(own.ok()).toBe(true);
    expect((await own.json()).hand.cards).toHaveLength(9);
    const denied = await outsider.context.request.get(url, { headers: { Authorization: `Bearer ${outsider.token}` } });
    expect([403, 404]).toContain(denied.status());
  } finally {
    await Promise.all([host.context.close(), guest.context.close(), outsider.context.close()]);
  }
});

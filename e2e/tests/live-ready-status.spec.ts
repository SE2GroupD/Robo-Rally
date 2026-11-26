import { expect, test, type Page } from "@playwright/test";
import { programAndLockIn } from "../support/game";
import {
  chooseRobotAndStartTile,
  hostBattleRoom,
  joinBattleRoom,
  startBattle,
} from "../support/lobby";
import { signedInPilot, type Pilot } from "../support/pilots";

/** Records what a browser receives on its STOMP connection, which opens right after login. */
function recordSocketFrames(frames: string[]) {
  return (page: Page) =>
    page.on("websocket", (socket) => {
      if (socket.url().includes("/api/ws-roborally/")) {
        socket.on("framereceived", ({ payload }) =>
          frames.push(String(payload)),
        );
      }
    });
}

const readyEventFor = (frames: string[], pilot: Pilot) =>
  frames.find(
    (frame) =>
      frame.includes("/ready-status") &&
      frame.includes(pilot.id) &&
      frame.includes('\\"isReady\\":true'),
  );

test("each pilot is told over WebSocket when the other one locks in", async ({
  browser,
}) => {
  const hostFrames: string[] = [];
  const guestFrames: string[] = [];
  const host = await signedInPilot(
    browser,
    "Swift Host",
    recordSocketFrames(hostFrames),
  );
  const guest = await signedInPilot(
    browser,
    "Watching Guest",
    recordSocketFrames(guestFrames),
  );

  const roomCode = await hostBattleRoom(host, 2);
  await joinBattleRoom(guest, roomCode);
  await chooseRobotAndStartTile(host.page, 1);
  await expect(
    guest.page.getByRole("button", { name: "Robot 1" }),
  ).toBeDisabled();
  await chooseRobotAndStartTile(guest.page, 2);
  await startBattle(host, guest);

  await test.step("both pilots are connected before anyone is ready", async () => {
    for (const frames of [hostFrames, guestFrames]) {
      await expect
        .poll(() => frames.some((frame) => frame.includes("CONNECTED")))
        .toBe(true);
    }
  });

  await test.step("the host locks in and the guest is told live", async () => {
    await programAndLockIn(host.page);
    await expect.poll(() => readyEventFor(guestFrames, host)).toBeTruthy();
    await expect(
      guest.page
        .getByRole("complementary", { name: "Race standings" })
        .getByRole("button", { name: /^Hammer Bot \(Swift Host\), .*Ready$/ }),
    ).toBeVisible();
  });

  await test.step("the guest locks in and the host is told live", async () => {
    await programAndLockIn(guest.page);
    await expect.poll(() => readyEventFor(hostFrames, guest)).toBeTruthy();
  });

  await host.context.close();
  await guest.context.close();
});

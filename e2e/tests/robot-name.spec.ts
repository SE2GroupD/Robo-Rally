import { expect, test } from '@playwright/test';
import { chooseRobotAndStartTile, hostBattleRoom, joinBattleRoom, startBattle } from '../support/lobby';
import { signedInPilot } from '../support/pilots';

test('pilots name their robots in the lobby and see the names in the game', async ({ browser }) => {
  const host = await signedInPilot(browser, 'Name Host');
  const guest = await signedInPilot(browser, 'Name Guest');

  const roomCode = await hostBattleRoom(host);
  await joinBattleRoom(guest, roomCode);

  await test.step('robots start with rulebook names', async () => {
    await expect(host.page.getByText('Name Guest – Hulk x90')).toBeVisible();
    await expect(guest.page.getByRole('textbox', { name: 'Robot name' })).toHaveValue('Hulk x90');
  });

  await test.step('the host renames their robot and the guest sees it', async () => {
    await host.page.getByRole('textbox', { name: 'Robot name' }).fill('Smash Bot');
    await host.page.getByRole('button', { name: 'Save' }).click();
    await expect(guest.page.getByText('Name Host – Smash Bot')).toBeVisible();
  });

  await test.step('invalid and clashing names are rejected with a reason', async () => {
    const input = guest.page.getByRole('textbox', { name: 'Robot name' });
    await input.fill('   ');
    await guest.page.getByRole('button', { name: 'Save' }).click();
    await expect(guest.page.getByRole('alert')).toHaveText('Robot name must be 1 to 20 characters.');
    await input.fill('smash bot');
    await guest.page.getByRole('button', { name: 'Save' }).click();
    await expect(guest.page.getByRole('alert')).toHaveText('Another robot in this room already has that name.');
    await input.fill('Rusty');
    await guest.page.getByRole('button', { name: 'Save' }).click();
    await expect(host.page.getByText('Name Guest – Rusty')).toBeVisible();
  });

  await test.step('the race positions show each pilot with their robot', async () => {
    await chooseRobotAndStartTile(host.page, 1);
    await chooseRobotAndStartTile(guest.page, 2);
    await startBattle(host, guest);
    const positions = host.page.getByRole('region', { name: 'Race positions' });
    await expect(positions).toContainText('Name Host – Smash Bot');
    await expect(positions).toContainText('Name Guest – Rusty');
  });

  for (const pilot of [host, guest]) await pilot.context.close();
});

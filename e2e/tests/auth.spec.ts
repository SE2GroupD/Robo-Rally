import { expect, test } from "@playwright/test";
import { signedInPilot, signedOutPage } from "../support/pilots";

test.describe("Authentication guard", () => {
  test("a visitor without a session is sent to the login page", async ({
    browser,
  }) => {
    const page = await signedOutPage(browser);

    await page.goto("/main-menu");

    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Pilot Login" }),
    ).toBeVisible();
  });

  test("a signed-in pilot lands on the main menu with their name", async ({
    browser,
  }) => {
    const pilot = await signedInPilot(browser, "Ada");

    await expect(pilot.page).toHaveURL(/\/main-menu$/);
    await expect(pilot.page.getByText("Pilot Ada")).toBeVisible();
    for (const action of [
      "Start Training Run",
      "Public Rooms",
      "Host Battle",
      "Join Battle",
    ]) {
      await expect(
        pilot.page.getByRole("button", { name: action }),
      ).toBeVisible();
    }
  });
});

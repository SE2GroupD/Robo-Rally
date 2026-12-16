import {
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { AUTH_URL, NEON_AUTH_URL } from "../playwright.config";

export interface Pilot {
  id: string;
  name: string;
  token: string;
  context: BrowserContext;
  page: Page;
}

/**
 * Opens an isolated browser (own cookies/storage) signed in as a test player.
 * Only Neon Auth's session endpoint is faked: it hands the app a real EdDSA token
 * from the local auth server, which the real backend then verifies.
 */
export async function signedInPilot(
  browser: Browser,
  name: string,
  beforeLoad?: (page: Page) => void | Promise<void>,
): Promise<Pilot> {
  const id = `e2e-${name.toLowerCase().replace(/\W+/g, "-")}-${Date.now()}`;
  const token = await (
    await fetch(`${AUTH_URL}/token?sub=${encodeURIComponent(id)}`)
  ).text();
  const context = await browser.newContext();
  await fakeNeonAuth(context, { id, name, token });
  const page = await context.newPage();
  // Lets a test listen from the very first request, e.g. to the WebSocket opened right after login.
  await beforeLoad?.(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Main Menu" })).toBeVisible();
  return { id, name, token, context, page };
}

/** A browser with no session at all. */
export async function signedOutPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  await fakeNeonAuth(context, null);
  return context.newPage();
}

async function fakeNeonAuth(
  context: BrowserContext,
  user: { id: string; name: string; token: string } | null,
) {
  await context.route(`${NEON_AUTH_URL}/**`, async (route) => {
    const origin = route.request().headers()["origin"] ?? "*";
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Expose-Headers": "set-auth-jwt",
    };
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: cors });
    }
    if (
      !new URL(route.request().url()).pathname.endsWith("/get-session") ||
      !user
    ) {
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: "application/json",
        body: "null",
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 3_600_000).toISOString();
    return route.fulfill({
      status: 200,
      headers: { ...cors, "set-auth-jwt": user.token },
      contentType: "application/json",
      body: JSON.stringify({
        session: {
          id: `session-${user.id}`,
          userId: user.id,
          token: user.token,
          expiresAt,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
        user: {
          id: user.id,
          name: user.name,
          email: `${user.id}@e2e.test`,
          emailVerified: true,
          image: null,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      }),
    });
  });
}

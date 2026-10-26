# End-to-end tests

Browser tests that drive the real React app against the real Spring Boot backend with Playwright.

```bash
cd e2e
npm install
npx playwright install chromium   # first time only
npm test                          # headless
npm run test:headed               # watch the browsers
npm run report                    # open the HTML report (traces/videos on failure)
```

`npm test` starts everything it needs (see `playwright.config.ts`):

| Server   | Port | What it is |
| -------- | ---- | ---------- |
| auth     | 4010 | `support/auth-server.mjs`: an Ed25519 key that signs player tokens and serves them as a JWKS |
| backend  | 8081 | `./mvnw spring-boot:run` with an in-memory H2 database, trusting the JWKS above |
| frontend | 5174 | `npm run dev` (Vite), pointed at the backend above |

The only thing faked is the Neon Auth session lookup in the browser (`support/pilots.ts`): it hands the app a
real signed token, which the backend verifies with its production `SecurityConfig`. Each pilot gets its own
browser context, so two players can play against each other in one test.

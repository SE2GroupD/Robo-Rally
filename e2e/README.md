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

| Server   | Port | What it is                                                                                   |
| -------- | ---- | -------------------------------------------------------------------------------------------- |
| auth     | 4010 | `support/auth-server.mjs`: an Ed25519 key that signs player tokens and serves them as a JWKS |
| backend  | 8081 | `./mvnw spring-boot:run` with an in-memory H2 database, trusting the JWKS above              |
| frontend | 5174 | `npm run dev` (Vite), pointed at the backend above                                           |

The only thing faked is the Neon Auth session lookup in the browser (`support/pilots.ts`): it hands the app a
real signed token, which the backend verifies with its production `SecurityConfig`. Each pilot gets its own
browser context, so two players can play against each other in one test.

## Notable scenarios

- `quick-finish.spec.ts` uploads a short custom course and plays a real two-player match to the winner display. It covers the victory path on a deliberately simple board.

- `full-match.spec.ts` attempts a two-player race until someone wins, with a round and time limit. Its outcome depends on the dealt cards and the planner; it must not be reported as a successful complete race unless the run passes. The host picks each program with
  `support/planner.ts`, a small copy of the backend movement rules that tries every ordering of the dealt hand.
- `weasel-routine.spec.ts` plays rounds until the host is dealt the Weasel Routine, programs it, and checks
  that the round waits for the host's turn choice while the guest is told who it is waiting on. The other
  scenarios leave Weasel Routine out of their programs so their rounds never stop for a choice.
- `sandbox-routine.spec.ts` does the same for the Sandbox Routine: the host is offered all seven actions
  (Move 1/2/3, Back Up, Turn Left, Turn Right, U-Turn) and the guest is told the round waits for an action.
  The other scenarios leave it out of their programs too.
- `reconnect.spec.ts` exercises a player refreshing while a game is running. It does not cover recovery after a backend restart.
- `game-privacy.spec.ts` checks that an authenticated outsider cannot read a player’s private game snapshot.
- `board-view.spec.ts` checks that changing presentation mode does not change match state or another player’s view.

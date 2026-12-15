import { defineConfig, devices } from "@playwright/test";

// Ports chosen so the suite can run next to a normal dev setup (8080 / 5173).
const AUTH_PORT = 4010;
const BACKEND_PORT = 8081;
const FRONTEND_PORT = 5174;

export const AUTH_URL = `http://localhost:${AUTH_PORT}`;
export const API_URL = `http://localhost:${BACKEND_PORT}/api`;
export const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
// The frontend talks to Neon Auth here; the tests intercept these calls in the browser.
export const NEON_AUTH_URL = "http://localhost:4011/neon-auth";

export default defineConfig({
  testDir: "./tests",
  // Every test drives real servers that keep in-memory rooms, so keep runs predictable.
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: FRONTEND_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
  ],
  webServer: [
    {
      name: "auth",
      command: "node support/auth-server.mjs",
      url: `${AUTH_URL}/health`,
      env: { E2E_AUTH_PORT: String(AUTH_PORT) },
      reuseExistingServer: !process.env.CI,
    },
    {
      // The real Spring Boot backend, with the test classpath for the in-memory H2 database.
      name: "backend",
      command: `${process.platform === "win32" ? "mvnw.cmd" : "./mvnw"} -q spring-boot:run -Djacoco.skip=true -Dspring-boot.run.useTestClasspath=true`,
      cwd: "../backend",
      url: `${API_URL}`,
      timeout: 180_000,
      env: {
        SERVER_PORT: String(BACKEND_PORT),
        // Both databases (auth and game data) run in memory with H2.
        SPRING_DATASOURCE_AUTH_URL: "jdbc:h2:mem:e2e",
        AUTH_DB_USER: "sa",
        AUTH_DB_PASSWORD: "",
        SPRING_DATASOURCE_DRIVER_CLASS_NAME: "org.h2.Driver",
        SPRING_DATASOURCE_GAME_URL: "jdbc:h2:mem:e2e-game",
        // The game persistence unit expects its schema to exist before serving requests.
        SPRING_DATASOURCE_GAME_CONNECTIONINITSQL: [
          "custom-maps",
          "finished-public-rooms",
          "game-snapshot",
          "history",
          "profile",
        ]
          .map((name) => `RUNSCRIPT FROM 'classpath:db/schema-${name}.sql'`)
          .join("; "),
        GAME_DB_USER: "sa",
        GAME_DB_PASSWORD: "",
        SPRING_DATASOURCE_GAME_DRIVER_CLASS_NAME: "org.h2.Driver",
        SPRING_JWK_SET_URI: `${AUTH_URL}/jwks.json`,
        SPRING_JWT_ISSUER: "https://auth.e2e.test",
        APP_CORS_ALLOWED_ORIGINS: FRONTEND_URL,
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      // The real React app served by Vite, pointed at the backend above.
      name: "frontend",
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort`,
      cwd: "../frontend",
      url: FRONTEND_URL,
      timeout: 120_000,
      env: {
        VITE_API_BASE_URL: API_URL,
        VITE_NEON_AUTH_URL: NEON_AUTH_URL,
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
});

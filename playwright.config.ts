import { defineConfig, devices } from "@playwright/test";
import webpush from "web-push";
import { e2ePort, origin } from "./tests/e2e/origin";
// Throwaway keys per test run, so push registration can be exercised without real credentials.
const vapid = webpush.generateVAPIDKeys();
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: origin, trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: {
    command: `npm run setup && npm run start -- --port ${e2ePort}`,
    url: origin,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      DATABASE_PATH: "./work/e2e.sqlite",
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET:
        "test-only-secret-never-use-outside-isolated-tests-123456789",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      // Placeholder credentials: only make the "Entrar com Google" button render.
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-only-google-secret",
    },
  },
});

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.FOODFLOW_E2E_URL ?? "http://127.0.0.1:3197",
    launchOptions: { executablePath: process.env.FOODFLOW_CHROMIUM_PATH },
  },
});

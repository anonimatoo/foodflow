import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/remote",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "https://foodflow-pro-homologacao.csevolucao03.workers.dev",
    trace: "off",
    screenshot: "off",
    video: "off",
    launchOptions: { executablePath: process.env.FOODFLOW_CHROMIUM_PATH },
  },
});

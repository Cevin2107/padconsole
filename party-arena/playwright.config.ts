import { defineConfig } from "@playwright/test";
const port = process.env.ARENA_QA_PORT ?? "4310";
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 150000,
  workers: 1,
  use: {
    channel: process.env.ARENA_BROWSER || "chrome",
    headless: true,
    baseURL: url,
    launchOptions: {
      args: [
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
      ],
    },
  },
  webServer: {
    command: "npm run start",
    url,
    env: { PORT: port },
    reuseExistingServer: true,
  },
});

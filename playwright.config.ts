import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";

process.env.FRAME_TEST_DB ??= "frame_test_" + randomUUID().replaceAll("-", "");
if (!/^frame_test_[a-f0-9]{32}$/.test(process.env.FRAME_TEST_DB)) throw new Error("Use a dedicated FRAME Playwright database.");
process.env.MONGODB_TEST_URI ??= "mongodb://127.0.0.1:27017/?directConnection=true";
const port = 3198;
export default defineConfig({
  testDir: "./tests",
  timeout: 90000,
  expect: { timeout: 8000 },
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    actionTimeout: 12000,
    reducedMotion: "reduce",
    launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : undefined,
    trace: "retain-on-failure"
  },
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}/api/event`,
    timeout: 60000,
    env: { MONGODB_URI: process.env.MONGODB_TEST_URI, MONGODB_DB: process.env.FRAME_TEST_DB, FRAME_MONGODB_INIT: "seed", FRAME_DIST_DIR: ".next-test", FRAME_ORIGIN: `http://localhost:${port}`, FRAME_COOKIE_SECURE: "false" }
  }
});

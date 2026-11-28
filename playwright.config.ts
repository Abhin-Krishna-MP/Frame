import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.FRAME_TEST_DB ??= join(mkdtempSync(join(tmpdir(), "frame-tests-")), "frame.sqlite");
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
    env: { FRAME_DB_PATH: process.env.FRAME_TEST_DB, FRAME_DIST_DIR: ".next-test", FRAME_ORIGIN: `http://localhost:${port}`, FRAME_COOKIE_SECURE: "false" }
  }
});

import { defineConfig } from "@playwright/test";

// Test đầu cuối trên chain giả lập Hardhat. Cần chạy sẵn: node Hardhat, seed-local, miner-local (xem CHECKPOINTS.md).
// Các test chạy nối tiếp trên cùng một trạng thái chain, nên nên dựng lại chain (seed) trước mỗi lần chạy cả bộ.
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 240_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-report" }]],
  use: {
    baseURL: process.env.E2E_BASE || "http://localhost:3000",
    channel: "chrome", // dùng Chrome đã cài sẵn
    headless: true,
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});

import { defineConfig, devices } from "@playwright/test";

// The CI runner has no GPU, so Chromium draws WebGL in software (SwiftShader).
const swiftshader = { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000, // a 60 s run plus slow software-rendered startup and screenshots in CI
  use: { baseURL: "http://localhost:4173" },
  webServer: { command: "npx vite preview --port 4173 --strictPort", port: 4173, reuseExistingServer: !process.env.CI },
  projects: [
    { name: "phone", testMatch: "smoke.spec.ts", use: { ...devices["Pixel 7"], launchOptions: swiftshader } },
    // Fred's release gate: Android Chrome and iOS Safari engines.
    { name: "gate-chromium", testMatch: "gate.spec.ts", use: { ...devices["Pixel 7"], launchOptions: swiftshader } },
    { name: "gate-webkit", testMatch: "gate.spec.ts", use: { ...devices["iPhone 14"] } },
  ],
});

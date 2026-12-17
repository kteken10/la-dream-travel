import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL } from "./tests/e2e/env";

/**
 * Tests de bout en bout (docs/05-tests.md) : application construite et lancée sur une base dédiée,
 * simulateur de paiement et vols de démonstration. Ordinateur (1440 px) et mobile (390 px).
 *   npm run test:e2e
 */
export default defineConfig({
  testDir: "tests/e2e",
  // Les parcours partagent une base : exécution en série, dans un ordre stable.
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: ".tmp/playwright/results",
  reporter: [["list"], ["html", { open: "never", outputFolder: ".tmp/playwright/report" }]],
  use: {
    baseURL: E2E_BASE_URL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    // Sur mobile, seuls les parcours marqués @mobile (le parcours client) sont rejoués.
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }, grep: /@mobile/ },
  ],
  webServer: {
    command: "npx tsx tests/e2e/server.ts",
    url: E2E_BASE_URL,
    timeout: 600_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
  },
});

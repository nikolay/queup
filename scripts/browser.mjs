import { chromium } from "playwright";
import { resolve } from "node:path";

export async function openExtension(deviceScaleFactor = 1) {
  const path = resolve("extension");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + path, "--load-extension=" + path],
    colorScheme: "light",
    deviceScaleFactor,
    reducedMotion: "reduce",
    viewport: { width: 382, height: 600 }
  });
  try {
    await context.route(/^https?:/, route => route.abort());
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 10000 });
    const base = "chrome-extension://" + new URL(worker.url()).host;
    const popup = async (query = "") => {
      const page = await context.newPage();
      await page.goto(base + "/popup.html" + query);
      await page.locator("#play").waitFor({ timeout: 5000 });
      return page;
    };
    return { context, worker, popup };
  } catch (error) {
    await context.close();
    throw error;
  }
}

import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { openExtension } from "./browser.mjs";

const samples = [
  { id: "Bmountain01", title: "A Peaceful Mountain Escape", seconds: 754 },
  { id: "Coceanwave2", title: "Ocean Waves for Focus", seconds: 500 },
  { id: "Amodernarch", title: "Modern Architecture Around the World", seconds: 906 }
];

const { worker, popup, context } = await openExtension(2);
try {
  await worker.evaluate(videos => chrome.storage.local.set({ videos }), samples);
  const page = await popup();
  await page.locator("li").nth(2).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator("body").screenshot({ path: "site/assets/queue.png" });
  const art = await context.newPage();
  for (const [name, width, height, output] of [
    ["screenshot", 1280, 800, "store-assets/queup-screenshot-1280x800.png"],
    ["screenshot", 1200, 630, "site/assets/share.png"],
    ["small-promo-tile", 440, 280, "store-assets/queup-small-promo-tile-440x280.png"]
  ]) {
    await art.setViewportSize({ width, height });
    await art.goto(pathToFileURL(resolve("store-assets/" + name + ".html")).href);
    await art.evaluate(() => document.fonts.ready);
    const fits = await art.evaluate(() => document.body.scrollHeight <= innerHeight &&
      [...document.images].every(i => i.complete && i.naturalWidth > 0));
    if (!fits) throw new Error("Check artwork layout: " + output);
    const bitmap = PNG.sync.read(await art.screenshot({ scale: "css" }));
    writeFileSync(output, PNG.sync.write(bitmap, { colorType: 2 }));
    console.log("Rendered", output);
  }
} finally {
  await context.close();
}

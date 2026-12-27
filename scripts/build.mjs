import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const json = file => JSON.parse(readFileSync(file, "utf8"));
const manifest = json("extension/manifest.json");
assert.equal(manifest.version, json("package.json").version);
assert.equal(manifest.version, json("package-lock.json").version);
assert.equal(manifest.oauth2, undefined);
assert.equal(manifest.host_permissions, undefined);
assert.deepEqual(manifest.content_scripts.flatMap(script => script.matches), ["https://www.youtube.com/*"]);
assert.deepEqual(manifest.permissions.sort(), ["activeTab", "contextMenus", "sidePanel", "storage"]);
const fonts = "node_modules/@fontsource-variable/bricolage-grotesque";
const license = readFileSync(fonts + "/LICENSE", "utf8").replace(/[ \t]+$/gm, "");
for (const directory of ["extension/build", "site/assets"]) {
  copyFileSync(fonts + "/files/bricolage-grotesque-latin-wght-normal.woff2", directory + "/bricolage.woff2");
  writeFileSync(directory + "/bricolage-license.txt", license);
}

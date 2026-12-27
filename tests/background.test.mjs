import test from "node:test";
import assert from "node:assert/strict";

function area(values = {}) {
  return {
    values,
    async get(keys) {
      return structuredClone(Object.fromEntries([keys].flat().map(key => [key, values[key]])));
    },
    async set(entries) { Object.assign(values, structuredClone(entries)); },
    async remove(key) { delete values[key]; }
  };
}

// Run the built worker with isolated storage and no account or network APIs.
async function worker(name) {
  const event = () => ({ addListener(fn) { this.fire = fn; } });
  const runtime = { onMessage: event(), onInstalled: event(), onStartup: event() };
  const local = area(), session = area(), sync = area();
  globalThis.chrome = {
    storage: { local, session, sync, onChanged: event() },
    runtime, commands: { onCommand: event() },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    contextMenus: { removeAll() {}, create() {}, onClicked: event() }
  };
  await import("../extension/build/background.js?" + name);
  const send = request => new Promise(resolve => runtime.onMessage.fire(request, {}, resolve));
  return { local, session, sync, runtime, send };
}

test("1.x upgrade discards the old channel, session and playlist without importing them", async () => {
  const { local, session, runtime, send } = await worker("upgrade");
  await local.set({ queupState: { channel: "old", playlist: ["abcdefghijk"] } });
  await session.set({ queupSessionAuth: { connected: true } });
  runtime.onInstalled.fire({ reason: "update", previousVersion: "1.0.14" });
  const result = await send({ type: "read" });
  assert.deepEqual(result, { videos: [], settings: { sync: false, cleanup: false, upgraded: true } });
  assert.deepEqual(local.values, { settings: result.settings });
  assert.deepEqual(session.values, {});
});

test("a failed sync merge leaves both queues intact and the worker ready for new edits", async () => {
  const { local, sync, send } = await worker("size");
  const videos = Array.from({ length: 40 }, (_, i) => ({
    id: String(i).padStart(11, "0"), title: "v".repeat(180)
  }));
  const remote = [{ id: "abcdefghijk", title: "Remote" }];
  await local.set({ videos });
  await sync.set({ videos: remote });
  const result = await send({ type: "setting", name: "sync", value: true });
  assert.match(result.error, /too large/);
  assert.deepEqual(sync.values.videos, remote);
  assert.deepEqual(local.values.videos, videos);
  assert.equal((await send({ type: "read" })).settings.sync, false);
  assert.equal((await send({ type: "remove", id: videos[0].id })).videos.length, 39);
});

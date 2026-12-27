import test from "node:test";
import assert from "node:assert/strict";
import { apply, checkSyncSize, cleanVideo, duration, unique, videoId } from "../extension/build/queue.js";

const a = { id: "abcdefghijk", title: "First" };
const b = { id: "12345678901", title: "Second" };
test("only supported YouTube links become canonical video IDs", () => {
  for (const url of ["www.youtube.com/watch?list=abc&v=abcdefghijk&t=10", "youtube.com/shorts/abcdefghijk", "youtu.be/abcdefghijk", "m.youtube.com/live/abcdefghijk"]) {
    assert.equal(videoId("https://" + url), a.id);
  }
  for (const url of ["", "https://youtube.com.example.org/watch?v=abcdefghijk", "https://youtu.be/bad", "https://youtube.com/playlist?list=abcdefghijk"]) {
    assert.equal(videoId(url), null);
  }
});
test("move, remove, undo and re-add preserve order without duplicates", () => {
  const items = [a,b];
  assert.equal(apply(items, { type:"add", video:a }), items);
  const reordered = apply(items, { type:"move", id:b.id, to:0 });
  assert.deepEqual(reordered, [b,a]);
  const removed = apply(reordered, { type:"remove", id:b.id });
  assert.deepEqual(apply(removed, { type:"add", video:b, position:0 }), reordered);
  assert.deepEqual(items, [a,b]);
});
test("normalize metadata and reject malformed IDs", () => {
  assert.deepEqual(cleanVideo({ ...a, title:"  First  ", seconds: -1, extra:42 }), a);
  assert.throws(() => cleanVideo({ id:"bad" }));
  assert.equal(duration(65), "1:05");
  assert.equal(duration(3605), "1:00:05");
});
test("sync preserves local order and rejects large snapshots before writing", () => {
  assert.deepEqual(unique([a,b,a]), [a,b]);
  assert.throws(() => checkSyncSize(Array(100).fill({ ...a, title:"長".repeat(100) })), /too large/);
});

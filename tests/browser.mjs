import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { openExtension } from "../scripts/browser.mjs";

const { context, worker, popup } = await openExtension();
const errors = [];
context.on("page", page => page.on("pageerror", err => errors.push(err.message)));
context.setDefaultTimeout(6000);
const a = "abcdefghijk", b = "12345678901", c = "aaaaaaaaaaa";
const ids = () => worker.evaluate(async () => (await chrome.storage.local.get("videos")).videos?.map(v => v.id) ?? []);
const waitIds = async expected => {
  const until = Date.now() + 5000;
  while (Date.now() < until && String(await ids()) !== String(expected)) await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(await ids(), expected);
};
const capture = async (page,name) => {
  if (process.env.QUEUP_SHOTS) await page.screenshot({ path: process.env.QUEUP_SHOTS + "/" + name + ".png", fullPage:true });
};

try {
  const app = await popup();
  assert.ok(await app.locator("#empty").isVisible());
  await capture(app,"empty");
  const watch = await context.newPage();
  await watch.route("https://www.youtube.com/**", route => route.fulfill({
    contentType:"text/html",
    body:'<!doctype html><html><title>Example - YouTube</title><body><video id="preview"></video><ytd-watch-flexy video-id="' + a +
    '"><div id="movie_player"><video class="html5-main-video" muted></video></div><ytd-watch-metadata><h1>First video</h1><div id="top-level-buttons-computed"></div></ytd-watch-metadata></ytd-watch-flexy>' +
    '<ytd-compact-video-renderer><div id="dismissible"><a id="thumbnail" href="/watch?v=' + b + '">Thumbnail</a><div id="meta"><h3><a id="video-title">Second video</a></h3></div></div></ytd-compact-video-renderer>' +
    '<ytd-rich-item-renderer><yt-lockup-view-model><a href="/watch?v=' + c + '">Next</a><div class="yt-lockup-metadata-view-model__text-container"><h3><a>Third video</a></h3></div></yt-lockup-view-model></ytd-rich-item-renderer></body></html>'
  }));
  await watch.goto("https://www.youtube.com/watch?v=" + a);
  const toggle = watch.locator("ytd-watch-metadata button");
  await toggle.waitFor();
  await watch.waitForFunction(() => document.querySelectorAll(".qu-toggle:enabled").length === 3);
  assert.equal(await watch.locator("#meta .qu-toggle").count(), 1);
  const width = await toggle.evaluate(button=>button.offsetWidth);
  await toggle.click();
  await watch.waitForSelector("ytd-watch-metadata .qu-saved");
  assert.equal(await toggle.evaluate(button=>button.offsetWidth), width);
  await watch.locator("#thumbnail").evaluate(link => link.href = "/watch?v=aaaaaaaaaaa");
  await watch.waitForSelector("ytd-compact-video-renderer .qu-toggle[data-qu-id=aaaaaaaaaaa]");
  await watch.locator("#thumbnail").evaluate(link => link.href = "/watch?v=12345678901");
  await watch.waitForSelector("ytd-compact-video-renderer .qu-toggle[data-qu-id='12345678901']");
  await watch.locator(".qu-inline").first().click();
  await waitIds([a,b]);
  await watch.locator("#thumbnail").evaluate(link => link.remove());
  await watch.locator("ytd-compact-video-renderer .qu-toggle").waitFor({state:"detached"});
  await watch.evaluate(id => {
    history.pushState({}, "", "/watch?v=" + id);
    window.dispatchEvent(new Event("yt-navigate-finish"));
  }, c);
  await watch.waitForSelector("ytd-watch-metadata .qu-toggle:enabled:not(.qu-saved)[data-qu-id=aaaaaaaaaaa]");
  await watch.evaluate(id => {
    history.pushState({}, "", "/watch?v=" + id);
    window.dispatchEvent(new Event("yt-navigate-finish"));
  }, a);
  await watch.waitForSelector("ytd-watch-metadata .qu-saved:enabled");
  await app.locator("li").nth(1).waitFor();
  assert.deepEqual(await app.locator(".name").allTextContents(), ["First video","Second video"]);
  const side = await popup("?panel");
  await side.setViewportSize({width:300,height:520});
  assert.ok(await side.locator("#panel").isHidden());
  await side.locator(".drag").last().press("ArrowUp");
  await waitIds([b,a]);
  await app.locator("li").first().getByText("Second video").waitFor();
  await app.locator(".remove").first().click();
  await waitIds([a]);
  await app.locator("#undo").click();
  await waitIds([b,a]);
  await app.reload();
  await app.locator("li").nth(1).waitFor();
  await app.locator(".drag").first().dragTo(app.locator("li").last());
  await waitIds([a,b]);
  console.log("PASS: save, recommendations, persistence, keyboard and pointer order, remove, undo");

  // A tiny silent media fixture produces a genuine trusted 'ended' event.
  async function finish(selector) {
    await watch.locator(selector).evaluate(async video => {
      const bytes = new Uint8Array(844), view = new DataView(bytes.buffer);
      const word = (i,s) => bytes.set(new TextEncoder().encode(s), i);
      word(0,"RIFF"); view.setUint32(4,836,true); word(8,"WAVEfmt ");
      view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
      view.setUint32(24,8000,true); view.setUint32(28,8000,true);
      view.setUint16(32,1,true); view.setUint16(34,8,true); word(36,"data"); view.setUint32(40,800,true);
      bytes.fill(128,44);
      video.src=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));
      video.muted=true;
      const ended = new Promise(r=>video.onended=r);
      await video.play(); await ended; URL.revokeObjectURL(video.src);
    });
  }
  await finish(".html5-main-video");
  await app.locator("#settings").click();
  assert.equal(await app.locator("#cleanup").isChecked(),false);
  assert.equal(await app.locator("#sync").isChecked(),false);
  await app.locator("#cleanup").check();
  await app.getByText("Settings saved").waitFor();
  await finish("#preview");
  await watch.locator("#movie_player").evaluate(el=>el.classList.add("ad-showing"));
  await finish(".html5-main-video");
  await waitIds([a,b]);
  await watch.locator("#movie_player").evaluate(el=>el.classList.remove("ad-showing"));
  await finish(".html5-main-video");
  await waitIds([b]);
  console.log("PASS: opt-in completion, ad and unrelated preview ignored");

  await app.locator("#sync").check();
  await app.waitForFunction(async()=> (await chrome.storage.sync.get("videos")).videos?.[0].id === "12345678901");
  await app.locator("#sync").uncheck();
  await waitIds([b]);
  await app.locator("#done").click();
  await app.evaluate(async ([a,b,c]) => Promise.all([a,c,c,b].map(id=>chrome.runtime.sendMessage({type:"add",video:{id,title:"Sample " + id}}))),[a,b,c]);
  await waitIds([b,a,c]);
  await side.emulateMedia({colorScheme:"dark"});
  await side.locator("li").nth(2).waitFor();
  await capture(side,"panel-dark");
  console.log("PASS: Chrome storage switching and concurrent writes");

  await watch.bringToFront();
  const tabs = context.pages().length;
  await side.evaluate(() => document.querySelector("#play").click());
  await watch.waitForURL("https://www.youtube.com/watch?v=" + c);
  assert.equal(context.pages().length, tabs);
  await waitIds([b,a,c]);
  console.log("PASS: Play next advances in the current YouTube tab without removing anything");

  const site = await context.newPage();
  for (const file of ["index","privacy","terms"]) {
    await site.goto(pathToFileURL(resolve("site/" + file + ".html")).href);
    await site.evaluate(()=>document.fonts.ready);
    for (const width of [320,375,390,720,768,980,1024,1280,1440]) {
      await site.setViewportSize({width,height:850});
      if (file==="index" && [390,1280,768].includes(width)) await capture(site,"site-"+width);
      const problems = await site.evaluate(() => [...document.querySelectorAll("a, h1, h2, p, img, article")].filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.left < -1 || rect.right > innerWidth + 1 || (el instanceof HTMLImageElement && !el.naturalWidth);
      }).map(el=>el.outerHTML.slice(0,65)));
      assert.deepEqual(problems, [], file + " " + width);
      assert.equal(await site.evaluate(()=> document.documentElement.scrollWidth), width, file + " page width " + width);
    }
  }
  console.log("PASS: website, privacy and terms at nine widths");
  assert.deepEqual(errors, []);
} finally {
  await context.close();
}

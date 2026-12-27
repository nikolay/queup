import { apply, checkSyncSize, cleanVideo, unique, validId, videoId } from "./queue.js";
import type { Request, Settings, Snapshot, Video } from "./queue.js";

const local = chrome.storage.local;
const synced = chrome.storage.sync;
const defaults: Settings = { cleanup: false, sync: false, upgraded: false };
const menu = "save-video";
let pending = Promise.resolve();

function serial<T>(work: () => Promise<T>) {
  const next = pending.then(work);
  pending = next.then(() => {}, () => {});
  return next;
}

async function read(): Promise<Snapshot> {
  const state = await local.get(["videos", "settings"]) as Partial<Snapshot>;
  const settings: Settings = { ...defaults, ...state.settings };
  const source = settings.sync ? await synced.get("videos") as Partial<Snapshot> : state;
  return { videos: unique(source.videos ?? []), settings };
}

async function save(videos: Video[], sync: boolean) {
  if (sync) checkSyncSize(videos);
  await (sync ? synced : local).set({ videos });
}

async function change(request: Exclude<Request, { type: "panel" }>, fromPage = false): Promise<Snapshot> {
  const state = await read();
  const { settings, videos } = state;
  if (request.type === "read") return state;
  if (request.type === "setting") {
    const { name, value } = request;
    if (fromPage || !Object.hasOwn(defaults, name) || typeof value !== "boolean") throw new Error("Invalid preference.");
    if (name === "sync" && value !== settings.sync) {
      // Switch only after the destination accepted the entire queue.
      if (value) {
        const previous = await synced.get("videos") as Partial<Snapshot>;
        state.videos = unique([...videos, ...(previous.videos ?? [])]);
      }
      await save(state.videos, value);
    }
    settings[name] = value;
    await local.set({ settings });
    if (name === "sync" && value) await local.remove("videos");
    return state;
  }
  if (request.type === "finished" && !settings.cleanup) return state;
  if (!["add", "remove", "move", "finished"].includes(request.type)) {
    throw new Error("Unknown action.");
  }
  state.videos = apply(videos, request);
  if (videos !== state.videos) await save(state.videos, settings.sync);
  return state;
}

function report(error: unknown) {
  return String(error instanceof Error ? error.message : error);
}

chrome.runtime.onMessage.addListener((request: Request, sender, reply) => {
  const page = sender.url?.startsWith("https://www.youtube.com/") === true;
  if (request.type === "panel") {
    if (!page || sender.tab?.windowId == null) return false;
    // Opening the panel must happen in the original user gesture.
    chrome.sidePanel.open({ windowId: sender.tab.windowId })
      .then(() => reply({ ok: true }), () => reply({ error: "Open QueUp from the toolbar." }));
    return true;
  }
  if (page && !["add", "remove", "finished", "read"].includes(request.type)) return false;
  if (request.type === "finished" && (!page || videoId(sender.url) !== request.id)) return false;
  serial(() => change(request, page)).then(state => {
    reply(page ? { ids: state.videos.map(v => v.id), cleanup: state.settings.cleanup } : state);
  }, error => reply({ error: report(error) }));
  return true;
});

async function badge() {
  const { videos } = await read();
  await chrome.action.setBadgeBackgroundColor({ color: "#c90000" });
  await chrome.action.setBadgeText({ text: videos.length ? String(videos.length) : "" });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === "local" || area === "sync") && (changes.videos || changes.settings)) void serial(badge);
});
chrome.runtime.onStartup.addListener(() => { void serial(badge); });

chrome.runtime.onInstalled.addListener(details => {
  void serial(async () => {
    if (details.previousVersion?.startsWith("1.")) await local.set({ settings: { ...defaults, upgraded: true } });
    await local.remove("queupState");
    await chrome.storage.session.remove("queupSessionAuth");
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: menu, title: "Save to Que", contexts: ["link"],
      targetUrlPatterns: ["https://www.youtube.com/*", "https://youtube.com/*", "https://m.youtube.com/*", "https://youtu.be/*"]
    });
    await badge();
  });
});

async function saveFromTab(tab: chrome.tabs.Tab, href?: string) {
  try {
    const id = videoId(href ?? tab.url);
    if (!id) throw new Error("Choose a YouTube video link.");
    let video: Video = { id, title: href ? "" : (tab.title ?? "").replace(/ - YouTube$/, "") };
    if (tab.id != null) {
      const details = await chrome.tabs.sendMessage(tab.id, { type: "describe", id }).catch(() => null);
      if (details && validId(details.id) && details.id === id) video = cleanVideo(details);
    }
    await serial(() => change({ type: "add", video }));
    await serial(badge);
    if (tab.id != null) await chrome.tabs.sendMessage(tab.id, { type: "notice", text: "Saved to Que" }).catch(() => {});
  } catch (error) {
    if (tab.id != null) await chrome.tabs.sendMessage(tab.id, { type: "notice", text: report(error) }).catch(() => {});
    await chrome.action.setBadgeText({ text: "!" });
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === menu && tab && info.linkUrl) void saveFromTab(tab, info.linkUrl);
});
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === menu && tab) void saveFromTab(tab);
});

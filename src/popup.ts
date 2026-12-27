import { duration, videoId } from "./queue.js";
import type { Request, Settings, Snapshot, Video } from "./queue.js";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const panel = location.search === "?panel";
document.body.classList.toggle("panel", panel);
el("panel").hidden = panel;
let state: Snapshot;
let current: Video | undefined;
let revision = 0;
let timer = 0;
let dragging = "";

function feedback(text: string, undo?: () => void) {
  clearTimeout(timer);
  el("message").textContent = text;
  el("undo").hidden = !undo;
  el("undo").onclick = undo ?? null;
  if (text) timer = window.setTimeout(() => feedback(""), undo ? 10000 : 6000);
}

function error(reason: unknown) {
  feedback(reason instanceof Error ? reason.message : "Could not update Que. Try again.");
}

async function update(request: Request, success?: () => void) {
  const n = ++revision;
  try {
    const result = await chrome.runtime.sendMessage(request);
    if (!result || result.error) throw new Error(result?.error ?? "Reopen QueUp to try again.");
    if (n === revision) {
      state = result;
      render();
    }
    success?.();
  } catch (reason) {
    if (state) render();
    error(reason);
  }
}

async function play(video?: Video) {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  // A persistent side panel doesn't keep activeTab access after navigation.
  const page = active?.id == null ? null :
    await chrome.tabs.sendMessage(active.id, { type: "current" }).catch(() => null);
  if (!video && state.videos.length) {
    const index = state.videos.findIndex(item => item.id === (page?.id ?? videoId(active?.url)));
    video = state.videos[(index + 1) % state.videos.length];
  }
  const url = video ? "https://www.youtube.com/watch?v=" + video.id : "https://www.youtube.com/";
  if (active?.id != null && (page || active.url?.startsWith("https://www.youtube.com/"))) {
    await chrome.tabs.update(active.id, { url });
  } else {
    await chrome.tabs.create({ url });
  }
  if (!panel) window.close();
}

function move(id: string, to: number) {
  if (to < 0 || to >= state.videos.length) return;
  void update({ type: "move", id, to }, () => {
    feedback("Moved to position " + (to + 1));
    document.querySelector<HTMLButtonElement>('[data-id="' + id + '"] .drag')?.focus();
  });
}

function row(video: Video, index: number) {
  const item = el<HTMLTemplateElement>("row").content.firstElementChild!.cloneNode(true) as HTMLLIElement;
  item.dataset.id = video.id;
  const name = video.title || "Video " + video.id;
  const button = item.querySelector<HTMLButtonElement>(".video")!;
  button.title = "Play " + name;
  button.onclick = () => void play(video).catch(error);
  item.querySelector(".name")!.textContent = name;
  item.querySelector(".time")!.textContent = video.seconds ? duration(video.seconds) : "";
  // Local artwork, not remote thumbnails: opening QueUp sends no video IDs.
  const cover = [...video.id].reduce((hash, char) => (hash * 139 + char.charCodeAt(0)) >>> 0, 0) % 3;
  item.querySelector<HTMLElement>(".art")!.style.backgroundImage = "url(icons/cover-" + cover + ".svg)";
  const remove = item.querySelector<HTMLButtonElement>(".remove")!;
  remove.setAttribute("aria-label", "Remove " + name);
  remove.onclick = () => void update({ type: "remove", id: video.id }, () => {
    feedback("Removed from Que", () => void update({ type: "add", video, position: index }, () => feedback("Restored to Que")));
    el("undo").focus();
  });
  const handle = item.querySelector<HTMLButtonElement>(".drag")!;
  handle.setAttribute("aria-label", "Move " + name + " with up and down arrows");
  handle.onkeydown = event => {
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    move(video.id, index + (event.key === "ArrowUp" ? -1 : 1));
  };
  handle.ondragstart = event => {
    dragging = video.id;
    event.dataTransfer!.setData("text/plain", video.id);
    event.dataTransfer!.setDragImage(item, 12, 16);
  };
  handle.ondragend = () => { dragging = ""; };
  item.ondragover = event => {
    if (!dragging) return;
    event.preventDefault();
    item.classList.add("over");
  };
  item.ondragleave = () => item.classList.remove("over");
  item.ondrop = event => {
    event.preventDefault();
    item.classList.remove("over");
    if (dragging) move(dragging, index);
    dragging = "";
  };
  return item;
}

function render() {
  const { settings, videos } = state;
  const count = videos.length;
  const total = videos.reduce((sum, video) => sum + (video.seconds ?? 0), 0);
  el("count").textContent = count + (count === 1 ? " video" : " videos") +
    (count && videos.every(v => v.seconds) ? " · " + duration(total) : "");
  const list = el("videos");
  const focused = document.activeElement as HTMLElement | null;
  const id = focused?.closest("li")?.dataset.id;
  const target = focused?.className;
  list.replaceChildren(...videos.map(row));
  if (id && target) list.querySelector<HTMLButtonElement>('[data-id="' + id + '"] .' + target)?.focus();
  el("empty").hidden = !!count;
  el("play").hidden = false;
  el("play").querySelector("span")!.textContent = count ? "Play next" : "Browse YouTube";
  el("current").hidden = !current || videos.some(v => v.id === current?.id);
  el("upgrade").hidden = !settings.upgraded;
  for (const key of ["sync", "cleanup"] as const) el<HTMLInputElement>(key).checked = settings[key];
}

function preferences(open: boolean) {
  el("settings").setAttribute("aria-expanded", String(open));
  el("preferences").hidden = !open;
  el("queue").hidden = open;
  el(open ? "cleanup" : "settings").focus();
}

function setting(name: keyof Settings, value: boolean) {
  void update({ type: "setting", name, value }, () => feedback("Settings saved"));
}

el("settings").onclick = () => preferences(el("preferences").hidden);
el("done").onclick = () => preferences(false);
el("dismiss").onclick = () => setting("upgraded", false);
for (const name of ["cleanup", "sync"] as const) {
  const input = el<HTMLInputElement>(name);
  input.onchange = () => setting(name, input.checked);
}
el("panel").onclick = () => {
  void chrome.windows.getCurrent().then(win => chrome.sidePanel.open({ windowId: win.id! }))
    .then(() => window.close()).catch(error);
};
el("current").onclick = () => {
  if (current) void update({ type: "add", video: current }, () => feedback("Saved to Que"));
};
el("play").onclick = () => { if (state) void play().catch(error); };
chrome.storage.onChanged.addListener(changes => {
  if (changes.videos || changes.settings) void update({ type: "read" });
});

async function getCurrent() {
  if (panel) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const id = videoId(tab?.url);
  if (!id || !tab.id) return;
  const video = await chrome.tabs.sendMessage(tab.id, { type: "describe", id }).catch(() => null);
  current = video ?? { id, title: (tab.title ?? "").replace(/ - YouTube$/, "") };
  if (state) render();
}

void update({ type: "read" }, () => feedback(""));
void getCurrent().catch(error);

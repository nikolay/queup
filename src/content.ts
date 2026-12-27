(() => {
  type Video = import("./queue.js").Video;
  const cards = [
    "ytd-compact-video-renderer", "ytd-video-renderer", "ytd-playlist-video-renderer",
    "ytd-grid-video-renderer", "yt-lockup-view-model", ".yt-lockup-view-model",
    ".ytLockupViewModelHost", "ytd-rich-item-renderer"
  ].join(",");
  const links = 'a[href*="/watch?"],a[href*="/shorts/"],a[href*="/live/"]';
  const pending = new Set<string>();
  let ids = new Set<string>();
  let cleanup = false;
  let loaded = false;
  let revision = 0;
  let noticeTimer = 0;
  let lastLink: HTMLAnchorElement | null = null;

  function parse(href: string): string | null {
    const url = new URL(href, location.origin);
    if (url.origin !== location.origin) return null;
    const id = url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:shorts|live)\/([\w-]+)$/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }

  function describe(id: string, card?: Element | null): Video {
    if (!card && id === parse(location.href)) {
      const title = document.querySelector("ytd-watch-metadata h1")?.textContent || document.title.replace(/ - YouTube$/, "");
      const main = document.querySelector<HTMLVideoElement>("#movie_player:not(.ad-showing) video.html5-main-video");
      const seconds = main && Number.isFinite(main.duration) ? Math.round(main.duration) : undefined;
      return { id, title, seconds };
    }
    const title = card?.querySelector("#video-title, h3 a, .yt-lockup-metadata-view-model__title, .ytLockupMetadataViewModelTitle")?.textContent || "";
    const clock = card?.querySelector("ytd-thumbnail-overlay-time-status-renderer, .yt-badge-shape__text, .ytBadgeShapeText")?.textContent?.trim();
    const seconds = clock && /^\d+(:\d\d){1,2}$/.test(clock)
      ? clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) : undefined;
    return { id, title, seconds };
  }

  const toast = document.createElement("div");
  toast.className = "qu-notice";
  toast.setAttribute("role", "status");
  toast.hidden = true;
  document.body.append(toast);

  function notify(text: string) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => { toast.hidden = true; }, 4000);
  }

  function render(button: HTMLButtonElement) {
    const id = button.dataset.quId!;
    const busy = pending.has(id);
    const saved = ids.has(id);
    const label = busy ? "Updating Que" : saved ? "Remove from Que" : "Add to Que";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-busy", String(busy));
    button.classList.toggle("qu-saved", saved);
    button.disabled = busy || !loaded;
  }

  function paint() {
    document.querySelectorAll<HTMLButtonElement>("button.qu-toggle").forEach(render);
  }

  async function send(request: import("./queue.js").Request) {
    const n = request.type === "panel" ? revision : ++revision;
    const response = await chrome.runtime.sendMessage(request);
    if (!response || response.error) throw new Error(response?.error || "Reload YouTube to use QueUp.");
    if (n === revision && response.ids) {
      ids = new Set(response.ids);
      cleanup = response.cleanup;
      loaded = true;
      paint();
    }
  }

  function failure(error: unknown) {
    notify(error instanceof Error && !error.message.includes("invalidated") ? error.message : "Reload YouTube to use QueUp.");
  }

  async function toggle(button: HTMLButtonElement) {
    const id = button.dataset.quId!;
    if (pending.has(id)) return;
    pending.add(id);
    paint();
    try {
      const saved = ids.has(id);
      await send(saved ? { type: "remove", id } : { type: "add", video: describe(id, button.closest(cards)) });
      notify(saved ? "Removed from Que" : "Saved to Que");
    } catch (error) {
      failure(error);
    } finally {
      pending.delete(id);
      paint();
    }
  }

  function control(host: Element, id: string, inline: boolean) {
    let button = host.querySelector<HTMLButtonElement>(":scope > .qu-toggle");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "qu-toggle" + (inline ? " qu-inline" : "");
      button.textContent = "Que";
      button.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        void toggle(e.currentTarget as HTMLButtonElement);
      });
      host.append(button);
    }
    button.dataset.quId = id;
    render(button);
  }

  function updateCard(card: Element) {
    if (!card.isConnected) return;
    const link = card.querySelector<HTMLAnchorElement>(links);
    const id = link && parse(link.href);
    // A comma selector would pick the outer #dismissible before its metadata.
    const host = card.querySelector(".yt-lockup-metadata-view-model__text-container, .ytLockupMetadataViewModelTextContainer, #meta")
      ?? card.querySelector("#details, yt-lockup-metadata-view-model")
      ?? card.querySelector("#dismissible");
    const old = card.querySelector<HTMLButtonElement>(".qu-inline");
    if (old && old.closest(cards) === card && (!id || old.parentElement !== host || link?.closest(cards) !== card)) old.remove();
    if (link?.closest(cards) === card && host && id && !host.closest("a")) control(host, id, true);
  }

  function watchButton() {
    const host = document.querySelector("ytd-watch-metadata #top-level-buttons-computed") ??
      document.querySelector("ytd-watch-metadata #actions-inner");
    const id = location.pathname === "/watch" && parse(location.href);
    const old = document.querySelector(".qu-toggle:not(.qu-inline)");
    if (old && (!id || old.parentElement !== host)) old.remove();
    if (host && id) control(host, id, false);
  }

  const open = document.createElement("button");
  open.type = "button";
  open.id = "qu-open";
  open.textContent = "Open Que";
  open.onclick = () => void send({ type: "panel" }).catch(failure);
  document.body.append(open);

  const dirty = new Set<Element>();
  let frame = 0;
  function schedule(element: Element) {
    if (element.closest(".qu-toggle, .qu-notice, #qu-open")) return;
    dirty.add(element);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const changed = new Set<Element>();
      for (const node of dirty) {
        const card = node.closest(cards);
        if (card) changed.add(card);
        node.querySelectorAll(cards).forEach(c => changed.add(c));
      }
      dirty.clear();
      changed.forEach(updateCard);
      watchButton();
    });
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof HTMLAnchorElement) schedule(record.target);
      if (record.removedNodes.length && record.target instanceof Element && record.target.closest(cards)) {
        schedule(record.target);
      }
      for (const node of record.addedNodes) if (node instanceof Element) schedule(node);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
  window.addEventListener("yt-navigate-finish", () => schedule(document.body));
  window.addEventListener("yt-page-data-updated", watchButton);
  window.addEventListener("popstate", watchButton);
  document.addEventListener("contextmenu", event => {
    lastLink = event.target instanceof Element ? event.target.closest("a") : null;
  }, true);

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.type === "current") reply({ id: parse(location.href) });
    if (message.type === "notice") notify(message.text);
    if (message.type === "describe") {
      const card = lastLink && parse(lastLink.href) === message.id ? lastLink.closest(cards) : null;
      reply(describe(message.id, card));
    }
  });

  // Require the watch page, player metadata and main media element to agree.
  // Seeking near the end, hovering previews and ad playback are not completion.
  document.addEventListener("ended", event => {
    const video = event.target;
    if (!cleanup || !event.isTrusted || !(video instanceof HTMLVideoElement) ||
        !video.ended || !Number.isFinite(video.duration) || location.pathname !== "/watch") return;
    const id = parse(location.href);
    const player = video.closest("#movie_player:not(.ad-showing):not(.ad-interrupting)");
    const watchId = document.querySelector("ytd-watch-flexy[video-id]")?.getAttribute("video-id");
    if (!id || id !== watchId || !ids.has(id) || player?.querySelector("video.html5-main-video") !== video) return;
    void send({ type: "finished", id }).catch(failure);
  }, true);

  function refresh() { void send({ type: "read" }).catch(failure); }
  chrome.storage.onChanged.addListener(changes => {
    if (changes.videos || changes.settings) refresh();
  });
  schedule(document.body);
  refresh();
})();

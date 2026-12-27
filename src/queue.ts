export interface Video {
  id: string;
  title: string;
  seconds?: number;
}

export interface Settings {
  cleanup: boolean;
  sync: boolean;
  upgraded: boolean;
}

export type Mutation =
  | { type: "add"; video: Video; position?: number }
  | { type: "remove" | "finished"; id: string }
  | { type: "move"; id: string; to: number };

export type Request =
  | Mutation
  | { type: "setting"; name: keyof Settings; value: boolean }
  | { type: "read" }
  | { type: "panel" };

export interface Snapshot {
  videos: Video[];
  settings: Settings;
}

export function videoId(href?: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    if (url.protocol !== "https:") return null;
    let id: string | null = null;
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else id = url.pathname.match(/^\/(?:shorts|live)\/([^/]+)$/)?.[1] ?? null;
    }
    return id && validId(id) ? id : null;
  } catch {
    return null;
  }
}

export function validId(id: unknown): id is string {
  return typeof id === "string" && /^[\w-]{11}$/.test(id);
}

export function cleanVideo(video: Video): Video {
  if (!validId(video?.id)) throw new Error("Choose a YouTube video.");
  const title = typeof video.title === "string" ? video.title.replace(/\s+/g, " ").trim().slice(0, 180) : "";
  const result: Video = { id: video.id, title };
  if (video.seconds && Number.isSafeInteger(video.seconds) && video.seconds > 0) result.seconds = video.seconds;
  return result;
}

export function unique(videos: Video[]): Video[] {
  const seen = new Set<string>();
  return videos.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).map(cleanVideo);
}

// A single writer applies operations by ID, never by a possibly stale row index.
export function apply(videos: Video[], action: Mutation): Video[] {
  const next = videos.slice();
  if (action.type === "add") {
    const video = cleanVideo(action.video);
    if (next.some(v => v.id === video.id)) return videos;
    const at = Number.isInteger(action.position) ? Math.max(0, action.position!) : next.length;
    next.splice(at, 0, video);
  } else {
    const index = next.findIndex(v => v.id === action.id);
    if (index === -1) return videos;
    if (action.type === "move" && !Number.isInteger(action.to)) throw new Error("Invalid position.");
    const [video] = next.splice(index, 1);
    if (action.type === "move") next.splice(Math.max(0, action.to), 0, video);
  }
  return next;
}

export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (minutes >= 60 ? Math.floor(minutes / 60) + ":" + pad(minutes % 60) : minutes) + ":" + pad(seconds % 60);
}

export function checkSyncSize(videos: Video[]) {
  if (new TextEncoder().encode(JSON.stringify(videos)).length > 8100) {
    throw new Error("This queue is too large for Chrome Sync. Turn off sync to keep adding locally.");
  }
}

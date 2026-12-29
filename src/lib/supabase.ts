import { create } from "zustand";
import { validName } from "./challenge";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Result = { score: number; distance: number; hero: string };
export type Entry = Result & { place: number; nickname: string; mine: boolean };
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const pendingKey = "pending_score_sync",
  bestKey = "scripture.localRecord",
  cacheKey = "scripture.ranks";
const memory = new Map<string, string | null>();
function read(key: string) {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}
function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
    temporary = true;
  }
}
function load<T>(key: string): T | null {
  try {
    return JSON.parse(read(key) ?? "null");
  } catch {
    return null;
  }
}
let temporary = false;
function deviceId() {
  const existing = read("player_id");
  if (existing) return existing;
  const id =
    crypto.randomUUID?.() ??
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const v = crypto.getRandomValues(new Uint8Array(1))[0];
      return (ch === "x" ? v & 15 : (v & 3) | 8).toString(16);
    });
  store("player_id", id);
  return id;
}
const id = deviceId();
const cached = load<Entry[]>(cacheKey);
type Status =
  "ready" | "loading" | "live" | "offline" | "unconfigured" | "failed";
const unavailable = (): Status | null =>
  !navigator.onLine ? "offline" : !url || !key ? "unconfigured" : null;
export const useBoard = create<{
  nickname: string;
  best: Result | null;
  pending: boolean;
  rows: Entry[];
  status: Status;
  temporary: boolean;
}>(() => ({
  nickname: read("player_nickname") ?? "",
  best: load<Result>(bestKey),
  pending: !!read(pendingKey),
  rows: Array.isArray(cached) ? cached : [],
  status: unavailable() ?? "ready",
  temporary,
}));

// Import the SDK only when a configured, online device needs it.
let connection: Promise<SupabaseClient> | undefined;
function client() {
  return (connection ??= import("@supabase/supabase-js")
    .then(({ createClient }) =>
      createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }),
    )
    .catch((err) => {
      connection = undefined;
      throw err;
    }));
}
async function request(name: string, args: Record<string, unknown>) {
  const db = await client();
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 7000);
  try {
    const { data, error } = await db.rpc(name, args).abortSignal(abort.signal);
    if (error) throw error;
    return data;
  } finally {
    clearTimeout(timer);
  }
}
let syncing = false,
  again = false;
export async function refreshBoard() {
  if (syncing) {
    again = true;
    return;
  }
  const status = unavailable();
  if (status) {
    useBoard.setState({ status });
    return;
  }
  syncing = true;
  if (useBoard.getState().status !== "live")
    useBoard.setState({ status: "loading" });
  try {
    const queued = load<Result>(pendingKey),
      { nickname } = useBoard.getState();
    if (queued && validName(nickname)) {
      await request("submit_score", {
        p_player_id: id,
        p_nickname: nickname,
        p_score: queued.score,
        p_distance: queued.distance,
        p_hero: queued.hero,
      });
      // A second finish can land while the first request is in flight.
      if (load<Result>(pendingKey)?.score === queued.score)
        store(pendingKey, null);
      useBoard.setState({ pending: !!read(pendingKey), temporary });
    }
    const rows = await request("global_runners", { p_player_id: id });
    if (!Array.isArray(rows)) throw Error("Invalid leaderboard response");
    store(cacheKey, JSON.stringify(rows));
    useBoard.setState({ status: "live", rows, temporary });
  } catch {
    useBoard.setState({ status: unavailable() ?? "failed" });
  } finally {
    syncing = false;
    if (again) {
      again = false;
      void refreshBoard();
    }
  }
}

function queue(result: Result) {
  const pending = load<Result>(pendingKey);
  if (!pending || result.score > pending.score)
    store(pendingKey, JSON.stringify(result));
  useBoard.setState({ pending: true, temporary });
}
export function finishRun(result: Result, record: boolean) {
  const { best, nickname } = useBoard.getState();
  if (!best || result.score > best.score) {
    store(bestKey, JSON.stringify(result));
    useBoard.setState({ best: result, temporary });
  }
  if (record || (!nickname && result.score > 200)) queue(result);
  if (nickname) void refreshBoard();
}
export function submitNickname(value: string) {
  const nickname = value.trim();
  if (!validName(nickname)) return false;
  store("player_nickname", nickname);
  useBoard.setState({ nickname, temporary });
  const best = useBoard.getState().best;
  if (best) queue(best);
  void refreshBoard();
  return true;
}

function retry() {
  if (read(pendingKey) && useBoard.getState().nickname) void refreshBoard();
}
window.addEventListener("online", retry);
window.addEventListener("offline", () =>
  useBoard.setState({ status: "offline" }),
);
retry();

// Subscribe only while the board is visible. Periodic reconciliation also
// covers a dropped WebSocket and installations without Realtime Broadcast.
export function watchBoard() {
  let closed = false,
    remove: (() => void) | undefined;
  let debounce: number | undefined;
  function start() {
    if (document.hidden) return;
    void refreshBoard();
    if (unavailable() || remove) return;
    void client()
      .then((db) => {
        if (closed || remove) return;
        const channel = db
          .channel("scripture-scores")
          .on("broadcast", { event: "refresh" }, () => {
            if (debounce || document.hidden) return;
            debounce = window.setTimeout(() => {
              debounce = undefined;
              if (!closed) void refreshBoard();
            }, 750);
          })
          .subscribe();
        remove = () => {
          void db.removeChannel(channel);
        };
      })
      .catch(() => {});
  }
  start();
  const poll = window.setInterval(start, 30000);
  window.addEventListener("online", start);
  document.addEventListener("visibilitychange", start);
  return () => {
    closed = true;
    clearInterval(poll);
    clearTimeout(debounce);
    remove?.();
    window.removeEventListener("online", start);
    document.removeEventListener("visibilitychange", start);
  };
}

import { portal } from "../portal";
import { useEffect, useState } from "react";
import {
  refreshBoard,
  submitNickname,
  useBoard,
  watchBoard,
  type Entry,
} from "../lib/supabase";
import { challengeLink } from "../lib/challenge";

export function ChallengeButton({ distance }: { distance: number }) {
  const name = useBoard((s) => s.nickname);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 3000);
    return () => clearTimeout(t);
  }, [message]);
  async function share() {
    const url = challengeLink(location.origin, name, distance);
    if (navigator.share)
      try {
        await navigator.share({
          title: "Scripture Run",
          text:
            "Can you beat my " + Math.floor(distance) + "m in Scripture Run?",
          url,
        });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Challenge copied!");
    } catch {
      window.prompt("Copy your challenge link", url);
    }
  }
  return (
    <button className="challenge-link" disabled={distance < 1} onClick={share}>
      {message || "⚔️ Challenge Link"}
    </button>
  );
}

const statusText = {
  ready: "Connecting…",
  loading: "Updating ranks…",
  offline: "Offline",
  unconfigured: "Global rankings aren’t connected yet",
  failed: "Rankings unavailable",
  live: "Live",
};

export function ScoreSubmission({ eligible }: { eligible: boolean }) {
  const { nickname, status, rows, pending, temporary } = useBoard();
  const [draft, edit] = useState(""),
    [invalid, warn] = useState(false);
  const me = rows.find((r) => r.mine);
  if (!nickname) {
    if (!eligible && !pending) return null;
    return (
      <form
        className="rank-form"
        onSubmit={(e) => {
          e.preventDefault();
          warn(!submitNickname(draft));
        }}
      >
        <label htmlFor="nickname">Enter Nickname for Global Rank</label>
        <div>
          <input
            maxLength={16}
            id="nickname"
            autoComplete="off"
            placeholder="Nickname"
            value={draft}
            onChange={(e) => {
              edit(e.target.value);
              warn(false);
            }}
            required
          />
          <button>Submit Score</button>
        </div>
        <small>
          {invalid
            ? "Choose a clean name, 1–16 characters."
            : "Your nickname and best run will be public."}
        </small>
      </form>
    );
  }
  return (
    <div className="rank-badge" role="status">
      {me && (
        <strong>
          🌍 {status === "live" ? "Global Rank" : "Last rank"} #{me.place} ·{" "}
          {nickname}
        </strong>
      )}
      {(pending || !me || status !== "live") && (
        <small>
          {pending && status !== "loading"
            ? temporary
              ? "Saved for this session · "
              : "Score queued · "
            : ""}
          {status === "live" ? "No global rank yet" : statusText[status]}
        </small>
      )}
    </div>
  );
}

function Rank({ row }: { row: Entry }) {
  const medal = ["🥇", "🥈", "🥉"][row.place - 1];
  return (
    <div className="runner-row" data-mine={row.mine}>
      <b>
        #{row.place} {medal}
      </b>
      <div>
        <strong>
          {row.nickname}
          {row.mine ? " · You" : ""}
        </strong>
        <small>
          {row.hero} · {row.distance.toLocaleString()} m
        </small>
      </div>
      <strong>{row.score.toLocaleString()}</strong>
    </div>
  );
}
export function LeaderboardModal({ close }: { close: () => void }) {
  const { rows, best, status, pending, nickname } = useBoard();
  useEffect(watchBoard, []);
  const me = rows.find((r) => r.mine);
  const distance = best?.distance ?? me?.distance ?? 0;
  return (
    <div className="veil board-veil">
      <article
        className="card board"
        role="dialog"
        aria-modal="true"
        aria-label="Global leaderboard"
      >
        <div className="board-title">
          <div>
            <small>TOP 25 GLOBAL RUNNERS</small>
            <h2>Leaderboard</h2>
          </div>
          <button
            className="round"
            aria-label="Close leaderboard"
            autoFocus
            onClick={close}
          >
            ✕
          </button>
        </div>
        <div className="board-state" role="status">
          {statusText[status]}
          {status !== "live" && rows.length > 0 ? " · Saved rankings" : ""}
          {pending && nickname ? " · Score queued" : ""}
          {status === "failed" && (
            <button onClick={() => void refreshBoard()}>Retry</button>
          )}
        </div>
        <div className="board-scroll" tabIndex={0}>
          {rows
            .filter((r) => r.place <= 25)
            .map((row) => (
              <Rank key={row.place} row={row} />
            ))}
          {!rows.length && (
            <div className="empty-board">
              <span>🏆</span>
              {status === "live"
                ? "Be the first to claim a spot!"
                : status === "loading" || status === "ready"
                  ? "Checking global scores…"
                  : "Play on. Your best run stays on this device."}
            </div>
          )}
        </div>
        {me && me.place > 25 && <Rank row={me} />}
        {!me && best && (
          <div className="local-best">
            Device best · {best.hero} · {best.distance} m ·{" "}
            {best.score.toLocaleString()} pts
          </div>
        )}
        {!portal && <ChallengeButton distance={distance} />}
        {!portal && !distance && (
          <small>Finish a run to challenge a friend.</small>
        )}
      </article>
    </div>
  );
}

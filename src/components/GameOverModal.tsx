import { portal } from "../portal";
import { safeStorage } from "../utils/safeStorage";
import { finishRun } from "../lib/supabase";
import { ScoreSubmission, ChallengeButton } from "./LeaderboardModal";
import { useEffect, useRef, useState } from "react";
import type { Session } from "../session";
import type { CardStats } from "../utils/shareCardGenerator";

export function GameOverModal({ game }: { game: Session }) {
  const { run } = game;
  // Freeze the finished run. Never read a restarted game's counters during a share.
  const [stats] = useState<CardStats>(() => ({
    hero: game.runner,
    score: game.score,
    distance: run.distance,
    coins: run.coins,
    revives: game.revives,
    isNewRecord: game.isNewRecord,
  }));
  useEffect(
    () =>
      finishRun(
        {
          hero: stats.hero.name,
          distance: Math.floor(stats.distance),
          score: stats.score,
        },
        stats.isNewRecord,
      ),
    [stats],
  );
  const [card, setCard] = useState<{ file: File; url: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [notice, notify] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (portal) return;
    let gone = false,
      url = "";
    import("../utils/shareCardGenerator")
      .then(async ({ generateShareCard, challenge }) => {
        if (gone) return;
        const file = await generateShareCard(stats);
        if (gone) return;
        url = URL.createObjectURL(file);
        setCard({ file, url, text: challenge(stats) });
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [stats, attempt]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => notify(""), 4200);
    return () => clearTimeout(id);
  }, [notice]);
  const url = window.location.origin;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied! Paste it into your WhatsApp caption or Status.");
    } catch {
      window.prompt("Copy the Scripture Run link", url);
    }
  }
  async function share() {
    if (!card || busy) return;
    setBusy(true);
    notify("");
    const files = [card.file],
      text = card.text;
    try {
      try {
        if (navigator.share && navigator.canShare?.({ files })) {
          await navigator.share({
            files,
            title: "Scripture Run High Score",
            text,
            url,
          });
          return;
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
      const link = document.createElement("a");
      link.href = card.url;
      link.download = card.file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      try {
        await navigator.clipboard.writeText(text + "\n" + url);
        notify("Score card saved & link copied! Ready to post.");
      } catch {
        notify(
          "Download started. Clipboard unavailable. The game link is on your card.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="veil">
      <article className="card result-card text-center">
        <div className="label">
          {game.runner.name} · {game.revives} / 2 revives
        </div>
        <h2 className="over">Game Over</h2>
        <div className="totals">
          {[
            ["Distance", Math.floor(run.distance) + " m"],
            ["Coins", run.coins],
            ["Score", game.score],
            ["High score", game.high],
          ].map(([key, val]) => (
            <div key={key}>
              {key}
              <strong>{val}</strong>
            </div>
          ))}
        </div>
        <ScoreSubmission eligible={stats.score > 200 || stats.isNewRecord} />
        {(game.storageFailed || safeStorage.temporary) && (
          <p>Browser storage unavailable. Progress is temporary.</p>
        )}
        {!portal &&
          (failed ? (
            <button
              className="share-action"
              onClick={() => {
                setFailed(false);
                retry((n) => n + 1);
              }}
            >
              Retry creating score card
            </button>
          ) : (
            <>
              <button
                className="share-action"
                data-record={stats.isNewRecord}
                disabled={!card || busy}
                onClick={share}
              >
                {stats.isNewRecord && <small>★ New high score ★</small>}
                <span>📲 Share Score to WhatsApp / Status</span>
              </button>
              <div className="share-tools">
                <button
                  className="preview-card"
                  disabled={!card}
                  onClick={() => dialog.current?.showModal()}
                >
                  {card && <img src={card.url} alt="" width="22" height="39" />}
                  Preview Card
                </button>
                <button className="copy-link" onClick={copyLink}>
                  Copy Play Link
                </button>
              </div>
              <dialog
                ref={dialog}
                className="share-dialog"
                aria-label="Score card preview"
                onClick={(e) => {
                  if (e.target === dialog.current) dialog.current.close();
                }}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {card && (
                  <div className="card-image">
                    <img
                      src={card.url}
                      alt={`${stats.hero.name}, ${stats.score} points, ${Math.floor(stats.distance)} metres, ${stats.coins} shekels, ${stats.revives} revives`}
                    />
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener"
                      aria-label="Play Scripture Run in a new tab"
                    />
                  </div>
                )}
                <button onClick={() => dialog.current?.close()}>
                  Close Preview
                </button>
              </dialog>
            </>
          ))}
        {!portal && <ChallengeButton distance={stats.distance} />}
        {notice && (
          <div role="status" className="share-toast">
            {notice}
          </div>
        )}
        <button className="start" onClick={() => game.start()}>
          <span>Run Again</span>
        </button>
        <button className="menu" onClick={() => game.start(true)}>
          Menu
        </button>
      </article>
    </div>
  );
}

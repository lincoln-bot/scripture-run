import { phone } from "./performance";
import { prestige, questFor, signatures } from "./data/characters";
import { useRef, useEffect } from "react";
import { remember, sound } from "./sound";
import { runners, type Runner } from "./roster";
import type { Session } from "./session";
const paths = {
  skip: "M5 5l10 7-10 7z M18 5v14",
  volume: "M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 4q7 8 0 16",
  mute: "M3 9h4l5-4v14l-5-4H3z M16 9l6 6 M22 9l-6 6",
  settings:
    "M10 2h4l.6 2.6 2 .9 2.4-1.1 2 3.5-2 1.8v4.6l2 1.8-2 3.5-2.4-1.1-2 .9L14 22h-4l-.6-2.6-2-.9L5 19.6l-2-3.5 2-1.8V9.7L3 7.9l2-3.5 2.4 1.1 2-.9z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  next: "M9 5l7 7-7 7",
  prev: "M15 5l-7 7 7 7",
  back: "M19 12H5m6-6-6 6 6 6",
  people:
    "M16 20a6 6 0 0 0-12 0 M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 5q5 4 0 7m0 3q4 1 4 5",
  trophy:
    "M7 4h10v6a5 5 0 0 1-10 0z M7 6H3q0 6 4 6m10-6h4q0 6-4 6m-5 3v5m-4 0h8",
  close: "M6 6l12 12M6 18 18 6",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Gallery({
  runner,
  move,
  close,
  game,
}: {
  runner: Runner;
  move: (d: number) => void;
  close: () => void;
  game: Session;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const card = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!card || !el) return;
    el.scrollTo({
      left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [runner]);
  const quest = questFor(runner.name);
  const perk =
    runner.name in prestige
      ? prestige[runner.name as keyof typeof prestige]
      : null;
  const p = game.progress;
  const goal = quest ? quest[1] : runner.cost;
  const earned = Math.min(goal, quest ? Math.floor(p[quest[0]]) : game.bank);
  const owned = game.unlocked.has(runner.name),
    short = runner.cost - game.bank;
  return (
    <section className="gallery absolute inset-0 text-center">
      <div className="title">
        <div className="ornament">✦</div>
        <h1>{runner.name}</h1>
        <div className="pursuit">Chased by {runner.chaser}</div>
        <div className="roster-index">
          {runners.indexOf(runner) + 1} / {runners.length} ·{" "}
          {signatures[runner.name][0]}
        </div>
        {perk && (
          <div className="prestige-info">
            <b>Prestige Tier</b> · {perk}
          </div>
        )}
        {runner.name === "Ruth" && (
          <div className="prestige-info">
            Today · {p.dailyMetres}/750 m · {p.dailyCoins}/75 coins ·{" "}
            {p.dailyQuiz}/1 revive
          </div>
        )}
      </div>
      <button
        aria-label="Previous runner"
        className="round prev"
        onClick={() => move(-1)}
      >
        <Icon name="prev" />
      </button>
      <button
        aria-label="Next runner"
        className="round next"
        onClick={() => move(1)}
      >
        <Icon name="next" />
      </button>
      <footer className="absolute w-full">
        <div className="runner-cards" ref={strip}>
          {runners.map((r, i) => (
            <button
              className={r.name in prestige ? "elite" : ""}
              key={r.name}
              aria-label={"Preview " + r.name}
              aria-pressed={runner === r}
              onClick={() => move(i - runners.indexOf(runner))}
            >
              <img src={"./portraits/" + r.name + ".webp"} alt="" />
              {!game.unlocked.has(r.name) && <Icon name="lock" />}
              <span>{r.name}</span>
            </button>
          ))}
        </div>
        <div className="diamonds">
          {runners.map((r) => (
            <span key={r.name} className={runner === r ? "lit" : ""} />
          ))}
        </div>
        {!owned && (
          <progress
            className="unlock-meter"
            aria-label="Unlock progress"
            max={goal}
            value={earned}
          />
        )}
        <button
          className="start selectRunner"
          disabled={!owned && (!!quest || short > 0)}
          onClick={() => {
            if (game.choose(runner.name)) close();
          }}
        >
          <span>
            {owned ? (
              game.runner === runner ? (
                "Selected"
              ) : (
                "Select runner"
              )
            ) : quest ? (
              <>
                <Icon name="lock" /> Quest · {earned} / {goal}
              </>
            ) : (
              <>
                <Icon name="lock" />
                Unlock <i />
                {goal.toLocaleString("en-US")}
              </>
            )}
          </span>
        </button>
        <div className="needed">
          {owned
            ? signatures[runner.name][1]
            : quest
              ? quest[2]
              : short > 0
                ? earned.toLocaleString("en-US") +
                  " / " +
                  goal.toLocaleString("en-US") +
                  " coins"
                : "Unlock and select this runner"}
        </div>
      </footer>
    </section>
  );
}
export function Settings({
  low,
  flip,
  close,
  muted,
  mute,
  refresh,
  capable,
}: {
  low: boolean;
  flip: () => void;
  close: () => void;
  muted: boolean;
  mute: () => void;
  refresh: () => void;
  capable: boolean;
}) {
  return (
    <div className="veil">
      <article className="card settings" role="dialog" aria-label="Settings">
        <div className="flex justify-between items-center">
          <h2>Settings</h2>
          <button className="round" aria-label="Close settings" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {(["music", "sfx"] as const).map((key) => {
          const level = Math.round(
            100 * (key === "music" ? sound.musicLevel : sound.sfxLevel),
          );
          const label = key === "music" ? "Music" : "SFX";
          return (
            <label className="volume-control" key={key}>
              {label}
              <input
                type="range"
                aria-label={label}
                min={0}
                max={100}
                value={level}
                onChange={(e) => {
                  sound.setVolume(key, e.currentTarget.valueAsNumber / 100);
                  refresh();
                }}
              />
              <span>{level}%</span>
            </label>
          );
        })}
        <button className="option" onClick={mute}>
          Sound<strong>{muted ? "Off" : "On"}</strong>
        </button>
        <button
          className="option"
          onClick={() => {
            sound.short = !sound.short;
            remember("short", sound.short);
            refresh();
            sound.say();
          }}
        >
          Trip voice<strong>{sound.short ? "Jesus!" : "Lord, help me!"}</strong>
        </button>
        <button className="option quality" disabled={!capable} onClick={flip}>
          Graphics
          <strong>
            {low ? (phone ? "Optimized Mobile" : "Battery Saver") : "High"}
          </strong>
        </button>
        <button
          className="option"
          onClick={() => {
            sound.vibration = !sound.vibration;
            remember("noVibration", !sound.vibration);
            refresh();
          }}
        >
          Vibration<strong>{sound.vibration ? "On" : "Off"}</strong>
        </button>
        <p>
          {phone
            ? low
              ? "Adaptive resolution and fewer effects for smoother play."
              : "Adds golden dust and bloom at up to 1× resolution."
            : low
              ? "Lower resolution, contact shadows and fewer effects."
              : "Detailed shadows, golden dust and bloom."}
        </p>
        <button className="menu" onClick={close}>
          Done
        </button>
      </article>
    </div>
  );
}

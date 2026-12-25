import { runners, type Runner } from "./roster.ts";
import { Run, type Action } from "./game.ts";
import { config as c } from "./config.ts";
import { questions, type Question } from "./data/bibleQuestions.ts";

export type Phase =
  | "menu"
  | "running"
  | "stumbling"
  | "quiz"
  | "countdown"
  | "caught"
  | "gameOver";
type Sound = "trip" | "correct" | "wrong" | "caught";
type Store = Pick<Storage, "getItem" | "setItem">;
export const totalsKey = "covenant.totals",
  historyKey = "covenant.seen";

function read(store: Store, key: string) {
  try {
    return JSON.parse(store.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function shuffled<T>(source: T[]) {
  const items = [...source];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
export class Session {
  phase: Phase = "menu";
  paused = false;
  run = new Run();
  revives = 0;
  remaining = 0;
  question: Question | null = null;
  selected: number | null = null;
  seen: number[];
  runner: Runner = runners[0];
  unlocked = new Set<string>(["David"]);
  bank: number;
  high: number;
  storageFailed = false;
  private store: Store;
  private emit: (name: Sound) => void;
  private notify: () => void;
  constructor(
    store: Store,
    emit: (name: Sound) => void = () => {},
    notify: () => void = () => {},
  ) {
    this.store = store;
    this.emit = emit;
    this.notify = notify;
    const stats = read(store, totalsKey);
    this.bank = Number.isSafeInteger(stats?.coins) ? stats.coins : 0;
    this.high = Number.isSafeInteger(stats?.high) ? stats.high : 0;
    for (const runner of runners)
      if (
        Array.isArray(stats?.unlocked) &&
        stats.unlocked.includes(runner.name)
      )
        this.unlocked.add(runner.name);
    this.runner =
      runners.find(
        (r) => r.name === stats?.runner && this.unlocked.has(r.name),
      ) ?? runners[0];
    const ids = read(store, historyKey);
    this.seen = Array.isArray(ids) ? ids : [];
  }
  private save(key: string, data: unknown) {
    try {
      this.store.setItem(key, JSON.stringify(data));
    } catch {
      this.storageFailed = true;
    }
  }
  private storeProgress() {
    this.save(totalsKey, {
      coins: this.bank,
      high: this.high,
      runner: this.runner.name,
      unlocked: [...this.unlocked],
    });
  }
  choose(name: string) {
    const runner = runners.find((r) => r.name === name);
    if (!runner || this.phase !== "menu") return false;
    if (!this.unlocked.has(name)) {
      if (this.bank < runner.cost) return false;
      this.bank -= runner.cost;
      this.unlocked.add(name);
    }
    this.runner = runner;
    this.storeProgress();
    this.notify();
    return true;
  }
  get score() {
    return Math.floor(this.run.distance) + this.run.coins * c.coinPoints;
  }
  get saved() {
    return this.question?.correctIndex === this.selected;
  }
  get correcting() {
    return (
      this.phase === "quiz" &&
      this.saved &&
      this.run.turns.missed &&
      this.remaining <= c.turnSeconds
    );
  }
  get active() {
    return !this.paused && this.phase === "running";
  }
  private enter(phase: Phase, duration = 0) {
    this.phase = phase;
    this.remaining = duration;
    this.notify();
  }
  start(menu = false) {
    if (this.phase !== "menu" && this.phase !== "gameOver") return;
    this.run = new Run();
    this.revives = 0;
    this.question = null;
    this.selected = null;
    this.paused = false;
    this.enter(menu ? "menu" : "running");
  }
  pause(value: boolean) {
    if (this.phase === "menu" || this.phase === "gameOver") return;
    this.paused = value;
    this.run.queue.length = 0;
    this.notify();
  }
  input(action: Action) {
    if (this.active) this.run.input(action);
  }
  crash() {
    if (!this.active || this.run.shield > 0) return;
    this.run.queue.length = 0;
    if (this.revives >= c.maxRevives) {
      this.catchRunner();
      return;
    }
    this.enter("stumbling", c.stumble);
    this.emit("trip");
  }
  private ask() {
    let pool = questions.filter((q) => !this.seen.includes(q.id));
    if (!pool.length) {
      this.seen = [];
      pool = questions.filter((q) => q.id !== this.question?.id);
    }
    const preferred = pool.filter(
      (q) => q.difficulty === (this.revives ? "hard" : "easy"),
    );
    const q = shuffled(preferred.length ? preferred : pool)[0];
    this.seen.push(q.id);
    this.save(historyKey, this.seen);
    const options = shuffled(q.options) as Question["options"];
    this.question = {
      ...q,
      options,
      correctIndex: options.indexOf(q.options[q.correctIndex]),
    };
    this.selected = null;
    this.enter("quiz", c.quiz);
  }
  answer(index: number) {
    if (
      this.phase !== "quiz" ||
      this.paused ||
      this.selected !== null ||
      !Number.isInteger(index) ||
      index < -1 ||
      index > 3
    )
      return;
    this.selected = index;
    if (this.saved) {
      this.revives++;
      const r = this.run;
      for (const row of r.rows)
        if (
          row.z >= r.distance - c.hitDepth &&
          row.z <= r.distance + c.clearAhead
        )
          row.blocks.fill(null);
      if (r.hit === "turn") {
        // The stumble has already brought the runner down to the apron.
        r.drop = r.y = r.slide = 0;
        r.air = -1;
      }
      r.hit = null;
      r.queue.length = 0;
    }
    this.remaining =
      c.feedback + (this.saved && this.run.turns.missed ? c.turnSeconds : 0);
    this.notify();
    this.emit(this.saved ? "correct" : "wrong");
  }
  private catchRunner() {
    this.enter("caught", c.caught);
    this.emit("caught");
  }
  advance(dt: number) {
    if (this.paused || this.phase === "menu" || this.phase === "gameOver")
      return;
    if (this.phase === "running") {
      this.run.advance(dt);
      if (this.run.hit) this.crash();
      return;
    }
    const correcting = this.correcting;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.correcting) {
      this.run.turns.recover(1 - this.remaining / c.turnSeconds);
      if (!correcting) this.notify();
    }
    if (this.remaining > 1e-8) return;
    switch (this.phase) {
      case "stumbling":
        this.ask();
        break;
      case "quiz":
        if (this.selected === null) this.answer(-1);
        else if (this.saved) this.enter("countdown", c.countdown);
        else this.catchRunner();
        break;
      case "countdown":
        this.run.shield = c.shield;
        this.run.queue.length = 0;
        this.enter("running");
        break;
      case "caught":
        this.bank += this.run.coins;
        this.high = Math.max(this.high, this.score);
        this.storeProgress();
        this.enter("gameOver");
    }
  }
}

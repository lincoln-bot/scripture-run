import { questFor, quests } from "./data/characters.ts";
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

const questNames = Object.keys(quests) as (keyof typeof quests)[];
const byId = new Map(questions.map((q) => [q.id, q]));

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
  resumeLeft = 0;
  tutorial = false;
  private first = true;
  run = new Run();
  revives = 0;
  remaining = 0;
  question: Question | null = null;
  selected: number | null = null;
  private deck: number[];
  private lastId?: number;
  runner: Runner = runners[0];
  unlocked = new Set<string>(["David"]);
  bank: number;
  high: number;
  quizDuration = c.quiz;
  progress = {
    day: 0,
    dailyMetres: 0,
    dailyCoins: 0,
    dailyQuiz: 0,
    missions: 0,
    longest: 0,
    streak: 0,
    bestStreak: 0,
    answers: 0,
    sea: 0,
    torches: 0,
    scrolls: 0,
  };
  private seaSaved = 0;
  isNewRecord = false;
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
    const stock = read(store, "scripture.shields");
    if (Number.isInteger(stock))
      this.run.shields = Math.max(0, Math.min(stock, c.shieldLimit));
    this.first = !read(store, "scripture.tutorial");
    const saved = read(store, "scripture.quests");
    for (const key of Object.keys(
      this.progress,
    ) as (keyof typeof this.progress)[]) {
      if (Number.isFinite(saved?.[key]) && saved[key] >= 0)
        this.progress[key] = saved[key];
    }
    this.seaSaved = this.progress.sea;
    this.refreshDaily();
    // Retain pre-upgrade quest unlocks even if the app closed before game over.
    if (saved && saved.missions === undefined) {
      if (this.progress.answers >= 15) this.unlocked.add("Deborah");
      if (this.progress.sea >= 1000) this.unlocked.add("Peter");
      if (this.progress.torches >= 3) this.unlocked.add("Gideon");
    }
    this.unlockQuests();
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
    if (saved && saved.missions === undefined) this.storeProgress();
    const history = read(store, historyKey);
    // Older saves recorded drawn IDs instead of remaining IDs.
    if (Array.isArray(history)) {
      this.lastId = history[history.length - 1];
      this.deck = this.newDeck(new Set(history));
    } else {
      this.lastId = history?.last;
      const ids = Array.isArray(history?.deck) ? history.deck : [];

      this.deck = Array.from(new Set<number>(ids)).filter((id) => byId.has(id));
    }
  }
  private save(key: string, data: unknown) {
    try {
      this.store.setItem(key, JSON.stringify(data));
    } catch {
      this.storageFailed = true;
    }
  }
  private unlockQuests() {
    for (const name of questNames) {
      const [key, goal] = quests[name];
      if (this.progress[key] >= goal) this.unlocked.add(name);
    }
  }
  private refreshDaily() {
    const day = Math.floor(Date.now() / 86400000),
      p = this.progress;
    if (day !== p.day) {
      p.day = day;
      p.dailyMetres = p.dailyCoins = p.dailyQuiz = 0;
    }
  }
  activateShield() {
    const r = this.run;
    if (!this.active || r.shields <= 0 || r.faith > 0 || r.shield > 0)
      return false;
    r.shields--;
    r.faith = c.faithSeconds + (r.events.hero === "Nehemiah" ? 3 : 0);
    this.save("scripture.shields", r.shields);
    return true;
  }
  private persistQuests() {
    this.unlockQuests();
    this.save("scripture.quests", this.progress);
    this.seaSaved = this.progress.sea;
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
      if (questFor(runner.name) || this.bank < runner.cost) return false;
      this.bank -= runner.cost;
      this.unlocked.add(name);
    }
    this.runner = runner;
    this.storeProgress();
    this.notify();
    return true;
  }
  get score() {
    return this.run.score;
  }
  get saved() {
    return this.question?.correctIndex === this.selected;
  }
  get active() {
    return !this.paused && !this.resumeLeft && this.phase === "running";
  }
  private enter(phase: Phase, duration = 0) {
    this.phase = phase;
    this.remaining = duration;
    this.notify();
  }
  start(menu = false) {
    if (this.phase !== "menu" && this.phase !== "gameOver") return;
    this.resumeLeft = 0;
    this.tutorial = !menu && this.first;
    if (this.tutorial) {
      this.first = false;
      this.save("scripture.tutorial", true);
    }
    this.refreshDaily();
    const stock = this.run.shields;
    this.run = new Run(this.runner.name);
    this.run.shields = stock;
    if (!menu && this.runner.name === "Joseph" && stock < c.shieldLimit) {
      this.save("scripture.shields", ++this.run.shields);
    }
    this.isNewRecord = false;
    this.revives = 0;
    this.question = null;
    this.selected = null;
    this.paused = false;
    this.enter(menu ? "menu" : "running");
  }
  pause(value: boolean) {
    if (this.phase === "menu" || this.phase === "gameOver") return;
    if (this.paused && !value) {
      if (this.phase === "countdown") this.remaining = c.countdown;
      else this.resumeLeft = c.resumeSeconds;
    }
    if (value) this.persistQuests();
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
    this.run.trial.cancel();
    this.run.events.cancelSurge(this.run.rows);
    this.persistQuests();
    if (this.revives >= c.maxRevives) {
      this.catchRunner();
      return;
    }
    this.enter("stumbling", c.stumble);
    this.emit("trip");
  }
  private newDeck(seen = new Set<number>()) {
    const deck = shuffled(questions.filter((q) => !seen.has(q.id)));
    // Give new players a gentle start without grouping the whole deck by difficulty.
    const j = deck.findIndex(
      (q) => q.difficulty === "easy" && q.id !== this.lastId,
    );
    if (j > 0) [deck[0], deck[j]] = [deck[j], deck[0]];
    return deck.map((q) => q.id);
  }
  private saveDeck() {
    this.save(historyKey, { deck: this.deck, last: this.lastId });
  }
  private ask() {
    if (!this.deck.length) this.deck = this.newDeck();
    const id = this.deck.shift()!;
    const q = byId.get(id)!;
    this.lastId = id;
    this.saveDeck();
    const options = shuffled(q.options) as Question["options"];
    this.question = {
      ...q,
      options,
      correctIndex: options.indexOf(q.options[q.correctIndex]),
    };
    this.selected = null;
    this.quizDuration = this.revives ? c.secondQuiz : c.quiz;
    this.enter("quiz", this.quizDuration);
  }
  answer(index: number) {
    if (
      this.phase !== "quiz" ||
      this.paused ||
      this.resumeLeft > 0 ||
      this.selected !== null ||
      !Number.isInteger(index) ||
      index < -1 ||
      index > 3
    )
      return;
    this.selected = index;
    this.refreshDaily();
    const p = this.progress;
    if (!this.saved) {
      p.streak = 0;
      this.persistQuests();
    }
    if (this.saved) {
      p.bestStreak = Math.max(p.bestStreak, ++p.streak);
      if (!p.dailyQuiz) {
        p.dailyQuiz = 1;
        p.missions++;
      }
      this.revives++;
      this.progress.answers++;
      this.persistQuests();
      // Promote one unseen challenge for the second revive, keeping all other cards in order.
      if (this.revives === 1) {
        if (!this.deck.length) this.deck = this.newDeck();
        for (const level of ["hard", "medium"]) {
          const i = this.deck.findIndex(
            (id) => id !== this.lastId && byId.get(id)?.difficulty === level,
          );
          if (i === -1) continue;
          if (i > 0) this.deck.unshift(...this.deck.splice(i, 1));
          break;
        }
        this.saveDeck();
      }
      const r = this.run;
      for (const row of r.rows)
        if (
          row.z >= r.distance - c.hitDepth &&
          row.z <= r.distance + c.clearAhead
        )
          row.blocks.fill(null);
      r.hit = null;
      r.queue.length = 0;
    }
    this.remaining = c.feedback;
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
    if (this.resumeLeft > 0) {
      this.resumeLeft = Math.max(0, this.resumeLeft - dt);
      if (!this.resumeLeft) this.notify();
      return;
    }
    if (this.phase === "running") {
      const { distance, events, shields, pickups } = this.run,
        torches = events.torches,
        scrolls = events.scrolls;
      this.run.advance(dt);
      const p = this.progress;
      if (shields !== this.run.shields)
        this.save("scripture.shields", this.run.shields);
      const metres = Math.floor(this.run.distance),
        delta = metres - Math.floor(distance);
      if (delta) this.refreshDaily();
      const missions = p.missions,
        longest = p.longest;
      p.longest = Math.max(p.longest, metres);
      if (p.dailyMetres < 750 && (p.dailyMetres += delta) >= 750) {
        p.dailyMetres = 750;
        p.missions++;
      }
      if (
        p.dailyCoins < 75 &&
        (p.dailyCoins += this.run.pickups - pickups) >= 75
      ) {
        p.dailyCoins = 75;
        p.missions++;
      }
      p.torches += events.torches - torches;
      p.scrolls += events.scrolls - scrolls;
      const crossed = Math.max(
        0,
        Math.min(this.run.distance, c.sinaiStart) -
          Math.max(distance, c.seaStart),
      );
      p.sea += crossed;
      if (
        missions !== p.missions ||
        (longest < 2000 && p.longest >= 2000) ||
        torches !== events.torches ||
        scrolls !== events.scrolls ||
        p.sea - this.seaSaved >= 25 ||
        (crossed > 0 &&
          (this.run.distance >= c.sinaiStart ||
            (!this.unlocked.has("Peter") && p.sea >= quests.Peter[1])))
      )
        this.persistQuests();
      if (this.run.hit) this.crash();
      return;
    }
    this.remaining = Math.max(0, this.remaining - dt);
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
        this.isNewRecord = this.score > this.high;
        this.high = Math.max(this.high, this.score);
        this.storeProgress();
        this.enter("gameOver");
    }
  }
}

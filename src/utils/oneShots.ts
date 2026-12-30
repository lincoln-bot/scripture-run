// Only the shared mixer buses and two streaming decks live for the whole app.
// Each sound owns its source and (optionally) one private gain/filter node.
export class OneShots {
  private live = 0;
  readonly limit = 16;
  get count() {
    return this.live;
  }
  play(
    source: AudioScheduledSourceNode,
    bus: AudioNode,
    stage?: AudioNode,
    at = 0,
    stopAt?: number,
    done?: () => void,
  ) {
    if (this.live >= this.limit || source.context.state !== "running")
      return false;
    this.live++;
    const release = () => {
      if (!source.onended) return;
      source.onended = null;
      this.live--;
      try {
        source.disconnect();
      } catch {}
      try {
        stage?.disconnect();
      } catch {}
      done?.();
    };
    source.onended = release;
    try {
      if (stage) {
        source.connect(stage);
        stage.connect(bus);
      } else source.connect(bus);
      source.start(at);
      if (stopAt !== undefined) source.stop(stopAt);
      return true;
    } catch {
      try {
        source.stop();
      } catch {}
      release();
      return false;
    }
  }
}

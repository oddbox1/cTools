const BEATS_PER_BAR = { "4/4": 4, "3/4": 3, "6/8": 6 };

export class TempoEngine extends EventTarget {
  constructor() {
    super();
    this.bpm = 96;
    this.meter = "4/4";
    this.running = false;
    this.audio = null;
    this.nextBeatAudio = 0;
    this.beat = 0;
    this.timer = null;
    this.anchorTimestamp = Date.now();
    this.clockOffset = 0;
    this.scheduled = new Map();
    this.nextId = 1;
    this.tapTimes = [];
  }

  setTempo(bpm, meter = this.meter) {
    const nextBpm = Math.max(40, Math.min(200, Number(bpm) || this.bpm));
    const tempoChanged = nextBpm !== this.bpm || meter !== this.meter;
    this.bpm = nextBpm;
    this.meter = Object.hasOwn(BEATS_PER_BAR, meter) ? meter : "4/4";
    if (tempoChanged) {
      this.anchorTimestamp = Date.now() + this.clockOffset;
      if (this.running) this.resetBeatScheduler();
      this.dispatchEvent(new CustomEvent("tempo", { detail: this.getConfig() }));
    }
  }

  getConfig() {
    return { bpm: this.bpm, meter: this.meter, running: this.running, anchorTimestamp: this.anchorTimestamp };
  }

  syncConfig(config) {
    if (!config) return;
    this.bpm = Math.max(40, Math.min(200, Number(config.bpm) || this.bpm));
    this.meter = Object.hasOwn(BEATS_PER_BAR, config.meter) ? config.meter : "4/4";
    this.running = Boolean(config.running);
    if (Number.isFinite(config.anchorTimestamp)) this.anchorTimestamp = config.anchorTimestamp;
    if (this.running) this.start(true).catch(() => {
      this.running = true;
      this.resetBeatScheduler();
    });
    else this.stop(true);
    this.dispatchEvent(new CustomEvent("tempo", { detail: this.getConfig() }));
  }

  setClockOffset(offset) {
    const nextOffset = Number.isFinite(offset) ? offset : 0;
    const changed = Math.abs(nextOffset - this.clockOffset) > 20;
    this.clockOffset = nextOffset;
    if (changed && this.running) this.resetBeatScheduler();
  }

  async start(silent = false) {
    const wasRunning = this.running;
    if (!this.audio) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) this.audio = new AudioContextClass();
    }
    if (this.audio?.state === "suspended") await this.audio.resume();
    if (!silent && !wasRunning) this.anchorTimestamp = Date.now() + this.clockOffset;
    this.running = true;
    this.resetBeatScheduler();
    if (!silent) this.dispatchEvent(new CustomEvent("tempo", { detail: this.getConfig() }));
  }

  stop(silent = false) {
    this.running = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (!silent) this.dispatchEvent(new CustomEvent("tempo", { detail: this.getConfig() }));
    this.dispatchEvent(new CustomEvent("beat", { detail: { beat: 0, timestamp: Date.now() } }));
  }

  resetBeatScheduler() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (!this.running) return;
    if (this.audio) {
      const sharedNow = Date.now() + this.clockOffset;
      const beatLengthMs = 60000 / this.bpm;
      const elapsed = Math.max(0, sharedNow - this.anchorTimestamp);
      const absoluteBeat = Math.ceil(elapsed / beatLengthMs);
      const nextSharedBeat = this.anchorTimestamp + absoluteBeat * beatLengthMs;
      this.nextBeatAudio = this.audio.currentTime + Math.max(0.01, nextSharedBeat - sharedNow) / 1000;
      this.beat = absoluteBeat % this.beatsPerBar;
      this.timer = window.setInterval(() => this.scheduleAudioBeats(), 25);
    } else {
      this.beat = this.getBeatAt(Date.now() + this.clockOffset).beat;
      this.timer = window.setInterval(() => this.emitBeat(Date.now() + this.clockOffset), 50);
    }
  }

  scheduleAudioBeats() {
    if (!this.audio || !this.running) return;
    const now = this.audio.currentTime;
    const beatLength = 60 / this.bpm;
    while (this.nextBeatAudio < now + 0.12) {
      const at = this.nextBeatAudio;
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.frequency.value = this.beat === 0 ? 1050 : 740;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.13, at + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      osc.connect(gain).connect(this.audio.destination);
      osc.start(at);
      osc.stop(at + 0.06);
      const delay = Math.max(0, (at - now) * 1000);
      window.setTimeout(() => this.emitBeat(Date.now() + this.clockOffset), delay);
      this.beat = (this.beat + 1) % this.beatsPerBar;
      this.nextBeatAudio += beatLength;
    }
  }

  emitBeat(timestamp) {
    if (!this.running) return;
    const result = this.getBeatAt(timestamp);
    this.dispatchEvent(new CustomEvent("beat", { detail: { beat: result.beat, timestamp } }));
  }

  get beatsPerBar() {
    return BEATS_PER_BAR[this.meter] || 4;
  }

  getBeatAt(timestamp = Date.now() + this.clockOffset) {
    const beatLengthMs = 60000 / this.bpm;
    const elapsed = Math.max(0, timestamp - this.anchorTimestamp);
    const absoluteBeat = Math.floor(elapsed / beatLengthMs);
    return { beat: absoluteBeat % this.beatsPerBar, absoluteBeat, beatLengthMs };
  }

  nextDownbeat(now = Date.now() + this.clockOffset) {
    const barLengthMs = (60000 / this.bpm) * this.beatsPerBar;
    const barsElapsed = Math.floor((now - this.anchorTimestamp) / barLengthMs) + 1;
    return this.anchorTimestamp + barsElapsed * barLengthMs;
  }

  formatCountdown(timestamp, now = Date.now() + this.clockOffset) {
    const beatsRemaining = Math.max(0, Math.ceil((timestamp - now) / (60000 / this.bpm)));
    const bars = Math.floor(beatsRemaining / this.beatsPerBar);
    const beats = beatsRemaining % this.beatsPerBar;
    const units = [];
    if (bars) units.push(`${bars} ${bars === 1 ? "bar" : "bars"}`);
    if (beats) units.push(`${beats} ${beats === 1 ? "beat" : "beats"}`);
    return units.length ? `in ${units.join(" ")}` : "now";
  }

  schedule(timestamp, callback) {
    const id = this.nextId++;
    const run = () => {
      const remaining = timestamp - (Date.now() + this.clockOffset);
      if (remaining > 0) {
        const timer = window.setTimeout(run, Math.max(1, remaining - 4));
        this.scheduled.set(id, timer);
      } else {
        this.scheduled.delete(id);
        callback();
      }
    };
    run();
    return id;
  }

  cancel(id) {
    const timer = this.scheduled.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    this.scheduled.delete(id);
  }

  tap() {
    const now = performance.now();
    this.tapTimes = [...this.tapTimes.filter(time => now - time < 2500), now].slice(-6);
    if (this.tapTimes.length < 2) return null;
    const intervals = this.tapTimes.slice(1).map((time, index) => time - this.tapTimes[index]).filter(value => value > 0);
    intervals.sort((a, b) => a - b);
    const median = intervals[Math.floor(intervals.length / 2)];
    const bpm = Math.round(Math.max(40, Math.min(200, 60000 / median)));
    this.setTempo(bpm);
    return bpm;
  }
}

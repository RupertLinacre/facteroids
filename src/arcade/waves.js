import { createWaveDeck, waveSize } from "./questions.js";

// Keep a per-level order of actual spawns, not unplayed cards. Retain an
// in-memory copy across restarts even when browser storage is unavailable.
export class QuestionHistory {
  byYear = new Map();

  constructor(browser) {
    try {
      this.storage = browser?.localStorage;
    } catch {}
  }

  forYear(year) {
    if (!this.byYear.has(year)) {
      let values = [];
      try {
        const saved = JSON.parse(
          this.storage?.getItem("factoroids:recent:" + year) ?? "null",
        );
        if (Array.isArray(saved)) values = saved.filter(Number.isInteger);
      } catch {}
      this.byYear.set(year, values);
    }
    return this.byYear.get(year);
  }

  record(year, value) {
    const values = this.forYear(year);
    const index = values.indexOf(value);
    if (index >= 0) values.splice(index, 1);
    values.push(value);
    try {
      this.storage?.setItem(
        "factoroids:recent:" + year,
        JSON.stringify(values),
      );
    } catch {}
  }
}

// Each slot follows one incoming number and all its dangerous descendants.
// A missed branch costs health and returns that slot to the queue.
export class Waves {
  constructor(
    year,
    random = Math.random,
    playerCount = 1,
    history = new QuestionHistory(),
  ) {
    this.year = year;
    this.random = random;
    this.times = [];
    this.history = history;
    this.begin(0, playerCount);
  }

  get number() {
    return this.times.length + 1;
  }

  get cleared() {
    return this.slots.filter((s) => s.cleared).length;
  }

  begin(clock, playerCount) {
    this.started = clock;
    this.answers = 0;
    this.slots = createWaveDeck(
      this.year,
      this.number,
      this.history.forYear(this.year),
      this.random,
      waveSize * playerCount,
    ).map((question) => ({
      question,
      remaining: 0,
      missed: false,
      cleared: false,
    }));
  }

  changeYear(year) {
    this.year = year;
    const deck = createWaveDeck(
      year,
      this.number,
      this.history.forYear(this.year),
      this.random,
      this.slots.length,
    );
    this.slots.forEach((slot, i) => {
      if (!slot.cleared) {
        // Live rocks keep their own orbit and deadline. A retry uses the new year.
        slot.question = deck[i];
      }
    });
  }

  next(active) {
    const slot = this.slots.find(
      (s) => !s.cleared && !s.remaining && !active.has(s.question.value),
    );
    if (!slot) return;
    slot.remaining = 1;
    slot.missed = false;
    this.history.record(this.year, slot.question.value);
    return slot;
  }

  resolve(slot, missed = false) {
    slot.missed ||= missed;
    slot.remaining--;
    slot.cleared = slot.remaining === 0 && !slot.missed;
  }

  advance(clock, playerCount = 1) {
    if (this.cleared !== this.slots.length) return false;
    this.times.push(clock - this.started);
    this.begin(clock, playerCount);
    return true;
  }
}

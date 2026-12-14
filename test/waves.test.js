import assert from "node:assert/strict";
import test from "node:test";
import {
  answerWindow,
  createWaveDeck,
  difficultyOf,
  isPrime,
  questionBank,
  spawnInterval,
  waveCeiling,
  waveSize,
} from "../src/arcade/questions.js";
import { QuestionHistory, Waves } from "../src/arcade/waves.js";
import { capture } from "../src/arcade/umbra.js";

test("recognition and the easiest mental route determine difficulty", () => {
  const grades = [4, 25, 56, 108, 112, 294, 119, 323].map(difficultyOf);
  assert.ok(grades.every((n, i) => !i || n > grades[i - 1]));
  assert.ok(difficultyOf(128) < difficultyOf(51));
  assert.ok(difficultyOf(350) < difficultyOf(51));
  assert.equal(answerWindow(difficultyOf(4), 100), 15);
});

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
test("waves vary, mix grades and respect the ceiling through every possible split", () => {
  for (let year = 2; year <= 8; year++) {
    const random = seeded(year);
    const openers = new Set();
    for (const wave of [1, 2, 10, 100, 1000000]) {
      for (let draw = 0; draw < 30; draw++) {
        const deck = createWaveDeck(year, wave, [], random);
        openers.add(deck[0].value);
        assert.equal(new Set(deck.map((q) => q.value)).size, waveSize);
        const ceiling = Math.max(...deck.map((q) => q.grade));
        assert.ok(deck[0].grade < ceiling);
        for (const q of deck) {
          assert.equal(q.ceiling, ceiling);
          assert.ok(answerWindow(q.grade, ceiling) >= 15);
          assert.ok(answerWindow(q.grade, ceiling) <= 60);
          for (let d = 4; d <= q.value; d++) {
            if (q.value % d || isPrime(d)) continue;
            assert.ok(difficultyOf(d) <= waveCeiling(year, wave));
          }
        }
        const hardest = deck.find((q) => q.grade === ceiling);
        assert.equal(answerWindow(hardest.grade, ceiling), 60);
      }
    }
    assert.ok(openers.size > 2);
    assert.ok(spawnInterval(year, 1) > spawnInterval(year, 2));
    assert.ok(spawnInterval(year, 1000000) > 4);
  }
});

test("the predicted incoming orbit uses the question's answer budget", () => {
  const deck = createWaveDeck(5, 1, [], seeded(4));
  for (const [i, q] of deck.entries()) {
    const { orbit } = capture({ x: 450, y: 220, r: 65 }, i + 1, q, 20);
    assert.equal(orbit.duration, answerWindow(q.grade, q.ceiling));
  }
});

test("a failed branch needs a retry, siblings count once, and wave times are per wave", () => {
  const waves = new Waves(2, seeded(7));
  const slot = waves.next(new Set());
  slot.remaining += 2; // A partial answer made three composite children.
  waves.resolve(slot);
  waves.resolve(slot, true);
  assert.equal(waves.cleared, 0);
  waves.resolve(slot);
  assert.equal(waves.cleared, 0);
  assert.equal(waves.next(new Set()), slot);
  waves.resolve(slot);
  assert.equal(waves.cleared, 1);
  for (let i = 1; i < waveSize; i++) waves.resolve(waves.next(new Set()));
  assert.ok(waves.advance(43));
  assert.equal(waves.number, 2);
  assert.equal(waves.cleared, 0);
  waves.changeYear(3);
  for (let i = 0; i < waveSize; i++) {
    const next = waves.next(new Set());
    assert.equal(next.question.year, 3);
    waves.resolve(next);
  }
  assert.ok(waves.advance(100));
  assert.deepEqual(waves.times, [43, 57]);
});

test("team wave sizes follow the player count at wave boundaries", () => {
  const waves = new Waves(2, seeded(19), 3);
  assert.equal(waves.slots.length, 18);
  for (let i = 0; i < 18; i++) waves.resolve(waves.next(new Set()));
  assert.ok(waves.advance(60, 2));
  assert.equal(waves.slots.length, 12);
  waves.changeYear(3);
  assert.ok(waves.slots.every((slot) => slot.question.year === 3));
  for (let i = 0; i < 12; i++) waves.resolve(waves.next(new Set()));
  assert.ok(waves.advance(120, 1));
  assert.equal(waves.slots.length, 6);
});

test("large teams get complete curriculum-limited waves even when the bank is exhausted", () => {
  const deck = createWaveDeck(2, 1, [], seeded(3), 120);
  assert.equal(deck.length, 120);
  for (const q of deck) {
    for (let d = 4; d <= q.value; d++)
      if (q.value % d === 0 && !isPrime(d))
        assert.ok(difficultyOf(d) <= waveCeiling(2, 1));
  }
  for (let i = 1; i < deck.length; i++)
    assert.notEqual(deck[i].value, deck[i - 1].value);
});

test("friendly large numbers unlock without introducing difficult descendants", () => {
  const bank = (year) => questionBank(year, 100).map((q) => q.value);
  for (const n of [32, 100, 200, 500]) assert.ok(bank(2).includes(n));
  for (const n of [160, 300, 1000]) assert.ok(bank(3).includes(n));
  for (const n of [128, 360, 600]) assert.ok(bank(4).includes(n));
  assert.ok(!bank(2).includes(90)); // 90 → 45 → 9 needs the threes.
  assert.ok(!bank(3).includes(770)); // 770 → 77 needs 7 × 11.
  assert.ok(!bank(6).includes(910)); // 910 → 91 needs 7 × 13.
  assert.ok(bank(7).includes(910));
  const big = questionBank(3, 100).find((q) => q.value === 1000);
  assert.equal(big.workload, 5);
  assert.ok(big.recognition < difficultyOf(77));
  assert.ok(big.grade > big.recognition);
  assert.ok(big.complexity > big.recognition);
});

test("every eligible split stays within the year's prime and recognition limits", () => {
  const largestPrime = { 2: 7, 3: 11, 4: 11, 5: 11, 6: 19, 7: 23, 8: 29 };
  for (let year = 2; year <= 8; year++) {
    for (const q of questionBank(year, 100)) {
      for (let d = 2; d <= q.value; d++) {
        if (q.value % d) continue;
        if (isPrime(d)) assert.ok(d <= largestPrime[year]);
        else {
          assert.ok(difficultyOf(d) <= waveCeiling(year, 100));
          if (year === 2) assert.ok(d % 2 === 0 || d % 5 === 0);
          if (year === 3) assert.ok(d % 2 === 0 || d % 3 === 0 || d % 5 === 0);
        }
      }
    }
  }
});

test("history survives reloads by year and only records played cards", () => {
  const saved = new Map();
  const browser = {
    localStorage: {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    },
  };
  const seen = new Set();
  for (let i = 0; i < questionBank(3, 1).length; i++) {
    const history = new QuestionHistory(browser);
    assert.deepEqual(history.forYear(2), []);
    const game = new Waves(3, seeded(7), 1, history);
    assert.equal(history.forYear(3).length, i);
    const n = game.next(new Set()).question.value;
    assert.ok(!seen.has(n));
    seen.add(n);
  }
});

test("blocked storage still allows varied restarts and oldest-first recycling", () => {
  const history = new QuestionHistory({
    get localStorage() {
      throw new Error("blocked");
    },
  });
  const random = seeded(42);
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const game = new Waves(2, random, 1, history);
    const n = game.next(new Set()).question.value;
    assert.ok(!seen.slice(-6).includes(n));
    seen.push(n);
  }
  assert.equal(history.forYear(2).length, questionBank(2, 1).length);
});

test("fresh games mix strategies without forcing rare Year 5 questions", () => {
  const random = seeded(12);
  const counts = new Map();
  let variety = 0;
  for (let i = 0; i < 500; i++) {
    const deck = createWaveDeck(5, 1, [], random);
    variety += new Set(deck.map((q) => q.strategy)).size;
    for (const { value } of deck)
      counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  assert.ok(variety / 500 > 4);
  assert.ok(Math.max(...counts.values()) < 100);
});

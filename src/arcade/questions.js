// England's programmes of study specify primary tables by year. KS3 spans
// Years 7–9; the two secondary decks here are a game progression within KS3.
// Reference: RobinL/maths-game-problem-generator, national_curriculum.md.
export const defaultYear = 3;
export const years = {
  2: "Use the 2, 5 and 10 tables, halving and round numbers.",
  3: "Add the 3, 4 and 8 tables and split larger multiples of 10.",
  4: "Use all tables up to 12 × 12 and combine them in steps.",
  5: "Use factor pairs, primes, squares and cubes to split larger numbers.",
  6: "Combine familiar factors and use place value to split numbers in steps.",
  7: "Build prime factorisations using divisibility and powers.",
  8: "Use longer prime factorisations, powers and occasional unfamiliar pairs.",
};

// This is a game-tuning scale, not a statutory attainment score.
// Score the least demanding way to recognise a factor pair.
const cues = { 10: 14, 5: 25, 2: 29, 3: 37, 4: 41, 9: 43, 11: 48 };

export function difficultyOf(n) {
  // The first split can be obvious even for a large number. The bank
  // separately checks the difficulty of what remains after that split.
  let best = Infinity;
  if (n >= 20 && n % 10 === 0) best = n % 100 === 0 ? 8 : n <= 120 ? 9 : 12;
  if (n >= 4 && n % 2 === 0)
    best = Math.min(
      best,
      n <= 40 ? 11 : n <= 100 ? 18 : 26 + Math.log2(n / 100),
    );
  if (n >= 10 && n % 5 === 0)
    best = Math.min(best, n === 125 ? 12 : n <= 100 ? 17 : 25);
  for (let a = 2; a * a <= n; a++) {
    if (n % a) continue;
    const b = n / a;
    if (b <= 12) {
      let recall = a + 1.7 * b - 4;
      if ([2, 5, 10].some((k) => k === a || k === b)) recall *= 0.58;
      if (a === b) recall *= 0.8;
      best = Math.min(best, recall);
    }
    // Either side may reveal the pair, e.g. the final zero in 350.
    for (const [d, q] of [
      [a, b],
      [b, a],
    ]) {
      const recognition = cues[d] ?? (d <= 12 ? 59 + d : 82 + d / 2);
      const quotient = 2.5 * Math.log2(q);
      const familiar = q % 10 === 0 || (q & (q - 1)) === 0;
      const awkward = q > 12 && isPrime(q);
      best = Math.min(
        best,
        recognition + quotient - (familiar ? 6 : 0) + (awkward ? 9 : 0),
      );
    }
  }
  return Number.isFinite(best)
    ? Math.max(1, Math.min(100, Math.round(best)))
    : 0;
}

// Prefer familiar divisibility cues and smaller quotients when suggesting a split.
export function factorHints(n) {
  const pairs = [];
  for (let a = 2; a * a <= n; a++) {
    if (n % a) continue;
    const b = n / a;
    const rank = (d, q) => {
      const cue = { 10: 0, 2: 1, 5: 2, 3: 3, 9: 3, 4: 4, 8: 5 };
      return (cue[d] ?? (d <= 12 ? 6 : 10)) * 100 + q;
    };
    pairs.push({ a, b, score: Math.min(rank(a, b), rank(b, a)) });
  }
  return pairs
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map(({ a, b }) => a + " × " + b);
}

export function isPrime(n) {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return n >= 2;
}

// A friendly opening move is only useful if the child can finish the job.
// Limit both the prime vocabulary and the length of a full factorisation.
const limits = {
  2: { max: 500, cap: 12, largestPrime: 7, factors: 5 },
  3: { max: 1000, cap: 25, largestPrime: 11, factors: 6 },
  4: { max: 1000, cap: 32, largestPrime: 11, factors: 7 },
  5: { max: 1200, cap: 49, largestPrime: 11, factors: 8 },
  6: { max: 1440, cap: 60, largestPrime: 19, factors: 9 },
  7: { max: 1600, cap: 85, largestPrime: 23, factors: 9 },
  8: { max: 1800, cap: 100, largestPrime: 29, factors: 9 },
};

function strategy(n) {
  if (n % 10 === 0) return "place value";
  if ((n & (n - 1)) === 0) return "doubling";
  if (Number.isInteger(Math.sqrt(n))) return "square";
  if (Number.isInteger(Math.cbrt(n))) return "cube";
  if (n % 5 === 0) return "fives";
  if (n % 2 === 0) return "halving";
  if (n % 3 === 0) return "threes";
  return "factor pair";
}

// Build profiles once in ascending order. Both halves of every possible
// split already have profiles, so this covers every descendant recursively.
const profiles = [];
const maxValue = Math.max(...Object.values(limits).map((l) => l.max));
for (let n = 2; n <= maxValue; n++) {
  const recognition = difficultyOf(n);
  // No route through an early question should require e.g. 7 × 11.
  let minYear =
    !recognition || n % 2 === 0 || n % 5 === 0 ? 2 : n % 3 === 0 ? 3 : 4;
  let complexity = 0,
    workload = 0,
    largestPrime = n;
  for (let a = 2; a * a <= n; a++) {
    if (n % a) continue;
    const left = profiles[a],
      right = profiles[n / a];
    minYear = Math.max(minYear, left.minYear, right.minYear);
    complexity = Math.max(complexity, left.peak, right.peak);
    workload = left.workload + right.workload + 1;
    largestPrime = Math.max(left.largestPrime, right.largestPrime);
  }
  const peak = Math.max(recognition, complexity);
  // Workload counts binary splits. Allow extra time for a long chain or
  // a more demanding follow-up, even if the opening move is easy.
  const grade =
    Math.round((recognition + peak) / 2) + 3 * Math.max(0, workload - 1);
  profiles[n] = {
    value: n,
    recognition,
    complexity,
    workload,
    largestPrime,
    peak,
    grade,
    minYear,
    strategy: strategy(n),
  };
}

export function questionBank(year, wave) {
  const limit = limits[year];
  const ceiling = waveCeiling(year, wave);
  const maxFactors = Math.min(
    limit.factors,
    Math.min(6, 2 + year) + Math.floor((wave - 1) / 2),
  );
  return profiles.filter(
    (q) =>
      q.minYear <= year &&
      q.workload &&
      q.value <= limit.max &&
      q.peak <= ceiling &&
      q.largestPrime <= limit.largestPrime &&
      q.workload < maxFactors &&
      // Full answers create one orbit per copy of the final prime.
      q.value / q.largestPrime <= 256,
  );
}

export function waveCeiling(year, wave) {
  const cap = limits[year].cap;
  return Math.min(cap, Math.ceil(cap * 0.7) + wave - 1);
}

export function spawnInterval(year, wave) {
  // Approaches a floor, so later waves stay playable however long the run.
  return (7 + 6 / (1 + (wave - 1) * 0.06)) / (1 + Math.max(0, year - 3) * 0.09);
}

export function answerWindow(grade, ceiling) {
  return (
    15 + 45 * Math.max(0, Math.min(1, (grade - 1) / Math.max(1, ceiling - 1)))
  );
}

export const waveSize = 6;

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function createWaveDeck(
  year,
  wave,
  recent = [],
  random = Math.random,
  size = waveSize,
) {
  const pool = questionBank(year, wave);
  const age = new Map(recent.map((value, i) => [value, i]));
  const selected = [];
  const used = new Set();
  const strategies = new Set();
  while (selected.length < size) {
    if (used.size === pool.length) {
      used.clear();
      for (const q of selected.slice(-Math.min(5, pool.length - 1)))
        used.add(q);
    }
    const available = pool.filter((q) => !used.has(q));
    const fresh = available.filter((q) => !age.has(q.value));
    // Fill from unseen questions first. Once exhausted, shuffle among
    // the oldest third so the next pass isn't a replay of the first.
    const choices = fresh.length
      ? fresh
      : available
          .sort((a, b) => age.get(a.value) - age.get(b.value))
          .slice(0, Math.ceil(available.length / 3));
    shuffle(choices, random);
    const opening = selected.length % waveSize === 0;
    if (opening) strategies.clear();
    // Prefer variety within a small random sample. Searching the whole
    // bank for a missing strategy would overplay rare cubes and squares.
    const sample = choices.slice(0, pool.length < 30 ? 2 : 4);
    const question = opening
      ? sample.reduce((a, b) => (a.grade < b.grade ? a : b))
      : (sample.find((q) => !strategies.has(q.strategy)) ?? sample[0]);
    selected.push(question);
    used.add(question);
    strategies.add(question.strategy);
    age.set(question.value, recent.length + selected.length);
  }
  const ceiling = Math.max(...selected.map((q) => q.grade));
  if (selected[0]?.grade === ceiling) {
    const easier = selected.findIndex(
      (q) =>
        q.grade < ceiling &&
        recent.includes(q.value) === recent.includes(selected[0].value),
    );
    if (easier > 0)
      [selected[0], selected[easier]] = [selected[easier], selected[0]];
  }
  return selected.map(({ value, grade, strategy }) => ({
    value,
    grade,
    strategy,
    ceiling,
    year,
  }));
}

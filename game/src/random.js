// A small seeded generator (mulberry32). One seed gives one game, so a
// screenshot scene can be replayed exactly and a bug can be re-run.

export function makeRandom(seed) {
  let state = seed | 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one entry from a weighted table, using the same stream every time. */
export function pickWeighted(random, table) {
  let total = 0;
  for (let i = 0; i < table.length; i += 1) total += table[i].weight;
  let roll = random() * total;
  for (let i = 0; i < table.length; i += 1) {
    roll -= table[i].weight;
    if (roll <= 0) return table[i].kind;
  }
  return table[table.length - 1].kind;
}

/** A number in [min, max) from the stream. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** A whole number in [min, max] from the stream. */
export function intRange(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

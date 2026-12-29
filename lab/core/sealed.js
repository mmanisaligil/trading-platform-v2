// The exam nobody has seen. Loaders cut at these moments, and nothing in lab/ has
// an option to go past them. Opening them is the user's decision, once per theory.
export const SEALED = Object.freeze({
  stocks: Date.UTC(2025, 0, 1),
  crypto: Date.UTC(2026, 8, 4),
});

/** find = look for the effect, confirm = check it. [from, to) in UTC ms. */
export const PERIODS = Object.freeze({
  stocks: Object.freeze({ find: [Date.UTC(2016, 0, 1), Date.UTC(2022, 0, 1)], confirm: [Date.UTC(2022, 0, 1), SEALED.stocks] }),
  stocksLong: Object.freeze({ find: [Date.UTC(1976, 0, 1), Date.UTC(2016, 0, 1)], confirm: [Date.UTC(2016, 0, 1), SEALED.stocks] }),
  crypto: Object.freeze({ find: [Date.UTC(2019, 0, 1), Date.UTC(2024, 0, 1)], confirm: [Date.UTC(2024, 0, 1), SEALED.crypto] }),
});

// The end of the paper book. The ledger is a finished record and is never edited, so it doesn't say that the book has
// ended. The panel takes that from here and from nowhere else (docs/PAPER-TEST-PROTOCOL.md, Amendment 2).

export const BOOK = Object.freeze({
  id: 'paper-v1',
  tf: '4h',                        // the only timeframe that was ever on a paper book
  endedOn: '2026-12-31',           // null while it runs
  endedBy: 'the user',
});

/** Is a paper book running now? S1 and S2 can only be paper signals while one is. */
export const BOOK_RUNS = BOOK.endedOn === null;

/** The day the book of a ledger ended, or null. */
export const endOf = (id) => (id === BOOK.id ? BOOK.endedOn : null);

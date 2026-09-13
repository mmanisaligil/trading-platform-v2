// A tiny shared store: one state object, shallow-merge updates, synchronous
// subscribers. Enough for app-wide status (exchange link, ledger) without a
// framework; screens subscribe on mount and unsubscribe on unmount.

export function createStore(initial) {
  let state = { ...initial };
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      for (const fn of subs) fn(state);
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

// A screen's saved settings: one localStorage key per screen (`ss.<screen>.prefs.v1`).
// Storage can be blocked or hold junk; a screen then simply starts from its defaults.

export function createPrefs(key) {
  return {
    load() { try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; } },
    save(p) { try { localStorage.setItem(key, JSON.stringify(p)); } catch { /* storage blocked */ } },
  };
}

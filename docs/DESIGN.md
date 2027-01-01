# Panel design guide

The rules for `src/ui/`. Only decisions the user has made or approved are listed here.
Proposals live in the session that makes them until the user rules on them.

## Identity

The dark ops-console look is the user's own design from v0.7/v0.8 and is kept on purpose:
Orbitron for titles, Rajdhani for interface text, Share Tech Mono for data, cyan and green
on near-black. Improve the panel within it. Where a general design rule conflicts with it,
name the conflict and let the user decide.

## Product rules

- **Import, never copy.** The panel shows what the engine and the scenarios say, through
  `src/live/evaluate.js`. It never holds its own copy of a rule or a threshold.
- **No score headline.** Scenarios are veto plus geometry. A score is telemetry.
- **Parked and retired scenarios are research**, never signals.
- **Read-only.** There is no order path. Paper data is read from the ledger and never written.

## Approved 2026-12-28 (hygiene audit)

- **A setup below the minimum risk is not a signal.** Mark it in words and a glyph as well
  as colour: "below the minimum risk", refused by the paper book. Read the threshold from
  the simulator (`src/ui/recon/min-risk.js`). Show no reward figure beside it, because a
  tiny risk is what makes the reward look large. A limit entry at or past the stop is refused
  in the same way, with its own words: "entry beyond stop" (2027-01-01).
- **Colours live in `src/ui/styles/tokens.css` only.** For a tint use the channel tokens:
  `rgb(var(--cyan-rgb) / 0.08)`. A canvas reads the tokens too.
- **Fonts are served from the project** (`src/ui/fonts/`, licences beside them). Nothing is
  loaded from another site.
- **Saved preferences go through `src/ui/lib/prefs.js`** under the existing `ss.*` keys.
- **Check before deleting a class.** Many are built at run time, such as `pip-${…}`.

## Approved 2026-12-28 (TradeRecon as the pattern for the other screens)

- **The answer comes first.** The question a screen is opened with is answered in words
  beside its title, with what the answer rests on: which bar, how many pairs, what failed.
  A negative ("no paper signal") is claimed only when everything it covers was read.
- **Order follows the task.** What decides comes before context, and market data comes last.
  Request counters and the legend go to the foot.
- **Old data stays and says that it is old.** A failure names what failed and offers a retry.
- **Contrast:** text at least 4.5:1, glyphs and control edges at least 3:1 (`tokens.css`).
- **Text sizes:** `--fs-label` 11 px is the smallest, `--fs-data` 12 px, `--fs-answer` 16 px.
- **Controls:** 28 px high in a toolbar, one filled main button, buttons in words, and one
  filled segment for the timeframe in force.
- **Keyboard:** every action has a focusable control and a visible focus ring. A repaint
  gives focus back (`repaint` and `keepFocus` in `src/ui/lib/html.js`).
- **Width:** nothing is cut off at 1440 px, 1024 px or 200% zoom. A wide table scrolls
  sideways with its first column fixed.

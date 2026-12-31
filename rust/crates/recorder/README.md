# The recorder

Stores what nobody archives: liquidations of all Binance USDT-M contracts, best prices and 20 levels of depth for 20 coins and 15 US stock contracts,
and IEX prices of the same stocks if switched on. Read-only: public streams and GET requests.

- **What the files hold,** how they are read, what is thinned out: top of [`src/format.rs`](src/format.rs).
- **Which contracts:** top of [`src/contracts.rs`](src/contracts.rs).
- **What counts as a gap:** top of [`src/keeper.rs`](src/keeper.rs).
- **Every time and limit:** [`src/pace.rs`](src/pace.rs).

## Running it

```bash
cargo build -r -p recorder
recorder start  --into <data>/recorded [--iex <project>]   # hidden, until it is stopped
recorder status --into <data>/recorded                     # since when, what, last gap, disk. Code 1 if something is wrong
recorder check 2026-12-31 --into <data>/recorded           # reads a day back. Code 1 if a gap wasn't written down
recorder stop   --into <data>/recorded
```

- **Copy both programs** (`recorder.exe`, `recorder-hidden.exe`) out of `target/` first. Windows can't replace a program that runs, so the next build would fail.
- **No window, ever.** `recorder-hidden.exe` has no console. `start` starts it, and so can a task after a reboot, with the words that follow `start`.
- **A new version:** `stop`, copy, `start`. That costs a gap of a few seconds, which is written down.
- **One recorder per folder.** A second one refuses to start.
- **It stops by itself** when less than 50 GB are free, or when the disk refuses a write. `status` says why.
- **`--iex`** asks Alpaca's snapshots with one request every ten seconds while IEX is open, 6 of the 200 a minute that all programs with these keys share. It opens no
  stream, because a free account has only one. After a refusal it waits five minutes.
- **Traffic:** about 25 GB a day come in on eight connections, about 1 GB a day is kept. While a large download fills the line, prices arrive late. A group that is more
  than 5 s late asks for a quarter of the traffic for a while. `status` shows it, and it is in the journal.
- **After a reboot** nothing starts it yet. A Windows task that runs `recorder-hidden.exe` with the words that follow `start`, at log on and again every five minutes,
  would do. One that is started while another runs ends by itself at once.

## Tests

`cargo test -p recorder` runs it against a made-up Binance on this PC: cuts, silence, garbled messages, midnight, a kill, a full disk. A test compares every
message that the server sent in a watched stretch with the files. One more talks to the real Binance for a minute:
`cargo test -p recorder --test records real_binance -- --ignored --nocapture`.

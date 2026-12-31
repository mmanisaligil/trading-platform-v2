# Trading Platform in Rust

The plan, with what each part owns: [docs/RUST-TAURI-PLAN.md](../docs/RUST-TAURI-PLAN.md). Phase 0 is built: the workspace, the
number library `jsnum`, and the checks. Every other part is an empty shell that already lists its libraries.

Run these from this folder:

```bash
cargo test                          # everything except the desktop window
cargo clippy --all-targets          # the linter
cargo build -p app                  # the desktop window, from phase 1 on
node oracle/jsnum.mjs --check       # is the saved comparison file still what Node says?
```

- **Node 22.14.0 is the reference.** Scripts in `oracle/` save what the JavaScript answers, and the Rust tests compare with it.
  Never edit a saved answer.
- **When a number case fails,** the test names a command that finds the first difference.
- **Who may use whom** is a table in `checks/src/lib.rs`. A new dependency has to be added there too.
- **The compiler version** is written in `Cargo.toml` and checked by a test. A `rust-toolchain.toml` would make rustup install a
  second copy.
- **`Cargo.lock` fixes every library.** Update it in one session at a time, and never while a Rust test is locked.
- Builds use four jobs (`.cargo/config.toml`), so other work on this PC keeps some processor time.

//! The recorder without a console: Windows never opens a window for this program, whoever starts it.
//! `recorder start` uses it, and a task after a reboot can.

#![windows_subsystem = "windows"]

use std::process::ExitCode;

use recorder::command::{options, record};

fn main() -> ExitCode {
    let words: Vec<String> = std::env::args().skip(1).collect();
    // Nobody sees an error here. `recorder status` tells why it stopped, and `recorder run` shows why it can't start.
    match options(&words).and_then(record) {
        Ok(_) => ExitCode::SUCCESS,
        Err(_) => ExitCode::FAILURE,
    }
}

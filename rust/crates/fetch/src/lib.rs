//! Downloads for the lab, after the JavaScript downloaders: the same files, byte for byte, from the same answers.
//!
//! They go as far as the JavaScript ones do. Most end at the sealed date. Macro series and five-minute bars go past it, and
//! `store` cuts them while reading.
//!
//! A file that exists stays as it is unless the caller asks to replace it, because finished tests were judged on it. Every
//! file is written beside its place and then moved there, so an interrupted run leaves no half file. Run it again and it
//! goes on where it stopped.

mod alpaca;
mod binance;
mod cboe;
mod folder;
mod fred;
mod history;
mod iex;
mod js;
mod long;
mod map;
mod outside;
mod zip;

pub use binance::Kind;
pub use folder::Folder;
pub use map::Table;
pub use outside::{Internet, Outside, Turns};

/// What a download works with.
pub struct Fetch<'a, O> {
    pub outside: &'a O,
    pub folder: &'a Folder,
    /// Gets a line of progress now and then.
    pub say: &'a dyn Fn(&str),
}

/// Names that didn't work. The others are saved.
fn all_done(what: &str, failed: &[String]) -> Result<(), String> {
    if failed.is_empty() {
        return Ok(());
    }
    Err(format!(
        "{} {what} failed, run it again: {}",
        failed.len(),
        failed.join("; ")
    ))
}

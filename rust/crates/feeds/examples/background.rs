//! Prints the figures of the Macro screen as the window gets them, from the real sources.
//!
//! `cargo run --release -p feeds --example background -- <project folder>`

#[tokio::main]
async fn main() {
    let project = std::env::args_os().nth(1).unwrap_or_else(|| ".".into());
    let background = feeds::background::Background::new(project.as_ref());
    println!("{}", background.figures(false).await);
}

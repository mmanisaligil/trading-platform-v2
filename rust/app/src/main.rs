//! The desktop window and its short list of commands.
//!
//! The page comes from inside the program. It can ask for the commands below and nothing else
//! (`capabilities/main.json`), it can't leave, and it can't open another window. Nothing here places, changes or
//! reads an order, a position or an account.

// Without this a console window opens beside the program.
#![cfg_attr(not(any(debug_assertions, test)), windows_subsystem = "windows")]

mod project;
mod stocks;

use std::path::{Path, PathBuf};

use feeds::{
    alpaca::{Alpaca, Day, Moment, PageToken, Problem, Tickers},
    background::Background,
    binance::Binance,
};
use tauri::{
    AppHandle, Manager, State, Url, WebviewUrl, WebviewWindowBuilder,
    ipc::Response,
    webview::{Color, NewWindowResponse},
};

/// What the commands work with, or why there is nothing to work with.
struct Desk(Result<(PathBuf, Alpaca, Background), String>);

impl Desk {
    fn open() -> Desk {
        let program = std::env::current_exe().ok();
        let folder = project::find(program.as_deref(), std::env::var_os(project::VARIABLE));
        Desk(folder.map(|folder| {
            let (alpaca, background) = (Alpaca::new(&folder), Background::new(&folder));
            (folder, alpaca, background)
        }))
    }

    fn alpaca(&self) -> Result<&Alpaca, String> {
        self.0.as_ref().map(|(_, alpaca, _)| alpaca).map_err(Clone::clone)
    }

    fn folder(&self) -> Result<&Path, String> {
        self.0
            .as_ref()
            .map(|(folder, ..)| folder.as_path())
            .map_err(Clone::clone)
    }
}

/// The answer goes to the page as it is, or as a sentence that says why there is none.
fn hand_over(answer: Result<String, Problem>) -> Result<Response, String> {
    answer.map(Response::new).map_err(|problem| problem.to_string())
}

#[tauri::command]
async fn calendar(desk: State<'_, Desk>, start: Day, end: Day) -> Result<Response, String> {
    hand_over(desk.alpaca()?.calendar(&start, &end).await)
}

#[tauri::command]
async fn snapshots(desk: State<'_, Desk>, symbols: Tickers) -> Result<Response, String> {
    hand_over(desk.alpaca()?.snapshots(&symbols).await)
}

#[tauri::command]
async fn bars(
    desk: State<'_, Desk>,
    symbols: Tickers,
    start: Moment,
    end: Moment,
    page_token: Option<PageToken>,
) -> Result<Response, String> {
    hand_over(desk.alpaca()?.bars(&symbols, &start, &end, page_token.as_ref()).await)
}

#[tauri::command(async)]
fn paper_ledger(desk: State<'_, Desk>) -> Result<Response, String> {
    project::ledger(desk.folder()?).map(Response::new)
}

#[tauri::command(async)]
fn map_results(desk: State<'_, Desk>) -> Result<Response, String> {
    project::map_results(desk.folder()?).map(Response::new)
}

#[tauri::command(async)]
fn recorder_status(desk: State<'_, Desk>) -> Result<Response, String> {
    project::recorder_status(desk.folder()?).map(Response::new)
}

/// The figures of the Macro screen. `again`: the user asks once more for those that failed.
#[tauri::command]
async fn macro_figures(desk: State<'_, Desk>, again: bool) -> Result<Response, String> {
    let (.., background) = desk.0.as_ref().map_err(Clone::clone)?;
    Ok(Response::new(background.figures(again).await))
}

/// The panel is one page. Its screens are the part after `#`.
fn is_the_panel(url: &Url) -> bool {
    url.as_str().split('#').next() == Some("http://tauri.localhost/")
}

/// The two hosts the page itself may use, while the crypto screens still read prices there. The content policy in
/// `tauri.conf.json` names them too.
///
/// The policy isn't enough on its own: when the window refuses to leave, WebView2 has already sent the first
/// request. With this list it can't find any other host. Calls between browsers (WebRTC) go past both, so they get
/// a rule of their own. The first argument is Tauri's default, which would otherwise be lost.
const BROWSER_ARGUMENTS: &str = concat!(
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection ",
    "--webrtc-ip-handling-policy=disable_non_proxied_udp ",
    "--host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE fapi.binance.com, EXCLUDE fstream.binance.com\"",
);

/// Starts the panel with the stock hub's JavaScript answers instead of the ones from Rust: the way back while the two
/// are compared. `src/adapters/host.js` reads the mark.
const STOCKS_IN_JAVASCRIPT: &str = "--stocks-in-javascript";
const THE_MARK: &str = "window.__STOCKS_IN_JAVASCRIPT__ = true;";

fn open_window(app: &AppHandle) -> tauri::Result<()> {
    let mut window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default());
    if std::env::args_os().skip(1).any(|a| a == STOCKS_IN_JAVASCRIPT) {
        window = window.initialization_script(THE_MARK);
    }
    window
        .title("Trading Platform")
        .inner_size(1440.0, 900.0)
        .min_inner_size(800.0, 600.0)
        .center()
        .background_color(Color(2, 5, 8, 255)) // --bg0, so the window doesn't flash white
        .theme(Some(tauri::Theme::Dark))
        .zoom_hotkeys_enabled(true)
        .additional_browser_args(BROWSER_ARGUMENTS)
        .on_navigation(is_the_panel)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map(|_| ())
}

fn main() {
    tauri::Builder::default()
        // First, so that a second copy leaves before it does anything.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(Desk::open())
        .manage(Binance::default())
        .invoke_handler(tauri::generate_handler![
            calendar,
            snapshots,
            bars,
            paper_ledger,
            map_results,
            recorder_status,
            macro_figures,
            stocks::trading_days,
            stocks::stock_recon,
            stocks::stock_watch,
            stocks::ticket_contract,
            stocks::last_price,
            stocks::ticket_levels,
            stocks::ticket_plan,
        ])
        .setup(|app| Ok(open_window(app.handle())?))
        .run(tauri::generate_context!())
        .expect("the window opens");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_window_stays_on_the_panel() {
        let stays = |url: &str| is_the_panel(&url.parse().unwrap());
        for good in [
            "http://tauri.localhost",
            "http://tauri.localhost/",
            "http://tauri.localhost/#/watchdog/BTCUSDT/4h",
        ] {
            assert!(stays(good), "{good}");
        }
        for bad in [
            "https://example.com/",
            "https://tauri.localhost/",
            "http://tauri.localhost:8080/",
            "http://tauri.localhost.example.com/",
            "http://someone@tauri.localhost/",
            "http://tauri.localhost/other",
            "http://tauri.localhost/?x=1",
            "http://ipc.localhost/",
            "file:///C:/Windows/win.ini",
            "data:text/html,x",
            "javascript:1",
            "about:blank",
        ] {
            assert!(!stays(bad), "{bad}");
        }
    }
}

//! Declares the page's commands. Once declared, a command works only if `capabilities/main.json` allows it.

fn main() {
    println!("cargo:rerun-if-changed=../../dist");
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "calendar",
            "snapshots",
            "bars",
            "paper_ledger",
            "map_results",
            "recorder_status",
            "macro_figures",
            "trading_days",
            "stock_recon",
            "stock_watch",
            "ticket_contract",
            "last_price",
            "ticket_levels",
            "ticket_plan",
        ])),
    )
    .expect("the window's settings are valid");
}

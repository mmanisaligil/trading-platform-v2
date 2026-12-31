//! The project folder: where `.env` and `paper/ledger.json` are. The page can't see it or change it.
//!
//! Started by a double-click, the program looks upwards from its own file. It passes over worktrees, because their
//! ledger is an old copy and they have no keys. `TRADING_PLATFORM_DIR` names another folder.

use std::{
    collections::BTreeMap,
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};

use serde::de::IgnoredAny;

pub const VARIABLE: &str = "TRADING_PLATFORM_DIR";

pub fn find(program: Option<&Path>, setting: Option<OsString>) -> Result<PathBuf, String> {
    if let Some(folder) = setting.filter(|s| !s.is_empty()).map(PathBuf::from) {
        return if folder.is_dir() {
            Ok(folder)
        } else {
            Err(format!("project folder not found: {VARIABLE} doesn't name a folder"))
        };
    }
    program
        .into_iter()
        .flat_map(Path::ancestors)
        .find(|folder| is_main_checkout(folder))
        .map(Path::to_owned)
        .ok_or_else(|| {
            format!("project folder not found: keep the program inside it and use a shortcut, or set {VARIABLE}")
        })
}

/// In a worktree `.git` is a file, not a folder.
fn is_main_checkout(folder: &Path) -> bool {
    folder.join(".git").is_dir() && folder.join("tools/paper/book.js").is_file()
}

/// The paper ledger as it is on disk, once it is known to be whole.
pub fn ledger(project: &Path) -> Result<String, String> {
    let text = fs::read_to_string(project.join("paper").join("ledger.json")).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => "paper/ledger.json is missing from the project folder",
        std::io::ErrorKind::InvalidData => DAMAGED,
        _ => "the ledger file can't be read",
    })?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
    match serde_json::from_str::<BTreeMap<String, IgnoredAny>>(text) {
        Ok(_) => Ok(text.to_owned()),
        Err(_) => Err(DAMAGED.to_owned()),
    }
}

const DAMAGED: &str = "the ledger file is damaged or was being written";

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("trading-platform-app-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn a_worktree_is_passed_over_for_the_main_checkout() {
        let main = folder("find").join("main");
        let worktree = main.join(".claude/worktrees/some-name");
        for checkout in [&main, &worktree] {
            fs::create_dir_all(checkout.join("tools/paper")).unwrap();
            fs::write(checkout.join("tools/paper/book.js"), "").unwrap();
        }
        fs::create_dir_all(main.join(".git")).unwrap();
        fs::write(worktree.join(".git"), "gitdir: elsewhere").unwrap();
        for program in [
            worktree.join("rust/target/release/trading-platform.exe"),
            main.join("rust/target/release/trading-platform.exe"),
        ] {
            assert_eq!(find(Some(&program), None).unwrap(), main);
        }
        let outside = main.parent().unwrap().join("trading-platform.exe");
        assert!(find(Some(&outside), None).unwrap_err().contains(VARIABLE));
        assert!(find(None, Some("".into())).is_err());
        assert_eq!(find(Some(&outside), Some(worktree.clone().into())).unwrap(), worktree);
        let missing = main.join("missing");
        let message = find(Some(&outside), Some(missing.into())).unwrap_err();
        assert!(
            !message.contains("missing"),
            "the message doesn't show a path: {message}"
        );
        fs::remove_dir_all(main.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_missing_or_damaged_ledger_says_so_and_a_good_one_is_untouched() {
        let project = folder("ledger");
        assert!(
            ledger(&project)
                .unwrap_err()
                .starts_with("paper/ledger.json is missing")
        );
        fs::create_dir_all(project.join("paper")).unwrap();
        let file = project.join("paper/ledger.json");
        for bad in [&b""[..], b"{\"book\":", b"[]", b"\xff\xfe{}"] {
            fs::write(&file, bad).unwrap();
            assert_eq!(ledger(&project).unwrap_err(), DAMAGED);
        }
        fs::write(&file, "\u{feff}{ \"r\": -1.50 }").unwrap();
        assert_eq!(ledger(&project).unwrap(), "{ \"r\": -1.50 }");
        fs::remove_dir_all(project).unwrap();
    }
}

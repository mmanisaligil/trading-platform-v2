//! An answer belongs to committed sources and to a list that only grows. Git is asked for both, and nothing is changed.

use std::{fs, path::Path, process::Command};

const ANSWERS: &str = "map/answers.jsonl";
/// Folders and files under `rust/` that no answer can depend on, besides the parts that `build.rs` names.
const APART: [&str; 4] = ["rust/app", "rust/checks", "rust/oracle", "rust/README.md"];

/// The commit that an answer asked now belongs to. Refuses when the list on disk doesn't begin with the committed one, and
/// when something that the answer depends on isn't committed.
pub fn commit(root: &Path) -> Result<String, String> {
    let committed = git(root, &["show", &format!("HEAD:./{ANSWERS}")])
        .map_err(|e| format!("commit {ANSWERS} with the frozen register before asking ({e})"))?;
    let here = fs::read_to_string(root.join(ANSWERS)).map_err(|e| format!("{ANSWERS}: {e}"))?;
    let plain = |text: &str| text.replace("\r\n", "\n");
    if !plain(&here).starts_with(&plain(&committed)) {
        return Err(format!(
            "{ANSWERS} doesn't begin with the committed one: an answer was removed or changed. Get it back from Git"
        ));
    }
    let apart = (env!("APART").split(',').map(|part| format!("rust/crates/{part}")))
        .chain(APART.map(String::from))
        .chain([ANSWERS.to_owned()])
        .map(|path| format!(":(exclude){path}"));
    let mut words: Vec<String> = ["status", "--porcelain", "--untracked-files=all", "--", "rust", "map"]
        .map(String::from)
        .to_vec();
    words.extend(apart);
    let open = git(root, &words)?;
    if !open.is_empty() {
        return Err(format!("commit these first, the answer depends on them:\n{open}"));
    }
    Ok(git(root, &["rev-parse", "HEAD"])?.trim().to_owned())
}

fn git(root: &Path, words: &[impl AsRef<std::ffi::OsStr>]) -> Result<String, String> {
    let mut command = Command::new("git");
    command.arg("--no-optional-locks").arg("-C").arg(root).args(words);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::os::windows::process::CommandExt::creation_flags(&mut command, CREATE_NO_WINDOW);
    }
    let out = command.output().map_err(|e| format!("git: {e}"))?;
    if !out.status.success() {
        return Err(format!("git: {}", String::from_utf8_lossy(&out.stderr).trim()));
    }
    String::from_utf8(out.stdout).map_err(|e| format!("git: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_committed_sources_and_a_growing_list_get_an_answer() {
        let root = std::env::temp_dir().join(format!("map-git-{}", std::process::id()));
        for folder in ["map", "rust/crates/map-core/src", "rust/crates/recorder/src"] {
            fs::create_dir_all(root.join(folder)).unwrap();
        }
        let write = |file: &str, text: &str| fs::write(root.join(file), text).unwrap();
        let save = || {
            git(&root, &["add", "-A"]).unwrap();
            // Whatever this PC's own Git settings ask for: no signing, no hooks.
            let settings = ["user.name=Nobody", "user.email=nobody@example.invalid"];
            let quiet = ["commit.gpgsign=false", "core.hooksPath=none"];
            let mut words: Vec<&str> = settings.iter().chain(&quiet).flat_map(|s| ["-c", *s]).collect();
            words.extend(["commit", "-qm", "Made up"]);
            git(&root, &words).unwrap();
        };
        git(&root, &["init", "-q"]).unwrap();
        write("map/register.json", "{}");
        save();
        write(ANSWERS, "freeze\n");
        assert!(commit(&root).unwrap_err().contains("commit map/answers.jsonl"));
        write(ANSWERS, "freeze\none\n");
        save();
        let first = commit(&root).unwrap();
        assert_eq!(first.len(), 40);
        // New answers may wait for their commit, with either kind of line end.
        write(ANSWERS, "freeze\r\none\r\ntwo\r\n");
        assert_eq!(commit(&root).unwrap(), first);
        for bad in ["freeze\n", "freeze\nother\n", ""] {
            write(ANSWERS, bad);
            assert!(commit(&root).unwrap_err().contains("doesn't begin"), "{bad:?}");
        }
        write(ANSWERS, "freeze\none\ntwo\n");
        write("rust/crates/recorder/src/lib.rs", "// no answer depends on it");
        commit(&root).unwrap();
        for file in ["rust/crates/map-core/src/new.rs", "map/register.json"] {
            write(file, "changed");
            assert!(commit(&root).unwrap_err().contains(file), "{file}");
            save();
            assert_ne!(commit(&root).unwrap(), first);
        }
        let _ = fs::remove_dir_all(&root);
    }
}

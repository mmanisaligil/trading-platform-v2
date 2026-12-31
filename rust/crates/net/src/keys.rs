//! Reads the keys the way `tools/lib/env.js` does: the environment wins, then the project's own `.env`, then
//! the `.env` of the folder above. They are read again for every request, so a corrected file works at once.

use std::{fs, path::Path};

const ID: &str = "ALPACA_KEY_ID";
const SECRET: &str = "ALPACA_SECRET_KEY";

/// Not `Debug` on purpose, so that it can't be printed by accident.
pub(crate) struct Keys {
    pub id: String,
    pub secret: String,
}

/// Where a set variable is looked up. Tests pass their own, so that they can't pick up real keys.
pub(crate) type Environment = fn(&str) -> Option<String>;

pub(crate) fn environment(name: &str) -> Option<String> {
    std::env::var_os(name).map(|v| v.to_string_lossy().into_owned())
}

impl Keys {
    pub(crate) fn read(project: &Path, environment: impl Fn(&str) -> Option<String>) -> Option<Keys> {
        Some(Keys {
            id: one(project, &environment, ID)?,
            secret: one(project, &environment, SECRET)?,
        })
    }
}

/// One key by its name. A name that is set but empty stays empty, as in JavaScript, and counts as missing.
pub(crate) fn one(project: &Path, environment: impl Fn(&str) -> Option<String>, name: &str) -> Option<String> {
    let files = [project.join(".env"), project.join("..").join(".env")];
    let text = |file| fs::read(file).map_or_else(|_| String::new(), |b| String::from_utf8_lossy(&b).into_owned());
    environment(name)
        .or_else(|| files.into_iter().find_map(|file| value(&text(file), name)))
        .filter(|found| !found.is_empty())
}

/// `parseEnv` in `tools/lib/env.js`, for one name. The last line with that name counts.
fn value(text: &str, name: &str) -> Option<String> {
    let trim = |s: &str| -> String {
        s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
            .to_owned()
    };
    text.lines()
        .map(trim)
        .filter(|line| !line.starts_with('#'))
        .filter_map(|line| {
            let (key, value) = line.split_once('=')?;
            (trim(key) == name).then(|| trim(value))
        })
        .next_back()
        .map(|value| {
            let quoted = ['"', '\''].iter().any(|q| value.starts_with(*q) && value.ends_with(*q));
            if quoted {
                value.get(1..value.len() - 1).unwrap_or("").to_owned()
            } else {
                value
            }
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The same text through `parseEnv` gives these values (checked with Node when this was written).
    #[test]
    fn a_line_is_read_as_in_javascript() {
        let text =
            "\u{feff}A=1\r\n# B=no\n  C = two words  \nD=\"quoted\"\nE='single'\nF=a=b\nG=\"\nH=\nA=2\n=x\nI=\"half\n";
        let read = |name| value(text, name);
        assert_eq!(read("A").as_deref(), Some("2"));
        assert_eq!(read("B"), None);
        assert_eq!(read("C").as_deref(), Some("two words"));
        assert_eq!(read("D").as_deref(), Some("quoted"));
        assert_eq!(read("E").as_deref(), Some("single"));
        assert_eq!(read("F").as_deref(), Some("a=b"));
        assert_eq!(read("G").as_deref(), Some(""));
        assert_eq!(read("H").as_deref(), Some(""));
        assert_eq!(read("I").as_deref(), Some("\"half"));
    }

    #[test]
    fn the_environment_wins_then_the_project_then_the_folder_above() {
        let above = crate::alpaca::tests::folder("keys");
        let project = above.join("project");
        fs::create_dir_all(&project).unwrap();
        let read = |env: &[(&str, &str)]| {
            Keys::read(&project, |name| {
                env.iter().find(|(n, _)| *n == name).map(|(_, v)| (*v).to_owned())
            })
            .map(|k| (k.id, k.secret))
        };
        let pair = |a: &str, b: &str| Some((a.to_owned(), b.to_owned()));

        assert_eq!(read(&[]), None);
        fs::write(
            above.join(".env"),
            "ALPACA_KEY_ID=above-id\nALPACA_SECRET_KEY=above-secret\n",
        )
        .unwrap();
        assert_eq!(read(&[]), pair("above-id", "above-secret"));
        fs::write(project.join(".env"), "ALPACA_KEY_ID=own-id\n").unwrap();
        assert_eq!(read(&[]), pair("own-id", "above-secret"));
        assert_eq!(read(&[(ID, "shell-id")]), pair("shell-id", "above-secret"));
        assert_eq!(read(&[(ID, "")]), None, "set but empty counts as missing");
        fs::remove_dir_all(above).unwrap();
    }
}

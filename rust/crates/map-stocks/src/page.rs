//! Tables in Markdown.

use crate::errors::Mean;

#[derive(Default)]
pub struct Page(String);

impl Page {
    pub fn text(&mut self, text: &str) {
        self.0.push_str(&format!("{text}\n\n"));
    }

    /// Titles are separated by `|`. The first `left` columns are words, the others numbers. End it with [`Page::end`].
    pub fn table(&mut self, titles: &str, left: usize) {
        let columns = titles.split('|').count();
        let marks: Vec<&str> = (0..columns).map(|i| if i < left { "---" } else { "--:" }).collect();
        self.row(&titles.split('|').map(str::to_owned).collect::<Vec<_>>());
        self.0.push_str(&format!("|{}|\n", marks.join("|")));
    }

    pub fn row(&mut self, cells: &[String]) {
        let cells: Vec<&str> = cells.iter().map(|c| c.trim()).collect();
        self.0.push_str(&format!("| {} |\n", cells.join(" | ")));
    }

    pub fn end(&mut self) {
        self.0.push('\n');
    }

    pub fn done(self) -> String {
        format!("{}\n", self.0.trim_end())
    }
}

/// `+5.7 ± 2.0`, or a dash when there is no error to give.
pub fn with_error(m: Mean, digits: usize) -> String {
    if m.groups < 2 {
        return "–".into();
    }
    format!("{:+.digits$} ± {:.digits$}", m.mean, m.error)
}

/// A share in percent.
pub fn percent(part: usize, whole: usize) -> String {
    if whole == 0 {
        return "–".into();
    }
    format!("{:.1}%", 100.0 * part as f64 / whole as f64)
}

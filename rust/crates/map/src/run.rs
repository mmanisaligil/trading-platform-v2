//! What each command does. Everything is read and written below one folder, so that tests and rehearsals can use another.

use std::{fmt::Write, fs, path::PathBuf};

use lab_core::day::Day;
use map_core::{
    Description, Question, Register, Study, Way, Work,
    answers::{Answers, Log, Record},
    compare_fully,
    judge::{answer, coverage, mark},
    model::scored,
    page::{self, OVERVIEW, Results, State},
    register, study,
};

use crate::git;

pub struct Place {
    pub root: PathBuf,
    /// Made-up studies outside every repository: Git isn't asked.
    pub rehearsal: bool,
    pub studies: Vec<Box<dyn Study>>,
    pub descriptions: Vec<Box<dyn Description>>,
}

const HELP: &str = "map check                 reads the register and says what every question needs
map freeze                freezes the register, for good
map list                  every question and where it stands
map count <id>            moments, coverage and leaks, without any result
map ask <id>              the answer, written down for good
map page [id]             writes the pages again
map void <id> <reason>    takes a question out; it still counts for the length
map describe <id>         writes the page of something that is only described
map --rehearse <folder> ...   the same with made-up studies, outside the repository
";

pub fn run(place: &Place, words: &[&str]) -> Result<String, String> {
    match words {
        ["check"] => place.check(),
        ["freeze"] => place.freeze(),
        ["list"] => place.list(),
        ["count", id] => place.count(id),
        ["ask", id] => place.ask(id),
        ["page"] => place.pages(None),
        ["page", id] => place.pages(Some(id)),
        ["void", id, reason @ ..] if !reason.is_empty() => place.void(id, &reason.join(" ")),
        ["describe", id] => place.describe(id),
        _ => Ok(HELP.into()),
    }
}

/// The study's work, after every check that needs no result.
struct Ready<'a> {
    study: &'a dyn Study,
    work: Work,
    leaks: Vec<String>,
}

impl Place {
    fn register_file(&self) -> PathBuf {
        self.root.join("map/register.json")
    }

    fn read(&self) -> Result<Register, String> {
        let file = self.register_file();
        Register::parse(&fs::read_to_string(&file).map_err(|e| format!("{}: {e}", file.display()))?)
    }

    fn answers(&self) -> Answers {
        Answers::new(&self.root.join("map/answers.jsonl"))
    }

    fn page_file(&self, name: &str) -> PathBuf {
        self.root.join("docs/research/map").join(name)
    }

    fn check(&self) -> Result<String, String> {
        let register = self.read()?;
        self.answers().read()?.belongs_to(&register)?;
        let mut text = format!(
            "{} questions, {} only described. {}\nHash {}\n",
            register.questions.len(),
            register.described.len(),
            if register.frozen { "Frozen." } else { "Not frozen yet." },
            register.hash
        );
        for (family, share) in &register.shares {
            let length = register.length(*family);
            if length > 0 {
                let _ = writeln!(
                    text,
                    "{}: {length} questions share {}% false findings. The best needs p below {}%, the second below {}%",
                    family.name(),
                    share * 100.0,
                    percent(mark(1, length, *share)),
                    percent(mark(2, length, *share)),
                );
            }
        }
        Ok(text)
    }

    fn freeze(&self) -> Result<String, String> {
        let file = self.register_file();
        let text = fs::read_to_string(&file).map_err(|e| format!("{}: {e}", file.display()))?;
        let answers = self.answers();
        let register = Register::parse(&text)?;
        let frozen = register::freeze(&text, today())?;
        // The list comes first. If the program stops between the two, this can be repeated with the same register. The
        // other way round, a deleted list would look like that too.
        match answers.read()?.frozen() {
            None => answers.freeze(&register, today())?,
            Some(hash) if hash == register.hash => {}
            Some(_) => return Err("another register was frozen already. It can't be done twice".into()),
        }
        fs::write(&file, &frozen).map_err(|e| format!("{}: {e}", file.display()))?;
        Ok(format!(
            "Frozen: {} questions, hash {}. Commit both files in map/.\n",
            register.questions.len(),
            register.hash
        ))
    }

    fn list(&self) -> Result<String, String> {
        let (register, log) = (self.read()?, self.answers().read()?);
        let results = Results::new(&register, &log)?;
        let mut text = String::new();
        for (q, state) in &results.states {
            let state = match state {
                State::Open => "open".into(),
                State::Void(reason) => format!("void: {reason}"),
                State::NoAnswer(why) => format!("can't be answered: {why}"),
                State::Answered(both) => format!("{:?}", both.1.standing),
            };
            let study = if self.study(&q.id).is_some() {
                ""
            } else {
                " [no study yet]"
            };
            let _ = writeln!(text, "{:<8} {:<7} {state}{study}. {}", q.id, q.family.name(), q.asks);
        }
        for d in &register.described {
            let _ = writeln!(text, "{:<8} described only. {}", d.id, d.asks);
        }
        Ok(text)
    }

    fn study(&self, id: &str) -> Option<&dyn Study> {
        self.studies.iter().find(|s| s.id() == id).map(|s| &**s)
    }

    fn ready(&self, question: &Question) -> Result<Ready<'_>, String> {
        let study = self
            .study(&question.id)
            .ok_or_else(|| format!("no study answers {} yet", question.id))?;
        let work = study.work(None)?;
        study::fits(study, question, &work)?;
        let leaks = study::leaks(study, &work)?;
        Ok(Ready { study, work, leaks })
    }

    fn count(&self, id: &str) -> Result<String, String> {
        let register = self.read()?;
        let question = register
            .question(id)
            .ok_or_else(|| format!("{id} isn't in the register"))?;
        let ready = self.ready(question)?;
        let mut text = format!("{id}: {}\n", question.asks);
        let points = match &ready.work {
            Work::Trades(trades) => study::points(trades),
            Work::Rows(rows) => {
                missing(&mut text, question, rows);
                scored(&rows.view(), &question.folds, question)
            }
        };
        let c = coverage(&points, question, register.hardest_mark(question.family));
        let _ = writeln!(
            text,
            "Scored: {} moments ({} counting every coin) on {} days, {} dates that don't overlap",
            c.moments, c.points, c.days, c.dates
        );
        for (year, moments) in &c.by_year {
            let _ = writeln!(text, "  {year}: {moments}");
        }
        for (days, count, filled) in &c.blocks {
            let _ = writeln!(text, "Blocks of {days} days: {count}, filled {filled:.0}");
        }
        if c.blocks.len() < 3 {
            text.push_str("Too short for blocks of 90 days: at most promising, never real\n");
        }
        match (&c.too_few, c.smallest) {
            (Some(why), _) => {
                let _ = writeln!(text, "Can't be answered: {why}");
            }
            (None, Some(share)) => {
                let _ = writeln!(
                    text,
                    "Smallest effect it can see: {share:.3} of the scatter of one date, if all dates were independent"
                );
            }
            _ => {}
        }
        if question.way == Way::Events {
            text.push_str("The leak check covers which events are chosen, not their gains\n");
        }
        let _ = writeln!(text, "Leaks: {}", ready.leaks.len());
        for leak in ready.leaks.iter().take(10) {
            let _ = writeln!(text, "  {leak}");
        }
        Ok(text)
    }

    fn ask(&self, id: &str) -> Result<String, String> {
        let register = self.read()?;
        let question = register.may_answer(id)?;
        let log = self.answers().read()?;
        log.belongs_to(&register)?;
        if log.void(id).is_some() {
            return Err(format!("{id} is void"));
        }
        let commit = if self.rehearsal {
            None
        } else {
            Some(git::commit(&self.root)?)
        };
        let ready = self.ready(question)?;
        if let Some(leak) = ready.leaks.first() {
            return Err(format!("{id} looks into the future, so it gets no answer: {leak}"));
        }
        let (points, compared) = match &ready.work {
            Work::Trades(trades) => (study::points(trades), None),
            Work::Rows(rows) => {
                let model = question.model().expect("rows belong to a model");
                let all = compare_fully(&rows.view(), &question.folds, model, question);
                (all.points.clone(), Some(all))
            }
        };
        let (answer, too_few) = match answer(&points, question) {
            Ok(answer) => (Some(answer), None),
            Err(why) => (None, Some(why)),
        };
        let record = Record {
            register: register.hash.clone(),
            sources: env!("SOURCES").into(),
            commit,
            data: study::fingerprint(&ready.work),
            data_words: ready.study.data(),
            day: today().to_string(),
            answer,
            too_few,
            compared,
            cost: ready.study.cost(),
        };
        // Written down before anybody sees it.
        let counts = self.answers().answer(&register, id, &record)?;
        self.pages(None)?;
        let page = fs::read_to_string(self.page_file(&format!("{id}.md"))).map_err(|e| e.to_string())?;
        let note = if counts {
            ""
        } else {
            "This was asked before. The first answer counts.\n\n"
        };
        Ok(format!("{note}{page}"))
    }

    /// Writes the pages of one question or of all that were asked, and the overview.
    fn pages(&self, only: Option<&str>) -> Result<String, String> {
        let (register, log) = (self.read()?, self.answers().read()?);
        let results = Results::new(&register, &log)?;
        if let Some(id) = only {
            results.state(id).ok_or_else(|| format!("{id} isn't in the register"))?;
        }
        let mut written = 0;
        for (q, state) in &results.states {
            if only.is_some_and(|id| id != q.id) || (only.is_none() && matches!(state, State::Open)) {
                continue;
            }
            self.write(&format!("{}.md", q.id), &self.page(&results, &log, &q.id)?)?;
            written += 1;
        }
        self.write(OVERVIEW, &page::overview(&results))?;
        Ok(format!("{written} pages and the overview\n"))
    }

    fn page(&self, results: &Results, log: &Log, id: &str) -> Result<String, String> {
        page::question(results, id, &log.runs(id)?)
    }

    fn write(&self, name: &str, text: &str) -> Result<(), String> {
        let file = self.page_file(name);
        let fault = |e: std::io::Error| format!("{}: {e}", file.display());
        fs::create_dir_all(file.parent().expect("a folder")).map_err(fault)?;
        let old = if file.exists() {
            Some(fs::read_to_string(&file).map_err(fault)?.replace("\r\n", "\n"))
        } else {
            None
        };
        if old.as_ref().is_some_and(|o| !o.contains(page::BY_HAND)) {
            return Err(format!("{} wasn't written by this program", file.display()));
        }
        fs::write(&file, page::keep_by_hand(text, old.as_deref())).map_err(fault)
    }

    fn void(&self, id: &str, reason: &str) -> Result<String, String> {
        let register = self.read()?;
        self.answers().void(&register, id, reason, today())?;
        self.pages(None)?;
        Ok(format!("{id} is void. It still counts for the length of its family.\n"))
    }

    fn describe(&self, id: &str) -> Result<String, String> {
        let register = self.read()?;
        let described = (register.described.iter().find(|d| d.id == id))
            .ok_or_else(|| format!("{id} isn't among the described entries of the register"))?;
        self.answers().read()?.belongs_to(&register)?;
        if !register.frozen {
            return Err("the register isn't frozen yet: no results before that".into());
        }
        let description =
            (self.descriptions.iter().find(|d| d.id() == id)).ok_or_else(|| format!("no study describes {id} yet"))?;
        let page = format!(
            "# {id}: {}\n\nWritten by the program `map`. {}. Described only: this proves nothing and has no p-value. Before costs.\n\n{}\n",
            described.asks,
            described.who,
            description.text()?.trim_end()
        );
        self.write(&format!("{id}.md"), &page)?;
        Ok(page)
    }
}

/// Which facts are missing how often, by year. Outcomes aren't named, only counted.
fn missing(text: &mut String, question: &Question, rows: &study::Rows) {
    let view = rows.view();
    let names: Vec<&String> = question.base.iter().chain(&question.new).collect();
    let mut years: Vec<i32> = view.iter().map(|r| Day::at(r.t).year()).collect();
    years.sort_unstable();
    years.dedup();
    let _ = writeln!(text, "Rows: {}, learning years included", rows.len());
    for year in years {
        let of: Vec<_> = view.iter().filter(|r| Day::at(r.t).year() == year).collect();
        let mut gaps: Vec<String> = Vec::new();
        for (j, name) in names.iter().enumerate() {
            let gone = (of.iter())
                .filter(|r| !r.base.iter().chain(r.new).nth(j).expect("a fact").is_finite())
                .count();
            if gone > 0 {
                gaps.push(format!("{name} missing in {}%", percent(gone as f64 / of.len() as f64)));
            }
        }
        let gone = of.iter().filter(|r| !r.y.is_finite()).count();
        if gone > 0 {
            gaps.push(format!("no outcome in {}%", percent(gone as f64 / of.len() as f64)));
        }
        let gaps = if gaps.is_empty() {
            "complete".into()
        } else {
            gaps.join(", ")
        };
        let _ = writeln!(text, "  {year}: {} rows, {gaps}", of.len());
    }
}

fn percent(p: f64) -> String {
    format!("{:.3}", p * 100.0)
}

fn today() -> Day {
    let since = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("a clock after 1970");
    Day::at(since.as_millis() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rehearsal;

    /// An empty folder of its own for each test.
    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("map-{name}-{}", std::process::id()));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        fn run(&self, words: &str) -> Result<String, String> {
            let words: Vec<&str> = words.split(' ').collect();
            run(&rehearsal::place(&self.0)?, &words)
        }

        fn read(&self, name: &str) -> String {
            fs::read_to_string(self.0.join(name)).unwrap()
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// The whole way, from an open register to the pages.
    #[test]
    fn from_the_register_to_the_overview() {
        let folder = Folder::new("whole");
        assert!(folder.run("check").unwrap().contains("6 questions"));
        for (words, why) in [
            ("ask R1", "frozen"),
            ("describe R-table", "frozen"),
            ("void R1 because", "frozen"),
            ("count R9", "isn't in the register"),
        ] {
            assert!(folder.run(words).unwrap_err().contains(why), "{words}");
        }
        // Counting is allowed before, and shows no result.
        let counted = folder.run("count R1").unwrap();
        assert!(
            counted.contains("Leaks: 0") && counted.contains("2021: 365"),
            "{counted}"
        );
        assert!(!counted.contains("bp") && !counted.contains("p "), "{counted}");
        assert!(folder.run("count R6").unwrap().contains("Can't be answered"));

        folder.run("freeze").unwrap();
        assert!(folder.run("freeze").is_err());
        let page = folder.run("ask R1").unwrap();
        assert!(
            page.contains("**Real.**") && page.contains("Provisional: 5 of the 6"),
            "{page}"
        );
        assert!(page.contains("| 12.0 bp |"), "{page}");
        assert!(folder.run("ask R3").unwrap_err().contains("looks into the future"));
        folder.run("void R3 it knows tomorrow").unwrap();
        assert!(folder.run("ask R3").unwrap_err().contains("void"));
        assert!(folder.run("ask R2").unwrap().contains("**Not a finding.**"));
        let fading = folder.run("ask R4").unwrap();
        assert!(
            fading.contains("**Fading:**") && fading.contains("**Not a finding.**"),
            "{fading}"
        );
        folder.run("ask R5").unwrap();
        assert!(folder.run("ask R6").unwrap().contains("Can't be answered"));
        let overview = folder.read("docs/research/map/OVERVIEW.md");
        assert!(overview.contains("| money | 6 | 4 | 1 | 1 | 0 |"), "{overview}");
        assert!(!overview.contains("Provisional"), "nothing is open any more");
        assert!(overview.contains("void: it knows tomorrow"), "{overview}");
        assert!(folder.run("describe R-table").unwrap().contains("| All | 162 |"));
        assert!(folder.run("list").unwrap().contains("R1       money   Real"));

        // Asked again: written down beside the first answer, which still counts.
        assert!(folder.run("ask R2").unwrap().contains("The first answer counts"));
        assert_eq!(folder.read("map/answers.jsonl").lines().count(), 1 + 5 + 1 + 1);
    }

    #[test]
    fn words_written_by_hand_stay() {
        let folder = Folder::new("hand");
        folder.run("freeze").unwrap();
        folder.run("ask R5").unwrap();
        let file = folder.0.join("docs/research/map/R5.md");
        let old = fs::read_to_string(&file).unwrap();
        fs::write(&file, format!("{old}My own words.\n")).unwrap();
        folder.run("page").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), format!("{old}My own words.\n"));
        // A page that somebody else wrote isn't touched.
        fs::write(&file, "Something else").unwrap();
        assert!(folder.run("page R5").unwrap_err().contains("wasn't written"));
    }

    #[test]
    fn a_changed_file_stops_everything() {
        let folder = Folder::new("changed");
        folder.run("freeze").unwrap();
        folder.run("ask R5").unwrap();
        folder.run("ask R6").unwrap();
        let (register, answers) = (folder.0.join("map/register.json"), folder.0.join("map/answers.jsonl"));
        let (good_register, good_answers) = (folder.read("map/register.json"), folder.read("map/answers.jsonl"));
        let refused = |why: &str| {
            for words in ["list", "ask R1", "page", "check", "void R1 x"] {
                let said = folder.run(words).unwrap_err();
                assert!(said.contains(why), "{words}: {said}");
            }
        };
        fs::write(&register, good_register.replace("\"least\": 100", "\"least\": 10")).unwrap();
        refused("changed after it was frozen");
        // Thawed and frozen again with other words: the list still knows the first one.
        let thawed = include_str!("rehearsal.json").replace("\"least\": 100", "\"least\": 10");
        fs::write(&register, map_core::register::freeze(&thawed, today()).unwrap()).unwrap();
        refused("isn't the register that was frozen");
        fs::write(&register, &thawed).unwrap();
        assert!(folder.run("list").unwrap_err().contains("isn't the register"));
        assert!(folder.run("ask R1").unwrap_err().contains("isn't frozen"));
        fs::write(&register, &good_register).unwrap();
        folder.run("list").unwrap();
        fs::write(
            &answers,
            good_answers.replacen("\"counts\":true", "\"counts\":false", 1),
        )
        .unwrap();
        refused("doesn't follow");
        let without: Vec<&str> = good_answers
            .lines()
            .enumerate()
            .filter(|(i, _)| *i != 1)
            .map(|(_, l)| l)
            .collect();
        fs::write(&answers, without.join("\n") + "\n").unwrap();
        refused("doesn't follow");
        fs::remove_file(&answers).unwrap();
        refused("no such line");
        assert!(folder.run("freeze").is_err(), "a lost list isn't replaced by a new one");
        // Freezing that stopped between the two files can be finished, with the same register only.
        fs::write(&answers, good_answers.lines().next().unwrap().to_owned() + "\n").unwrap();
        fs::write(&register, &thawed).unwrap();
        assert!(folder.run("freeze").unwrap_err().contains("another register"));
        fs::write(&register, include_str!("rehearsal.json")).unwrap();
        folder.run("freeze").unwrap();
        folder.run("list").unwrap();
    }

    #[test]
    fn a_rehearsal_stays_out_of_the_repository() {
        let inside = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("nowhere");
        assert!(rehearsal::place(&inside).is_err());
        assert!(!inside.exists());
    }
}

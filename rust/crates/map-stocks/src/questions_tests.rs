use map_core::{Register, study::fits};

use super::*;
use crate::made_up_market::Plan;

fn made() -> Result<Market, String> {
    Ok(Plan {
        stocks: 270,
        ..Plan::default()
    }
    .market())
}

fn registers() -> Vec<Register> {
    [
        include_str!("../../../../docs/research/map/register/E07.json"),
        include_str!("../../../../docs/research/map/register/D11-D12.json"),
    ]
    .map(|text| Register::parse(text).unwrap())
    .to_vec()
}

#[test]
fn every_question_fits_its_part_of_the_register() {
    let registers = registers();
    let studies = of(&source(made));
    assert_eq!(
        registers.iter().map(|r| r.questions.len()).sum::<usize>(),
        studies.len()
    );
    for study in studies {
        let question = registers.iter().find_map(|r| r.question(study.id())).unwrap();
        fits(&*study, question, &study.work(None).unwrap()).unwrap();
        assert_eq!(study.cost().is_some(), study.id() == "E07");
    }
}

#[test]
fn every_described_entry_is_in_the_register() {
    let ids: Vec<String> = registers()
        .iter()
        .flat_map(|r| r.described.iter().map(|d| d.id.clone()))
        .collect();
    let here: Vec<String> = described().iter().map(|d| d.id().to_owned()).collect();
    assert_eq!(ids, here);
}

#[test]
fn a_market_that_cannot_be_read_is_an_error_and_not_an_empty_answer() {
    for study in of(&source(|| Err("no data".into()))) {
        assert_eq!(study.work(None), Err("no data".into()));
    }
}

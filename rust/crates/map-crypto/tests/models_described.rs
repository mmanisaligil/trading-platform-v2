//! What is only described, on made-up markets.

mod common;

use common::models::shelf;
use map_core::Description;
use map_crypto::models::{
    ask::full_years,
    described::{Orders, Review, Without},
    made_up::Plant,
};

/// The cells of the table's line that begins with these words.
fn line<'a>(text: &'a str, words: &str) -> Vec<&'a str> {
    let line = text.lines().find(|l| l.trim_start_matches("| ").starts_with(words));
    line.unwrap_or_else(|| panic!("no line {words} in\n{text}"))
        .split('|')
        .map(str::trim)
        .collect()
}

fn number(cell: &str) -> f64 {
    cell.trim_end_matches(" bp")
        .trim_end_matches('%')
        .parse()
        .unwrap_or_else(|_| panic!("{cell:?} isn't a number"))
}

#[test]
fn the_table_of_the_review() {
    let review = Review::new(shelf(Plant::Nothing, 1));
    let steps = review.steps().unwrap();
    println!("{:?}", steps.iter().map(|s| s.hours.len()).collect::<Vec<_>>());
    // Each step is a part of the one before, the last two of the fourth.
    for (inner, outer) in [(1, 0), (2, 1), (3, 2), (4, 3), (5, 3)] {
        assert!(
            steps[inner].hours.iter().all(|h| steps[outer].hours.contains(h)),
            "{inner}"
        );
    }
    for (inner, outer) in [(1, 0), (2, 1), (3, 2), (4, 3)] {
        assert!(
            steps[inner].hours.len() < steps[outer].hours.len() && !steps[inner].hours.is_empty(),
            "{inner}"
        );
    }
    let text = review.text().unwrap();
    println!("{text}");
    let all = line(&text, "Every hour");
    // Every fourth hour of four years, less the last one.
    assert_eq!(number(all[2]), 1461.0 * 6.0 - 1.0);
    assert!(all[3].starts_with("2020: 2196, 2021: 2190"));
    let breakouts = line(&text, "Bitcoin closes above");
    assert!(number(breakouts[2]) > 50.0 && number(breakouts[7]) < 0.0);
}

#[test]
fn trades_after_costs_and_with_orders_that_wait() {
    let text = Orders::new("I-trades-1d", "I02", shelf(Plant::Nothing, 1))
        .text()
        .unwrap();
    println!("{text}");
    for name in ["direction", "result"] {
        let cells = line(&text, name);
        let [moments, gross, _, net, filled, waiting, waiting_net] = [2, 3, 4, 5, 6, 7, 8].map(|i| number(cells[i]));
        assert_eq!(moments, 1094.0);
        // Costs are taken off, and a waiting order saves part of them.
        assert!(gross - net > 5.0 && waiting - waiting_net > 2.0 && waiting - waiting_net < gross - net);
        assert!((30.0..95.0).contains(&filled), "{filled}");
    }
}

#[test]
fn what_is_lost_without_one_kind() {
    // The premium shows in funding and in what stands beside it too, so all of that is one kind here.
    let of_premium = |name: &String| {
        ["premium", "funding", "crowded", "futures-ahead"]
            .iter()
            .any(|word| name.contains(word))
    };
    let kinds = vec![
        full_years().into_iter().filter(of_premium).collect(),
        vec!["round-price".to_owned()],
    ];
    let text = Without::of_kinds("Z-kinds-1d", "Z02", shelf(Plant::Premium(4.0), 1), kinds)
        .text()
        .unwrap();
    println!("{text}");
    let line = |word: &str| {
        text.lines()
            .find(|l| l.contains(word))
            .unwrap()
            .split('|')
            .map(str::trim)
            .collect::<Vec<_>>()
    };
    let (premium, round) = (line("`premium`"), line("`round-price`"));
    assert!(
        number(premium[2]) > 3.0 * number(premium[3]),
        "the planted kind isn't missed"
    );
    assert!(
        number(round[2]).abs() < 3.0 * number(round[3]).max(0.1),
        "something is lost without the other"
    );
}

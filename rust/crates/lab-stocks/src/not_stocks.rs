//! Funds and exchange-traded notes, which are not companies.

/// Tickers that Alpaca's asset list leaves out, so that no name says what they are. Picked by hand from all
/// unnamed tickers that were ever among the 2,000 busiest (2026-12-29), copied from `lab/stocks/not-stocks.js`.
const TICKERS: &[&str] = &[
    "XIV", "TVIX", "VXXB", "DWTI", "UWTI", "UGAZ", "DGAZ", "ZIV", "SPLG", "RSX", "AMJ", "CSJ", "CIU", "SCPB", "TLO",
    "ITR", "ITE", "IPE", "SLY", "JKE", "PHB", "PIN", "BSCM", "BSCN", "BSCO", "BSCP", "BSCQ", "BSJP", "IBDO", "IBDP",
    "IBDQ", "IBDR", "IBTD", "IBTE", "IBTF", "HEWG", "FBGX", "FIHD", "CLTL", "BWV", "RYE", "RYT", "ARKB", "XXXX",
];

/// Parts of a name that give a fund away, in any case.
const PARTS: &[&str] = &[
    "ishares",
    "spdr",
    "proshares",
    "direxion",
    "vanguard",
    "vaneck",
    "wisdomtree",
    "invesco qqq",
    "invesco db",
    "invesco s&p",
    "first trust",
    "global x",
    "grayscale",
    "profunds",
    "graniteshares",
    "t-rex",
    "bitcoin trust",
    "ether trust",
    "ethereum trust",
    "index",
    "2x ",
    "3x ",
    "ultrapro",
    "ultrashort",
    "vix",
    "microsectors",
    "ipath",
    "select sector",
];

/// The same, as whole words only.
const WORDS: &[&str] = &["etf", "etn", "fund"];

/// A few funds will slip through; they carry little own movement.
pub fn is_fund(ticker: &str, title: &str) -> bool {
    let title = title.to_ascii_lowercase();
    // Letters outside ASCII end a word, as they do for `\b` in JavaScript.
    let mut words = title.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'));
    TICKERS.contains(&ticker) || PARTS.iter().any(|p| title.contains(p)) || words.any(|w| WORDS.contains(&w))
}

//! The totals of the project's own table (docs/ROADMAP.md, section 2), and that nothing unconfirmed slips in.

use costs::{Account, FEES, Group, Order::*, SPREADS, Standing, Venue::*, group, round_trip};

/// 2022-06-01 and 2026-12-31.
const THEN: i64 = 1_654_041_600_000;
const NOW: i64 = 1_798_675_200_000;

#[test]
fn the_totals_of_the_roadmap() {
    let busy = |entry, exit| Account::OURS.round_trip(BinanceFutures, "SOLUSDT", Some(2e8), THEN, entry, exit);
    assert_eq!(
        round_trip(BinanceFutures, "BTCUSDT", THEN, Market, Market).total(),
        10.5
    );
    assert_eq!(busy(Market, Market).total(), 16.0, "T19 was charged this");
    assert_eq!((busy(Market, Market).fee(), busy(Market, Market).spread()), (10.0, 6.0));
    assert_eq!(busy(Resting, Resting).total(), 4.0);
    assert_eq!(busy(Resting, Market).total(), 10.0);
    assert_eq!(
        round_trip(BinanceStocks, "AAPLUSDT", THEN, Market, Market).total(),
        16.0
    );
    assert_eq!(busy(Market, Market).times(1.5).total(), 24.0);
}

#[test]
fn without_a_volume_the_dearer_case_counts() {
    assert_eq!(group(BinanceFutures, "SOLUSDT", None), Group::Thin);
    assert_eq!(group(BinanceFutures, "SOLUSDT", Some(f64::NAN)), Group::Thin);
    assert_eq!(
        round_trip(BinanceFutures, "SOLUSDT", THEN, Market, Market).total(),
        24.0
    );
    assert_eq!(group(BinanceFutures, "ETHUSDT", None), Group::Large);
    assert_eq!(group(BinanceFutures, "SOLUSDT", Some(1e8)), Group::Busy);
    assert_eq!(group(BinanceSpot, "SOLUSDT", Some(3e7)), Group::Busy);
    assert_eq!(group(BinanceFutures, "BTCDOMUSDT", None), Group::Thin);
}

#[test]
fn the_reported_change_is_never_the_default() {
    let usual = round_trip(BinanceStocks, "AAPL", NOW, Market, Resting);
    assert_eq!(usual.fee(), 7.0);
    let believed = Account {
        believe_reports: true,
        ..Account::REGULAR
    };
    let reported = |day| believed.round_trip(BinanceStocks, "AAPL", None, day, Market, Resting);
    assert_eq!(reported(NOW).fee(), 4.0);
    assert_eq!(reported(NOW).entry.fee.standing, Standing::Reported);
    assert_eq!(reported(THEN).fee(), 7.0, "not before the day of the change");
    const { assert!(!Account::OURS.believe_reports) };
}

#[test]
fn the_accounts_own_fee_is_one_setting() {
    let own = Account {
        own: &[(BinanceFutures, 4.5, 1.8)],
        ..Account::REGULAR
    };
    let cost = own.round_trip(BinanceFutures, "BTCUSDT", None, THEN, Market, Resting);
    assert_eq!(cost.fee(), 6.3);
    assert_eq!(cost.spread(), 0.25);
    assert_eq!(
        own.round_trip(BinanceStocks, "AAPL", None, THEN, Market, Market).fee(),
        10.0
    );
}

#[test]
fn wide_stocks_keep_their_measured_spread() {
    let hims = round_trip(BinanceStocks, "HIMSUSDT", NOW, Market, Market);
    assert_eq!((hims.spread(), hims.entry.spread.standing), (15.6, Standing::Measured));
    // A coin of the same name isn't that stock.
    assert_eq!(
        round_trip(BinanceFutures, "HIMSUSDT", NOW, Market, Market).spread(),
        14.0
    );
}

#[test]
fn every_number_has_a_source_and_makes_sense() {
    for row in FEES {
        assert!(
            row.fee.source.len() > 20 && (0.0..=10.0).contains(&row.fee.bp),
            "{row:?}"
        );
    }
    for row in SPREADS {
        assert!(row.spread.source.len() > 20 && row.spread.bp > 0.0, "{row:?}");
    }
    for venue in [BinanceFutures, BinanceStocks, BinanceSpot] {
        for contract in ["BTCUSDT", "XUSDT", "XUSDT#2", "HIMS"] {
            for order in [Market, Resting] {
                let cost = round_trip(venue, contract, THEN, order, order);
                assert!(cost.total() >= 0.0 && !cost.sources().is_empty());
                assert_eq!(cost.entry.spread.bp == 0.0, order == Resting);
            }
        }
    }
}

#[test]
#[should_panic(expected = "milliseconds are wanted")]
fn a_number_of_days_is_refused() {
    round_trip(BinanceFutures, "BTCUSDT", 19_000, Market, Market);
}

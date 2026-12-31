//! Study 0 starts from the trades of the registered test (docs/STOCKS-P2-FINDINGS.md), so it has to give the published figures,
//! those of the random entries included. Needs the market data.

use std::path::Path;

use map_stocks::{
    World,
    old_rules::{PUBLISHED, all_trades, figures},
};
use store::Data;

#[test]
fn the_published_figures_come_out_again() {
    let world = World::open(Data::find(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap()).unwrap();
    for (done, published) in all_trades(&world).unwrap().iter().zip(PUBLISHED) {
        let here = figures(&world, done);
        assert_eq!((here.trades, here.days), (published.trades, published.days));
        for (name, here, published, digits) in [
            ("net R", here.net_r, published.net_r, 4),
            ("gross R", here.gross_r, published.gross_r, 4),
            ("gross", here.gross_bp, published.gross_bp, 2),
            ("costs", here.costs_bp, published.costs_bp, 2),
            ("random entries", here.random_r, published.random_r, 4),
            ("p", here.p, published.p, 4),
        ] {
            let off = (here - published).abs();
            assert!(
                off <= 0.500_001 * 10f64.powi(-digits),
                "{name}: {here} instead of {published}"
            );
        }
    }
}

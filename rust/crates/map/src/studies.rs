//! Every study that `map` can run. A new one is added here, one line each:
//! `all.extend(map_crypto::studies());`

use map_core::{Description, Study};

pub fn all() -> Vec<Box<dyn Study>> {
    let mut all = Vec::new();
    all.extend(map_stocks::studies());
    all.extend(map_crypto::leads::studies());
    all.extend(map_crypto::events::studies());
    all.extend(map_crypto::books::studies());
    all.extend(map_crypto::depth::studies());
    all.extend(map_crypto::macro_surprises::studies());
    all.extend(map_crypto::models::studies());
    all
}

pub fn described() -> Vec<Box<dyn Description>> {
    let mut all = Vec::new();
    all.extend(map_stocks::described());
    all.extend(map_crypto::leads::described());
    all.extend(map_crypto::events::described());
    all.extend(map_crypto::macro_surprises::described());
    all.extend(map_crypto::models::described());
    all
}

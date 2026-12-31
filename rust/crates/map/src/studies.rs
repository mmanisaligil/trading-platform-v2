//! Every study that `map` can run. A new one is added here, one line each:
//! `all.extend(map_crypto::studies());`

use map_core::{Description, Study};

pub fn all() -> Vec<Box<dyn Study>> {
    Vec::new()
}

pub fn described() -> Vec<Box<dyn Description>> {
    Vec::new()
}

/// `seeded(seed)` of `tools/lib/significance.js`: the same numbers in [0, 1) for the same seed.
pub struct Seeded(u32);

impl Seeded {
    pub fn new(seed: u32) -> Self {
        Self(seed)
    }

    /// The next number in [0, 1).
    pub fn draw(&mut self) -> f64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= ((x as i32) >> 17) as u32; // JavaScript's >> keeps the sign; the usual xorshift doesn't
        x ^= x << 5;
        self.0 = x;
        f64::from(x) / 4_294_967_296.0
    }

    /// `(rand() * count) | 0`: a random place among `count` items.
    pub fn index(&mut self, count: usize) -> usize {
        (self.draw() * count as f64) as usize
    }
}

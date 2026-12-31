//! A made-up Binance on this PC. It speaks the WebSocket protocol by hand, so that it can also break it.
//!
//! Everything it sends follows from the number of the moment (one every 20 ms), so a test knows exactly what has to
//! be in the files.

use std::{
    io::{ErrorKind, Read, Write},
    net::{TcpListener, TcpStream},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use recorder::time::Clock;

/// One moment in milliseconds.
pub const MOMENT: i64 = 20;
/// There is a liquidation in every fifth moment.
pub const LIQUIDATION_EVERY: i64 = 5;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Mood {
    Normal,
    /// The connection stands, and nothing comes.
    Silent,
    /// Messages come, but not one makes sense.
    Garbled,
    /// Everything but liquidations.
    NoLiquidations,
}

pub struct World {
    pub mood: Mood,
    /// Connections with a smaller number are cut without a goodbye.
    cut_before: usize,
    /// New connections are refused.
    pub closed: bool,
    /// This contract is never sent.
    pub without: Option<String>,
    /// Moments that are left out everywhere.
    pub skipped: Vec<i64>,
    /// From this moment on, streams with ten snapshots a second only get half of the time through: they fall behind.
    pub full_since: Option<i64>,
    /// The paths that were asked for.
    pub asked: Vec<String>,
}

pub struct Server {
    pub port: u16,
    pub world: Arc<Mutex<World>>,
    clock: Clock,
    over: Arc<AtomicBool>,
}

impl Server {
    pub fn start(clock: Clock) -> Server {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let world = Arc::new(Mutex::new(World {
            mood: Mood::Normal,
            cut_before: 0,
            closed: false,
            without: None,
            skipped: Vec::new(),
            full_since: None,
            asked: Vec::new(),
        }));
        let over = Arc::new(AtomicBool::new(false));
        let (shared, ended) = (world.clone(), over.clone());
        thread::spawn(move || {
            for socket in listener.incoming() {
                if ended.load(Ordering::Relaxed) {
                    return;
                }
                let (socket, shared, ended) = (socket.unwrap(), shared.clone(), ended.clone());
                thread::spawn(move || serve(socket, &shared, &ended, clock));
            }
        });
        Server {
            port,
            world,
            clock,
            over,
        }
    }

    pub fn mood(&self, mood: Mood) {
        self.world.lock().unwrap().mood = mood;
    }

    pub fn cut(&self) {
        let mut world = self.world.lock().unwrap();
        world.cut_before = world.asked.len();
    }

    /// The number of the moment that is now.
    pub fn moment(&self) -> i64 {
        self.clock.now() / MOMENT
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.over.store(true, Ordering::Relaxed);
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

fn serve(mut socket: TcpStream, world: &Mutex<World>, over: &AtomicBool, clock: Clock) -> Option<()> {
    let mut request = Vec::new();
    let mut part = [0; 4096];
    while !request.windows(4).any(|w| w == b"\r\n\r\n") {
        let n = socket.read(&mut part).ok().filter(|&n| n > 0)?;
        request.extend_from_slice(&part[..n]);
    }
    let request = String::from_utf8(request).ok()?;
    let path = request.split(' ').nth(1)?.to_owned();
    let number = {
        let mut world = world.lock().unwrap();
        if world.closed {
            return None;
        }
        world.asked.push(path.clone());
        world.asked.len()
    };
    let key = request.lines().find_map(|l| {
        l.to_lowercase()
            .starts_with("sec-websocket-key:")
            .then(|| l[18..].trim().to_owned())
    })?;
    let accept = base64(&sha1(format!("{key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11").as_bytes()));
    let answer = format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
    );
    socket.write_all(answer.as_bytes()).ok()?;
    socket.set_nonblocking(true).ok()?;
    let streams: Vec<String> = path.split("streams=").nth(1)?.split('/').map(str::to_owned).collect();
    let mut last = clock.now() / MOMENT;
    let heavy = path.contains("@100ms");
    loop {
        thread::sleep(Duration::from_millis(5));
        // Pings are read and never answered, as from a server that is half dead.
        match socket.read(&mut part) {
            Ok(0) => return None,
            Err(e) if e.kind() != ErrorKind::WouldBlock => return None,
            _ => {}
        }
        let mut now = clock.now() / MOMENT;
        let mut out = Vec::new();
        {
            let world = world.lock().unwrap();
            if number <= world.cut_before || over.load(Ordering::Relaxed) {
                return None;
            }
            if let Some(since) = world.full_since.filter(|_| heavy) {
                now = (since + (now - since) / 2).max(last);
            }
            for moment in last + 1..=now {
                if world.mood == Mood::Silent || world.skipped.contains(&moment) {
                    continue;
                }
                let before = (1..).map(|n| moment - n).find(|m| !world.skipped.contains(m));
                for stream in &streams {
                    for text in messages(stream, moment, before.unwrap(), &world) {
                        frame(&text, &mut out);
                    }
                }
            }
        }
        last = now;
        socket.set_nonblocking(false).ok()?;
        socket.write_all(&out).ok()?;
        socket.set_nonblocking(true).ok()?;
    }
}

fn messages(stream: &str, moment: i64, _before: i64, world: &World) -> Vec<String> {
    let event = moment * MOMENT;
    if world.mood == Mood::Garbled {
        return vec![format!(r#"{{"stream":"{stream}","data":{{"e":"depthUp"#)];
    }
    if stream == "btcusdt@markPrice@1s" {
        return vec![format!(
            r#"{{"stream":"{stream}","data":{{"e":"markPriceUpdate","E":{event},"s":"BTCUSDT","p":"1.0"}}}}"#
        )];
    }
    if stream == "!forceOrder@arr" {
        if moment % LIQUIDATION_EVERY != 0 || world.mood == Mood::NoLiquidations {
            return Vec::new();
        }
        return vec![format!(
            r#"{{"stream":"{stream}","data":{{"e":"forceOrder","E":{event},"o":{{"s":"币USDT","S":"SELL","o":"LIMIT","f":"IOC","q":"{moment}","p":"2","ap":"1.9","X":"FILLED","l":"1","z":"{moment}","T":{event}}}}}}}"#
        )];
    }
    let (contract, every) = match stream.split_once("@depth20@") {
        Some((contract, "100ms")) => (contract.to_uppercase(), 1),
        Some((contract, "500ms")) => (contract.to_uppercase(), 500 / MOMENT),
        _ => panic!("an unknown stream: {stream}"),
    };
    if moment % every != 0 {
        return Vec::new();
    }
    if world.without.as_ref() == Some(&contract) {
        return Vec::new();
    }
    // `pu` is always the moment before, sent or not. So a skipped moment is missed.
    vec![format!(
        r#"{{"stream":"{stream}","data":{{"e":"depthUpdate","E":{event},"T":{event},"s":"{contract}","U":{moment},"u":{moment},"pu":{},"b":[["{moment}","1.5"],["1","2"]],"a":[["{moment}.5","3"]]}}}}"#,
        moment - every
    )]
}

fn frame(text: &str, out: &mut Vec<u8>) {
    out.push(0x81);
    let length = u16::try_from(text.len()).unwrap();
    if length < 126 {
        out.push(length as u8);
    } else {
        out.push(126);
        out.extend_from_slice(&length.to_be_bytes());
    }
    out.extend_from_slice(text.as_bytes());
}

/// The handshake wants it. It protects nothing here.
fn sha1(data: &[u8]) -> [u8; 20] {
    let mut state: [u32; 5] = [0x6745_2301, 0xefcd_ab89, 0x98ba_dcfe, 0x1032_5476, 0xc3d2_e1f0];
    let mut data = data.to_vec();
    let bits = (data.len() as u64 * 8).to_be_bytes();
    data.push(0x80);
    while data.len() % 64 != 56 {
        data.push(0);
    }
    data.extend_from_slice(&bits);
    for block in data.chunks(64) {
        let mut w: Vec<u32> = block
            .chunks(4)
            .map(|c| u32::from_be_bytes(c.try_into().unwrap()))
            .collect();
        for i in 16..80 {
            w.push((w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1));
        }
        let [mut a, mut b, mut c, mut d, mut e] = state;
        for (i, word) in w.iter().enumerate() {
            let (f, k) = match i / 20 {
                0 => ((b & c) | (!b & d), 0x5a82_7999),
                1 => (b ^ c ^ d, 0x6ed9_eba1),
                2 => ((b & c) | (b & d) | (c & d), 0x8f1b_bcdc),
                _ => (b ^ c ^ d, 0xca62_c1d6u32),
            };
            let next = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(*word);
            (e, d, c, b, a) = (d, c, b.rotate_left(30), a, next);
        }
        for (s, v) in state.iter_mut().zip([a, b, c, d, e]) {
            *s = s.wrapping_add(v);
        }
    }
    let mut out = [0; 20];
    for (place, word) in out.chunks_mut(4).zip(state) {
        place.copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn base64(data: &[u8]) -> String {
    const SIGNS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut text = String::new();
    for three in data.chunks(3) {
        let bits = three.iter().fold(0u32, |all, &b| all << 8 | u32::from(b)) << (8 * (3 - three.len()));
        for place in 0..4 {
            if place <= three.len() {
                text.push(char::from(SIGNS[(bits >> (18 - 6 * place) & 63) as usize]));
            } else {
                text.push('=');
            }
        }
    }
    text
}

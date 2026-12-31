//! What Binance and Alpaca send, turned into the rows of the files. Anything that isn't as expected is refused
//! as a whole: a comma or a line break in a field would spoil a file.

use std::borrow::Cow;

use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Number, Value};

/// A message that could be read.
#[derive(Debug, PartialEq)]
pub enum Message {
    /// The mark price that comes every second, whatever happens. It only shows that the stream lives.
    Alive {
        event: i64,
    },
    Liquidation(Liquidation),
    Depth(Depth),
}

#[derive(Debug, PartialEq)]
pub struct Liquidation {
    pub event: i64,
    pub contract: String,
    /// From `trade` on, as in the file. The same liquidation gives the same text on every connection.
    pub rest: String,
}

#[derive(Debug, PartialEq)]
pub struct Depth {
    pub event: i64,
    pub trade: i64,
    pub contract: String,
    /// The number of the last change in this snapshot, and of the last one in the snapshot before.
    pub update: u64,
    pub before: u64,
    pub bids: Vec<[String; 2]>,
    pub asks: Vec<[String; 2]>,
}

impl Depth {
    /// `bid,size,ask,size`, empty where a side is.
    pub fn best(&self) -> String {
        let side = |levels: &[[String; 2]]| match levels.first() {
            Some([price, size]) => format!("{price},{size}"),
            None => ",".to_owned(),
        };
        format!("{},{}", side(&self.bids), side(&self.asks))
    }

    /// `update,bids,price,size,...`
    pub fn levels(&self) -> String {
        let mut text = format!("{},{}", self.update, self.bids.len());
        for [price, size] in self.bids.iter().chain(&self.asks) {
            text.push(',');
            text.push_str(price);
            text.push(',');
            text.push_str(size);
        }
        text
    }
}

#[derive(Deserialize)]
struct Envelope<T> {
    data: T,
}

#[derive(Deserialize)]
struct Head<'a> {
    #[serde(borrow)]
    e: Cow<'a, str>,
    #[serde(rename = "E")]
    event: i64,
}

#[derive(Deserialize)]
struct RawDepth {
    #[serde(rename = "T")]
    trade: i64,
    s: String,
    u: u64,
    pu: u64,
    b: Vec<[String; 2]>,
    a: Vec<[String; 2]>,
}

#[derive(Deserialize)]
struct RawLiquidation {
    o: RawOrder,
}

#[derive(Deserialize)]
struct RawOrder {
    s: String,
    #[serde(rename = "S")]
    side: String,
    o: String,
    f: String,
    q: String,
    p: String,
    ap: String,
    #[serde(rename = "X")]
    status: String,
    l: String,
    z: String,
    #[serde(rename = "T")]
    trade: i64,
}

fn data<T: DeserializeOwned>(text: &str) -> Option<T> {
    serde_json::from_str::<Envelope<T>>(text).ok().map(|e| e.data)
}

fn number(text: &str) -> bool {
    let digits = |b: u8| b.is_ascii_digit() || b == b'.';
    (1..=40).contains(&text.len()) && text.bytes().all(digits) && text.parse::<f64>().is_ok()
}

fn word(text: &str) -> bool {
    let harmless = |c: char| !c.is_control() && !c.is_whitespace() && !matches!(c, ',' | '"' | '=' | '{');
    (1..=60).contains(&text.len()) && text.chars().all(harmless)
}

/// `None` for anything else than the three kinds of message this program asked for.
pub fn read(text: &str) -> Option<Message> {
    let head = serde_json::from_str::<Envelope<Head>>(text).ok()?.data;
    let event = head.event;
    match &*head.e {
        "markPriceUpdate" => Some(Message::Alive { event }),
        "depthUpdate" => {
            let d: RawDepth = data(text)?;
            let levels = |side: &[[String; 2]]| side.len() <= 20 && side.iter().flatten().all(|n| number(n));
            let good = word(&d.s) && levels(&d.b) && levels(&d.a);
            good.then_some(Message::Depth(Depth {
                event,
                trade: d.trade,
                contract: d.s,
                update: d.u,
                before: d.pu,
                bids: d.b,
                asks: d.a,
            }))
        }
        "forceOrder" => {
            let RawLiquidation { o } = data(text)?;
            let words = [&o.s, &o.side, &o.o, &o.f, &o.status].into_iter().all(|w| word(w));
            let numbers = [&o.q, &o.p, &o.ap, &o.l, &o.z].into_iter().all(|n| number(n));
            let rest = format!(
                "{},{},{},{},{},{},{},{},{},{},{}",
                o.trade, o.s, o.side, o.o, o.f, o.q, o.p, o.ap, o.status, o.l, o.z
            );
            (words && numbers).then_some(Message::Liquidation(Liquidation {
                event,
                contract: o.s,
                rest,
            }))
        }
        _ => None,
    }
}

/// One stock in Alpaca's answer: `quote_time` first and the rest of the row's end.
#[derive(Debug, PartialEq)]
pub struct Quote {
    pub ticker: String,
    pub quote_time: String,
    /// `bid,bid_size,ask,ask_size,trade_time,trade_price,trade_size`
    pub rest: String,
}

/// Alpaca's snapshots of several stocks. A stock that has neither quote nor trade is left out.
pub fn quotes(text: &str) -> Option<Vec<Quote>> {
    let Value::Object(stocks) = serde_json::from_str(text).ok()? else {
        return None;
    };
    // Current answers have the stocks at the top. Older ones had them under a name of their own.
    let stocks = match stocks.get("snapshots") {
        Some(Value::Object(inside)) => inside.clone(),
        _ => stocks,
    };
    let mut quotes = Vec::new();
    for (ticker, stock) in stocks {
        let number = |v: &Value| match v {
            Value::Number(n) => Number::to_string(n),
            _ => String::new(),
        };
        let time = |v: &Value| v.as_str().filter(|t| word(t)).unwrap_or_default().to_owned();
        let (quote, trade) = (&stock["latestQuote"], &stock["latestTrade"]);
        let (quote_time, trade_time) = (time(&quote["t"]), time(&trade["t"]));
        if !word(&ticker) || (quote_time.is_empty() && trade_time.is_empty()) {
            continue;
        }
        let fields = [&quote["bp"], &quote["bs"], &quote["ap"], &quote["as"]].map(number);
        let rest = format!(
            "{},{trade_time},{},{}",
            fields.join(","),
            number(&trade["p"]),
            number(&trade["s"])
        );
        quotes.push(Quote {
            ticker,
            quote_time,
            rest,
        });
    }
    Some(quotes)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIQUIDATION: &str = r#"{"stream":"!forceOrder@arr","data":{"e":"forceOrder","E":1798715204136,"o":{"s":"ENJUSDT","S":"BUY","o":"LIMIT","f":"IOC","q":"56022","p":"0.02237","ap":"0.02208","X":"FILLED","l":"13728","z":"56022","T":1798715203129,"ps":"ENJUSDT","st":1}}}"#;
    const DEPTH: &str = r#"{"stream":"zecusdt@depth20@500ms","data":{"e":"depthUpdate","E":10,"T":9,"s":"ZECUSDT","ps":"ZECUSDT","U":3,"u":8,"pu":2,"b":[["1055.42","1.465"],["1055.41","0.210"]],"a":[["1055.43","1.219"]]}}"#;
    const MARK: &str = r#"{"stream":"btcusdt@markPrice@1s","data":{"e":"markPriceUpdate","E":7,"s":"BTCUSDT","p":"1.0","ap":"2","a":3}}"#;

    #[test]
    fn reads_what_was_asked_for() {
        assert_eq!(read(MARK), Some(Message::Alive { event: 7 }));
        let Some(Message::Liquidation(l)) = read(LIQUIDATION) else {
            panic!()
        };
        assert_eq!((l.event, l.contract.as_str()), (1_798_715_204_136, "ENJUSDT"));
        assert_eq!(
            l.rest,
            "1798715203129,ENJUSDT,BUY,LIMIT,IOC,56022,0.02237,0.02208,FILLED,13728,56022"
        );
        let Some(Message::Depth(d)) = read(DEPTH) else { panic!() };
        assert_eq!((d.event, d.trade, d.update, d.before), (10, 9, 8, 2));
        assert_eq!(d.best(), "1055.42,1.465,1055.43,1.219");
        assert_eq!(d.levels(), "8,2,1055.42,1.465,1055.41,0.210,1055.43,1.219");
        let empty = DEPTH.replace(r#"[["1055.43","1.219"]]"#, "[]");
        let Some(Message::Depth(d)) = read(&empty) else {
            panic!()
        };
        assert_eq!(d.best(), "1055.42,1.465,,");
    }

    #[test]
    fn refuses_everything_else() {
        for (text, from, to) in [
            (LIQUIDATION, "ENJUSDT", "ENJ,USDT"),
            (LIQUIDATION, "\"56022\"", "56022"),
            (LIQUIDATION, "0.02208", "0.02\\n208"),
            (LIQUIDATION, "FILLED", ""),
            (LIQUIDATION, "forceOrder\",", "other\","),
            (DEPTH, "1055.43", "1055.43x"),
            (DEPTH, "\"u\":8,", ""),
            (DEPTH, "ZECUSDT", "=ZEC"),
            (DEPTH, "}}", "}"),
            (MARK, ":7", ":\"7\""),
        ] {
            assert_ne!(text.replace(from, to), text);
            assert_eq!(read(&text.replace(from, to)), None, "{from} -> {to}");
        }
        for text in ["", "[]", "null", "{\"error\":{\"code\":2}}", "\u{0}"] {
            assert_eq!(read(text), None);
        }
    }

    #[test]
    fn reads_alpacas_answer() {
        let text = r#"{"AAPL":{"latestTrade":{"t":"2026-12-31T14:30:00.123456789Z","p":210.5,"s":100},
            "latestQuote":{"t":"2026-12-31T14:30:01Z","bp":210.4,"bs":2,"ap":210.6,"as":3}},"NONE":null,"EMPTY":{}}"#;
        let quotes = quotes(text).unwrap();
        assert_eq!(quotes.len(), 1);
        assert_eq!(quotes[0].quote_time, "2026-12-31T14:30:01Z");
        assert_eq!(
            quotes[0].rest,
            "210.4,2,210.6,3,2026-12-31T14:30:00.123456789Z,210.5,100"
        );
        assert_eq!(super::quotes("[]"), None);
        assert_eq!(super::quotes("x"), None);
    }
}

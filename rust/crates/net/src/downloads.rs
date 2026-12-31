//! Files and figures for the research lab and the Macro screen. A caller names one of the sources below and adds query values. It never sees a
//! key, and no error from here contains a key or an address: the FRED key is part of the address.

use std::{
    fmt,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use reqwest::{
    Client,
    header::{HeaderMap, HeaderValue},
    redirect::Policy,
};

use crate::{
    keys::{self, Keys},
    web,
};

const FRED_KEY: &str = "FRED_KEY";
/// Archives can be large, so the limit is on silence and not on the whole answer.
const SILENCE: Duration = Duration::from_secs(30);
/// Some of these servers refuse a client without a name.
const NAME: &str = "research-downloads/1.0";

/// The complete list of what can be downloaded. The text is the changing part of a file's name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source<'a> {
    /// Which files Binance's public archive has.
    BinanceList,
    BinanceFile(&'a str),
    /// Hourly bars of a futures contract, for the few hours the archive lacks.
    BinanceBars,
    AlpacaCalendar,
    AlpacaAssets,
    AlpacaBars,
    AlpacaBarsOf(&'a str),
    AlpacaCorporateActions,
    /// A series of the Federal Reserve Bank of St. Louis.
    Fred,
    /// A file of Kenneth French's data library.
    French(&'a str),
    CboeIndex(&'a str),
    /// A VIX future by its last day.
    CboeFuture(&'a str),
    /// A VIX future by its month code, up to 2014.
    CboeOldFuture(&'a str),
    /// FINRA's short sales of a day, `YYYYMMDD`.
    ShortSales(&'a str),
    /// A file of Tardis about Binance's futures, without its ending: `liquidations/2022/06/01/PERPETUALS`. The first day
    /// of each month is free and needs no key.
    Tardis(&'a str),
    /// Bars of a market of Coinbase, `BTC-USD`.
    CoinbaseBars(&'a str),
    /// The Cleveland Fed's daily inflation forecasts, all months in one file.
    InflationForecasts,
    /// The CFTC's weekly positions in financial futures.
    TraderPositions,
    /// Alternative.me's Fear & Greed index, one figure a day.
    FearGreed,
    /// CoinGecko's totals of the whole crypto market, with the share of each large coin.
    CoinGlobal,
}

/// Where Tardis sends every request on to, with a signature that is good for a few minutes.
const TARDIS_STORE: &str = "https://s3.us-east-1.wasabisys.com";

#[derive(Clone, Copy, PartialEq, Eq)]
enum Key {
    None,
    Alpaca,
    Fred,
}

impl Source<'_> {
    fn parts(&self) -> (&'static str, String, Key) {
        const ALPACA_DATA: &str = "https://data.alpaca.markets";
        const ALPACA_TRADING: &str = "https://paper-api.alpaca.markets";
        const CBOE: &str = "https://cdn.cboe.com";
        match self {
            Source::BinanceList => (
                "https://s3-ap-northeast-1.amazonaws.com",
                "/data.binance.vision".into(),
                Key::None,
            ),
            Source::BinanceFile(name) => ("https://data.binance.vision", format!("/{name}"), Key::None),
            Source::BinanceBars => ("https://fapi.binance.com", "/fapi/v1/klines".into(), Key::None),
            Source::AlpacaCalendar => (ALPACA_TRADING, "/v2/calendar".into(), Key::Alpaca),
            Source::AlpacaAssets => (ALPACA_TRADING, "/v2/assets".into(), Key::Alpaca),
            Source::AlpacaBars => (ALPACA_DATA, "/v2/stocks/bars".into(), Key::Alpaca),
            Source::AlpacaBarsOf(ticker) => (ALPACA_DATA, format!("/v2/stocks/{ticker}/bars"), Key::Alpaca),
            Source::AlpacaCorporateActions => (ALPACA_DATA, "/v1/corporate-actions".into(), Key::Alpaca),
            Source::Fred => (
                "https://api.stlouisfed.org",
                "/fred/series/observations".into(),
                Key::Fred,
            ),
            Source::French(name) => (
                "https://mba.tuck.dartmouth.edu",
                format!("/pages/faculty/ken.french/ftp/{name}_CSV.zip"),
                Key::None,
            ),
            Source::CboeIndex(name) => (
                "https://cdn-api.cboe.com", // where the JavaScript is sent on to from the host below
                format!("/api/global/us_indices/daily_prices/{name}_History.csv"),
                Key::None,
            ),
            Source::CboeFuture(day) => (
                CBOE,
                format!("/data/us/futures/market_statistics/historical_data/VX/VX_{day}.csv"),
                Key::None,
            ),
            Source::CboeOldFuture(code) => (
                CBOE,
                format!("/resources/futures/archive/volume-and-price/CFE_{code}_VX.csv"),
                Key::None,
            ),
            Source::ShortSales(day) => (
                "https://cdn.finra.org",
                format!("/equity/regsho/daily/CNMSshvol{day}.txt"),
                Key::None,
            ),
            Source::Tardis(name) => (
                "https://datasets.tardis.dev",
                format!("/v1/binance-futures/{name}.csv.gz"),
                Key::None,
            ),
            Source::CoinbaseBars(market) => (
                "https://api.exchange.coinbase.com",
                format!("/products/{market}/candles"),
                Key::None,
            ),
            Source::InflationForecasts => (
                "https://www.clevelandfed.org",
                "/-/media/files/webcharts/inflationnowcasting/nowcast_month.json".into(),
                Key::None,
            ),
            Source::TraderPositions => (
                "https://publicreporting.cftc.gov",
                "/resource/gpe5-46if.json".into(),
                Key::None,
            ),
            Source::FearGreed => ("https://api.alternative.me", "/fng/".into(), Key::None),
            Source::CoinGlobal => ("https://api.coingecko.com", "/api/v3/global".into(), Key::None),
        }
    }

    /// The changing part of the name, if there is one, may not lead anywhere else.
    fn usable(&self) -> bool {
        let (name, folders) = match self {
            Source::BinanceFile(name) | Source::Tardis(name) => (name, true),
            Source::AlpacaBarsOf(name)
            | Source::CoinbaseBars(name)
            | Source::French(name)
            | Source::CboeIndex(name)
            | Source::CboeFuture(name)
            | Source::CboeOldFuture(name)
            | Source::ShortSales(name) => (name, false),
            _ => return true,
        };
        let plain = |c: char| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.');
        let steps = name.split('/').collect::<Vec<&str>>();
        (folders || steps.len() == 1)
            && steps
                .iter()
                .all(|s| !s.is_empty() && s.chars().all(plain) && !s.chars().all(|c| c == '.'))
    }

    /// Host and path, without query values and keys. Only for comparing with the JavaScript: never print it in an error.
    pub fn address(&self) -> String {
        let (host, path, _) = self.parts();
        format!("{host}{path}")
    }
}

/// What a server said, whatever the status.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Answer {
    pub status: u16,
    pub body: Vec<u8>,
    /// How long the server asks to wait before the next request, if it says so.
    pub wait: Option<Duration>,
}

/// Why there is no answer. The words are for the screen: no address, no key, nothing a server wrote.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Trouble {
    NoKey(&'static str),
    UnusableKey,
    /// A name that could lead to another address.
    BadName,
    /// An answer that points to an address we don't know.
    SentElsewhere,
    NoConnection,
    TimedOut,
    Interrupted,
}

impl fmt::Display for Trouble {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Trouble::NoKey(name) => write!(f, "{name} missing from .env"),
            Trouble::UnusableKey => write!(f, "a key in .env contains characters that can't be sent"),
            Trouble::BadName => write!(f, "not a name that can be asked for"),
            Trouble::SentElsewhere => write!(f, "the server sends us to an unknown address"),
            Trouble::NoConnection => write!(f, "no connection"),
            Trouble::TimedOut => write!(f, "no answer for {} seconds", SILENCE.as_secs()),
            Trouble::Interrupted => write!(f, "the answer broke off"),
        }
    }
}

impl std::error::Error for Trouble {}

pub struct Downloads {
    client: Client,
    environment: keys::Environment,
    project: PathBuf,
    /// Tests send everything to a server on this PC instead.
    instead: Option<String>,
    pace: Option<Pace>,
}

/// All answers together come at most this fast, so that a long download leaves room on the line.
struct Pace {
    bytes_a_second: f64,
    /// When what was read so far may have been read.
    free: Mutex<Instant>,
}

impl Pace {
    async fn after(&self, bytes: usize) {
        let until = {
            let mut free = self.free.lock().expect("nothing panics while it holds this");
            *free = (*free).max(Instant::now()) + Duration::from_secs_f64(bytes as f64 / self.bytes_a_second);
            *free
        };
        tokio::time::sleep_until(until.into()).await;
    }
}

impl Downloads {
    /// `project` is the folder that holds `.env`.
    pub fn new(project: &Path) -> Self {
        Self::at(project, keys::environment, None)
    }

    /// The same, but all answers together at most this fast.
    #[must_use]
    pub fn at_most(mut self, bytes_a_second: u32) -> Self {
        self.pace = Some(Pace {
            bytes_a_second: f64::from(bytes_a_second.max(1)),
            free: Mutex::new(Instant::now()),
        });
        self
    }

    fn at(project: &Path, environment: keys::Environment, instead: Option<String>) -> Self {
        let client = Client::builder()
            .https_only(instead.is_none())
            .redirect(Policy::none())
            .no_proxy() // a key goes straight to its own service, whatever the environment says
            .user_agent(NAME)
            .connect_timeout(SILENCE)
            .read_timeout(SILENCE)
            .build()
            .expect("Windows provides encryption");
        Self {
            client,
            environment,
            project: project.to_owned(),
            instead,
            pace: None,
        }
    }

    pub async fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        if !source.usable() {
            return Err(Trouble::BadName);
        }
        let (host, path, key) = source.parts();
        let address = format!("{}{path}", self.instead.as_deref().unwrap_or(host));
        let mut request = self.client.get(address).query(query);
        match key {
            Key::None => {}
            Key::Alpaca => {
                let keys = Keys::read(&self.project, self.environment)
                    .ok_or(Trouble::NoKey("ALPACA_KEY_ID / ALPACA_SECRET_KEY"))?;
                request = request
                    .header("APCA-API-KEY-ID", secret(&keys.id)?)
                    .header("APCA-API-SECRET-KEY", secret(&keys.secret)?);
            }
            Key::Fred => {
                let key = keys::one(&self.project, self.environment, FRED_KEY).ok_or(Trouble::NoKey(FRED_KEY))?;
                request = request.query(&[("api_key", key)]);
            }
        }
        let mut answer = request.send().await.map_err(|e| trouble(&e))?;
        if matches!(source, Source::Tardis(_)) && answer.status().as_u16() == 302 {
            let to = moved(answer.headers(), &path).ok_or(Trouble::SentElsewhere)?;
            answer = self.client.get(to).send().await.map_err(|e| trouble(&e))?;
        }
        let (status, wait) = (answer.status().as_u16(), wait(answer.headers()));
        let mut body = Vec::new();
        while let Some(part) = answer.chunk().await.map_err(|e| trouble(&e))? {
            body.extend_from_slice(&part);
            if let Some(pace) = &self.pace {
                pace.after(part.len()).await;
            }
        }
        Ok(Answer { status, body, wait })
    }
}

/// The address that Tardis sends us on to, if it is the same file in its own store. Any other one is refused.
fn moved(headers: &HeaderMap, path: &str) -> Option<String> {
    let to = headers.get("location")?.to_str().ok()?;
    let rest = to.strip_prefix(TARDIS_STORE)?.strip_prefix("/datasets.tardis.dev")?;
    rest.strip_prefix(path)?.strip_prefix('?')?;
    Some(to.to_owned())
}

/// `retry-after` in seconds, or Alpaca's `x-ratelimit-reset` as seconds since 1970.
fn wait(headers: &HeaderMap) -> Option<Duration> {
    let number = |name: &str| headers.get(name)?.to_str().ok()?.trim().parse::<u64>().ok();
    number("retry-after").map(Duration::from_secs).or_else(|| {
        let reset = Duration::from_secs(number("x-ratelimit-reset").filter(|&at| at > 0)?);
        let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
        Some(reset.saturating_sub(now))
    })
}

fn secret(key: &str) -> Result<HeaderValue, Trouble> {
    let mut value = HeaderValue::from_str(key).map_err(|_| Trouble::UnusableKey)?;
    value.set_sensitive(true);
    Ok(value)
}

/// reqwest's own text contains the address, and with it the FRED key.
fn trouble(error: &reqwest::Error) -> Trouble {
    match web::broken(error) {
        web::Broken::TimedOut => Trouble::TimedOut,
        web::Broken::NoConnection => Trouble::NoConnection,
        web::Broken::Interrupted => Trouble::Interrupted,
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::{
        alpaca::tests::folder,
        web::tests::{closed, reply, server},
    };

    const KEYS: [&str; 3] = ["dummy-id-77", "dummy-secret-88", "dummy-fred-99"];

    fn with_keys(name: &str) -> PathBuf {
        let project = folder(name);
        let [id, secret, fred] = KEYS;
        let text = format!("ALPACA_KEY_ID={id}\nALPACA_SECRET_KEY={secret}\nFRED_KEY={fred}\n");
        fs::write(project.join(".env"), text).unwrap();
        project
    }

    fn local(project: &Path, address: &str) -> Downloads {
        Downloads::at(project, |_| None, Some(address.to_owned()))
    }

    const ALL: [(Source, &str); 20] = [
        (Source::FearGreed, "/fng/"),
        (Source::CoinGlobal, "/api/v3/global"),
        (
            Source::Tardis("liquidations/2022/06/01/PERPETUALS"),
            "/v1/binance-futures/liquidations/2022/06/01/PERPETUALS.csv.gz",
        ),
        (Source::CoinbaseBars("BTC-USD"), "/products/BTC-USD/candles"),
        (
            Source::InflationForecasts,
            "/-/media/files/webcharts/inflationnowcasting/nowcast_month.json",
        ),
        (Source::TraderPositions, "/resource/gpe5-46if.json"),
        (Source::BinanceList, "/data.binance.vision"),
        (
            Source::BinanceFile("data/spot/A-1h-2024-01.zip"),
            "/data/spot/A-1h-2024-01.zip",
        ),
        (Source::BinanceBars, "/fapi/v1/klines"),
        (Source::AlpacaCalendar, "/v2/calendar"),
        (Source::AlpacaAssets, "/v2/assets"),
        (Source::AlpacaBars, "/v2/stocks/bars"),
        (Source::AlpacaBarsOf("BRK.B"), "/v2/stocks/BRK.B/bars"),
        (Source::AlpacaCorporateActions, "/v1/corporate-actions"),
        (Source::Fred, "/fred/series/observations"),
        (
            Source::French("F-F_Daily"),
            "/pages/faculty/ken.french/ftp/F-F_Daily_CSV.zip",
        ),
        (
            Source::CboeIndex("SPX"),
            "/api/global/us_indices/daily_prices/SPX_History.csv",
        ),
        (
            Source::CboeFuture("2024-01-17"),
            "/data/us/futures/market_statistics/historical_data/VX/VX_2024-01-17.csv",
        ),
        (
            Source::CboeOldFuture("F13"),
            "/resources/futures/archive/volume-and-price/CFE_F13_VX.csv",
        ),
        (
            Source::ShortSales("20240201"),
            "/equity/regsho/daily/CNMSshvol20240201.txt",
        ),
    ];

    #[tokio::test]
    async fn each_source_has_one_path_and_gets_only_its_own_keys() {
        let project = with_keys("sources");
        for (source, path) in ALL {
            let (address, asked) = server(reply("200 OK", "", "x"));
            let answer = local(&project, &address).get(source, &[("a", "x,y&z")]).await.unwrap();
            assert_eq!((answer.status, &answer.body[..]), (200, &b"x"[..]));
            let asked = asked.join().unwrap();
            let line = asked.lines().next().unwrap();
            let fred = if source == Source::Fred {
                "&api_key=dummy-fred-99"
            } else {
                ""
            };
            assert_eq!(line, format!("GET {path}?a=x%2Cy%26z{fred} HTTP/1.1"));
            let alpaca = source.address().contains("alpaca");
            assert_eq!(asked.contains(KEYS[0]), alpaca, "{path}");
            assert_eq!(asked.contains(KEYS[1]), alpaca, "{path}");
            assert_eq!(asked.contains(KEYS[2]), source == Source::Fred, "{path}");
            assert!(source.address().starts_with("https://") && source.address().ends_with(path));
        }
        fs::remove_dir_all(project).unwrap();
    }

    #[tokio::test]
    async fn answers_together_keep_the_pace() {
        let text = "x".repeat(30_000);
        let ((one, _a), (two, _b)) = (server(reply("200 OK", "", &text)), server(reply("200 OK", "", &text)));
        let mut slow = local(Path::new("."), &one).at_most(200_000);
        let start = Instant::now();
        assert_eq!(slow.get(Source::BinanceList, &[]).await.unwrap().body, text.as_bytes());
        slow.instead = Some(two);
        assert_eq!(slow.get(Source::BinanceList, &[]).await.unwrap().body.len(), 30_000);
        // 60,000 bytes at 200,000 a second.
        assert!(start.elapsed() >= Duration::from_millis(300), "{:?}", start.elapsed());
    }

    /// Alpaca's trading host also serves orders, positions and the account.
    #[tokio::test]
    async fn a_name_cannot_lead_elsewhere() {
        let downloads = local(Path::new("."), "http://127.0.0.1:1");
        for name in [
            "",
            "..",
            "../orders",
            "a/../b",
            "A/bars?x=1",
            "a b",
            "/a",
            "a//b",
            "a#b",
            "a%2fb",
            "a\\b",
            "a:b",
        ] {
            let sources = [
                Source::AlpacaBarsOf(name),
                Source::French(name),
                Source::CboeIndex(name),
                Source::CboeFuture(name),
                Source::CboeOldFuture(name),
                Source::ShortSales(name),
                Source::BinanceFile(name),
                Source::Tardis(name),
                Source::CoinbaseBars(name),
            ];
            for source in sources {
                assert_eq!(downloads.get(source, &[]).await, Err(Trouble::BadName), "{source:?}");
            }
        }
        assert_eq!(
            downloads.get(Source::CboeIndex("a/b"), &[]).await,
            Err(Trouble::BadName)
        );
    }

    #[tokio::test]
    async fn the_status_and_the_wait_are_passed_on_and_a_redirect_is_not_followed() {
        let project = with_keys("answers");
        for (status, headers, wait) in [
            ("302 Found", "location: http://127.0.0.1:1/elsewhere\r\n", None),
            ("404 Not Found", "", None),
            ("429 Too Many Requests", "retry-after: 7\r\n", Some(7)),
            ("429 Too Many Requests", "x-ratelimit-reset: 1\r\n", Some(0)), // long past
            ("429 Too Many Requests", "x-ratelimit-reset: soon\r\n", None),
        ] {
            let (address, _asked) = server(reply(status, headers, "why"));
            let answer = local(&project, &address).get(Source::Fred, &[]).await.unwrap();
            assert_eq!(answer.status.to_string(), status[..3]);
            assert_eq!(
                (&answer.body[..], answer.wait),
                (&b"why"[..], wait.map(Duration::from_secs))
            );
        }
        fs::remove_dir_all(project).unwrap();
    }

    /// Tardis answers every request with a signed address in its own store. Nothing else may be behind it.
    #[tokio::test]
    async fn tardis_is_followed_only_to_its_own_store() {
        let name = "liquidations/2022/06/01/PERPETUALS";
        let (_, path, _) = Source::Tardis(name).parts();
        let file = format!("/datasets.tardis.dev{path}");
        let to = |address: &str| HeaderMap::from_iter([(reqwest::header::LOCATION, address.parse().unwrap())]);
        let good = format!("{TARDIS_STORE}{file}?Signature=x%2F");
        assert_eq!(moved(&to(&good), &path), Some(good));
        assert_eq!(moved(&HeaderMap::new(), &path), None);
        for bad in [
            format!("https://elsewhere.example{file}?Signature=x"),
            format!("{TARDIS_STORE}.example{file}?Signature=x"),
            format!("{TARDIS_STORE}/other/file.csv.gz?Signature=x"),
            format!("{TARDIS_STORE}{file}/../other?Signature=x"),
            format!("{TARDIS_STORE}{file}"),
        ] {
            assert_eq!(moved(&to(&bad), &path), None, "{bad}");
            let (address, _asked) = server(reply("302 Found", &format!("location: {bad}\r\n"), ""));
            let answer = local(Path::new("."), &address).get(Source::Tardis(name), &[]).await;
            assert_eq!(answer, Err(Trouble::SentElsewhere));
        }
    }

    #[tokio::test]
    async fn no_trouble_shows_a_key_or_an_address() {
        let project = with_keys("trouble");
        let closed = closed();
        let mut troubles = vec![(
            local(&project, &closed)
                .get(Source::Fred, &[("series_id", "DGS10")])
                .await,
            Trouble::NoConnection,
        )];
        let (address, _asked) = server("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhalf".to_owned());
        troubles.push((
            local(&project, &address).get(Source::Fred, &[]).await,
            Trouble::Interrupted,
        ));
        fs::write(project.join(".env"), "ALPACA_KEY_ID=a\u{1}b\nALPACA_SECRET_KEY=c\n").unwrap();
        troubles.push((
            local(&project, &closed).get(Source::AlpacaBars, &[]).await,
            Trouble::UnusableKey,
        ));
        troubles.push((
            local(&project, &closed).get(Source::Fred, &[]).await,
            Trouble::NoKey(FRED_KEY),
        ));
        fs::remove_dir_all(&project).unwrap();
        for (trouble, expected) in troubles {
            let trouble = trouble.unwrap_err();
            assert_eq!(trouble, expected);
            let words = format!("{trouble} {trouble:?}");
            for hidden in ["dummy", "http:", "https:", "127.0.0.1", "/fred", "DGS10"] {
                assert!(!words.contains(hidden), "{words}");
            }
        }
    }
}

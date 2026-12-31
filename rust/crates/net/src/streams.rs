//! Binance's public streams for USDT-M futures. No key, and nothing is ever asked for but public market data.
//!
//! A caller names streams such as `btcusdt@depth20@100ms`. It can't name a host or a path. The library answers
//! Binance's pings by itself. This part sends pings of its own, so that a caller learns how long the way is.

use std::{fmt, time::Duration};

use futures_util::{SinkExt, StreamExt};
use tokio::{
    net::TcpStream,
    time::{Instant, sleep_until, timeout},
};
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async_with_config,
    tungstenite::{Bytes, Error, Message, error::ProtocolError, protocol::WebSocketConfig},
};

const FUTURES: &str = "wss://fstream.binance.com";
/// Encryption and handshake together.
const TIMEOUT: Duration = Duration::from_secs(20);
const PING_EVERY: Duration = Duration::from_secs(20);
/// The largest message here, 20 levels of depth, has about 2 kB.
const LARGEST: usize = 1 << 18;
/// Binance's limit for one connection is higher. The address would get too long first.
const MOST: usize = 200;

/// Binance serves order books on one path and everything else on another. The wrong one connects and stays silent.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    /// Best prices and depth.
    Public,
    /// Liquidations, mark prices, trades.
    Market,
}

/// Why a stream ended or never began. The words are for a journal: no address, and nothing the server wrote.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cut {
    BadName,
    NoConnection,
    TimedOut,
    Refused(u16),
    /// The server said goodbye, with its number for the reason if it gave one.
    Closed(Option<u16>),
    /// The connection ended without a goodbye.
    Broken,
    /// Something that isn't the protocol, or a message far too long.
    Nonsense,
}

impl fmt::Display for Cut {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Cut::BadName => write!(f, "not a stream that can be asked for"),
            Cut::NoConnection => write!(f, "no connection"),
            Cut::TimedOut => write!(f, "no connection within {} seconds", TIMEOUT.as_secs()),
            Cut::Refused(status) => write!(f, "refused (HTTP {status})"),
            Cut::Closed(Some(code)) => write!(f, "closed by the server ({code})"),
            Cut::Closed(None) => write!(f, "closed by the server"),
            Cut::Broken => write!(f, "the connection broke off"),
            Cut::Nonsense => write!(f, "the server sent something that isn't a stream"),
        }
    }
}

impl std::error::Error for Cut {}

pub struct Streams {
    host: String,
}

impl Default for Streams {
    fn default() -> Self {
        Self {
            host: FUTURES.to_owned(),
        }
    }
}

impl Streams {
    /// A made-up server on this PC, for tests. No other host can be named.
    pub fn on_this_pc(port: u16) -> Self {
        Self {
            host: format!("ws://127.0.0.1:{port}"),
        }
    }

    /// Several streams on one connection. Every message says which one it belongs to.
    pub async fn open(&self, route: Route, names: &[String]) -> Result<Stream, Cut> {
        if names.is_empty() || names.len() > MOST || !names.iter().all(|name| usable(name)) {
            return Err(Cut::BadName);
        }
        let path = match route {
            Route::Public => "public",
            Route::Market => "market",
        };
        let address = format!("{}/{path}/stream?streams={}", self.host, names.join("/"));
        let config = WebSocketConfig::default()
            .max_message_size(Some(LARGEST))
            .max_frame_size(Some(LARGEST));
        let (socket, _) = timeout(TIMEOUT, connect_async_with_config(address, Some(config), true))
            .await
            .map_err(|_| Cut::TimedOut)?
            .map_err(|e| match cut(&e) {
                Cut::Broken => Cut::NoConnection,
                other => other,
            })?;
        Ok(Stream {
            socket,
            next_ping: Instant::now(),
            asked: None,
        })
    }
}

/// A name may not lead to another path.
fn usable(name: &str) -> bool {
    let plain = |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'!' | b'@' | b'_');
    (3..=60).contains(&name.len()) && name.bytes().all(plain)
}

/// What came in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Heard {
    Text(String),
    /// The answer to our ping, and how long there and back took. It only reaches Binance's front door.
    Pong(Duration),
}

pub struct Stream {
    socket: WebSocketStream<MaybeTlsStream<TcpStream>>,
    next_ping: Instant,
    asked: Option<Instant>,
}

impl Stream {
    /// Waits for the next message. Dropping the wait loses nothing.
    pub async fn next(&mut self) -> Result<Heard, Cut> {
        loop {
            tokio::select! {
                biased;
                () = sleep_until(self.next_ping) => {
                    let now = Instant::now();
                    self.next_ping = now + PING_EVERY;
                    self.asked = Some(now);
                    self.socket.send(Message::Ping(Bytes::new())).await.map_err(|e| cut(&e))?;
                }
                message = self.socket.next() => match message {
                    None => return Err(Cut::Broken),
                    Some(Err(e)) => return Err(cut(&e)),
                    Some(Ok(Message::Text(text))) => return Ok(Heard::Text(text.as_str().to_owned())),
                    Some(Ok(Message::Pong(_))) => {
                        if let Some(asked) = self.asked.take() {
                            return Ok(Heard::Pong(asked.elapsed()));
                        }
                    }
                    Some(Ok(Message::Close(why))) => return Err(Cut::Closed(why.map(|w| w.code.into()))),
                    // The library answers a ping while it reads on.
                    Some(Ok(Message::Ping(_) | Message::Frame(_))) => {}
                    Some(Ok(Message::Binary(_))) => return Err(Cut::Nonsense),
                }
            }
        }
    }
}

/// Keeps only the kind of the error. The library's own text can contain what the server wrote.
fn cut(error: &Error) -> Cut {
    match error {
        Error::ConnectionClosed | Error::AlreadyClosed => Cut::Closed(None),
        Error::Http(answer) => Cut::Refused(answer.status().as_u16()),
        Error::Io(_) | Error::Tls(_) | Error::Protocol(ProtocolError::ResetWithoutClosingHandshake) => Cut::Broken,
        _ => Cut::Nonsense,
    }
}

#[cfg(test)]
mod tests {
    use tokio::net::TcpListener;
    use tokio_tungstenite::{
        accept_hdr_async,
        tungstenite::{
            handshake::server::{Request, Response},
            protocol::{CloseFrame, frame::coding::CloseCode},
        },
    };

    use super::*;
    use crate::web::tests::{closed, reply, server as web_server};

    type Server = WebSocketStream<TcpStream>;

    /// Accepts one connection, notes what was asked, and lets `then` do the talking.
    async fn server<F: Future<Output = ()> + Send>(
        then: impl FnOnce(Server) -> F + Send + 'static,
    ) -> (Streams, tokio::task::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let asked = tokio::spawn(async move {
            let (socket, _) = listener.accept().await.unwrap();
            let mut asked = String::new();
            #[allow(clippy::result_large_err, reason = "the library wants it so")]
            let note = |request: &Request, answer: Response| {
                asked = request.uri().to_string();
                Ok(answer)
            };
            let socket = accept_hdr_async(socket, note).await.unwrap();
            then(socket).await;
            asked
        });
        (Streams::on_this_pc(port), asked)
    }

    fn names(names: &[&str]) -> Vec<String> {
        names.iter().map(|&n| n.to_owned()).collect()
    }

    async fn talk(mut socket: Server) {
        socket.send(Message::text("{\"a\":1}")).await.unwrap();
        socket.send(Message::Ping(Bytes::from_static(b"x"))).await.unwrap();
        // Both our own ping and the answer to theirs arrive.
        let mut seen = Vec::new();
        while seen.len() < 2 {
            seen.push(socket.next().await.unwrap().unwrap());
        }
        assert!(seen.contains(&Message::Ping(Bytes::new())), "{seen:?}");
        assert!(seen.contains(&Message::Pong(Bytes::from_static(b"x"))), "{seen:?}");
        socket.flush().await.unwrap(); // the answer to our ping, which a goodbye would overtake
        let why = CloseFrame {
            code: CloseCode::Away,
            reason: "their words".into(),
        };
        socket.close(Some(why)).await.unwrap();
    }

    #[tokio::test]
    async fn asks_at_the_fixed_path_and_hands_on_what_came() {
        for (route, path) in [(Route::Public, "public"), (Route::Market, "market")] {
            let (streams, asked) = server(talk).await;
            let ask = names(&["!forceOrder@arr", "btcusdt@depth20@100ms"]);
            let mut stream = streams.open(route, &ask).await.unwrap();
            let (mut text, mut pong) = (None, None);
            let end = loop {
                match stream.next().await {
                    Ok(Heard::Text(t)) => text = Some(t),
                    Ok(Heard::Pong(p)) => pong = Some(p),
                    Err(cut) => break cut,
                }
            };
            assert_eq!(text.as_deref(), Some("{\"a\":1}"));
            assert!(pong.unwrap() < Duration::from_secs(5));
            assert_eq!(end, Cut::Closed(Some(1001)));
            assert!(!end.to_string().contains("their words"));
            let expected = format!("/{path}/stream?streams=!forceOrder@arr/btcusdt@depth20@100ms");
            assert_eq!(asked.await.unwrap(), expected);
        }
    }

    #[tokio::test]
    async fn a_cut_without_a_goodbye_is_told_apart() {
        let (streams, _asked) = server(async |socket: Server| drop(socket)).await;
        let ask = names(&["!forceOrder@arr"]);
        let mut stream = streams.open(Route::Market, &ask).await.unwrap();
        assert_eq!(stream.next().await, Err(Cut::Broken));
    }

    #[tokio::test]
    async fn nobody_there_and_a_refusal() {
        let port = |address: &str| address.rsplit(':').next().unwrap().parse().unwrap();
        let ask = names(&["btcusdt@depth20@100ms"]);
        let (address, _asked) = web_server(reply("429 Too Many Requests", "", "their words"));
        let refused = Streams::on_this_pc(port(&address)).open(Route::Public, &ask).await;
        assert_eq!(refused.err(), Some(Cut::Refused(429)));
        let nobody = Streams::on_this_pc(port(&closed())).open(Route::Public, &ask).await;
        assert_eq!(nobody.err(), Some(Cut::NoConnection));
    }

    #[tokio::test]
    async fn a_name_cannot_lead_elsewhere() {
        let streams = Streams::on_this_pc(1);
        for name in [
            "", "..", "a/b", "a?b=1", "a b", "a#bc", "a%2fb", "a&b", "a:b", "a.b", "é@depth",
        ] {
            let answer = streams.open(Route::Public, &names(&["btcusdt@depth20", name])).await;
            assert_eq!(answer.err(), Some(Cut::BadName), "{name}");
        }
        assert_eq!(streams.open(Route::Public, &[]).await.err(), Some(Cut::BadName));
    }

    #[test]
    fn the_real_host_is_encrypted_and_fixed() {
        assert_eq!(Streams::default().host, "wss://fstream.binance.com");
    }
}

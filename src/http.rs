//! Just enough HTTP for two small servers on the user's own network.
use std::collections::HashMap;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::net::TcpStream;
use std::time::Duration;

pub struct Request {
    pub method: String,
    pub path: String,
    query: HashMap<String, String>,
    headers: HashMap<String, String>,
    early: Vec<u8>,
    pub stream: TcpStream,
}

impl Request {
    pub fn read(mut stream: TcpStream) -> io::Result<Option<Self>> {
        stream.set_read_timeout(Some(Duration::from_secs(5)))?;
        stream.set_nodelay(true)?;
        let mut head = Vec::new();
        let mut chunk = [0u8; 4096];
        let end = loop {
            if let Some(at) = head.windows(4).position(|bytes| bytes == b"\r\n\r\n") {
                break at;
            }
            let count = stream.read(&mut chunk)?;
            if count == 0 || head.len() > 65_536 {
                return Ok(None);
            }
            head.extend_from_slice(&chunk[..count]);
        };
        let early = head.split_off(end + 4);
        let head = String::from_utf8_lossy(&head).into_owned();
        let mut lines = head.lines();
        let mut first = lines.next().unwrap_or("").split(' ');
        let method = first.next().unwrap_or("").to_string();
        let target = first.next().unwrap_or("/");
        let (path, query) = target.split_once('?').unwrap_or((target, ""));
        Ok(Some(Self {
            method,
            path: decode(path),
            query: query
                .split('&')
                .filter_map(|pair| pair.split_once('='))
                .map(|(key, value)| (key.to_string(), decode(value)))
                .collect(),
            headers: lines
                .filter_map(|line| line.split_once(':'))
                .map(|(key, value)| (key.to_lowercase(), value.trim().to_string()))
                .collect(),
            early,
            stream,
        }))
    }

    pub fn header(&self, name: &str) -> &str {
        self.headers.get(name).map_or("", String::as_str)
    }

    pub fn query(&self, name: &str) -> &str {
        self.query.get(name).map_or("", String::as_str)
    }

    pub fn cookie(&self, name: &str) -> &str {
        self.header("cookie")
            .split(';')
            .filter_map(|pair| pair.trim().split_once('='))
            .find(|(key, _)| *key == name)
            .map_or("", |(_, value)| value)
    }

    /// Copies the body into `out`, refusing anything over `limit`.
    pub fn body_to(&mut self, out: &mut impl Write, limit: u64) -> io::Result<u64> {
        let length: u64 = self.header("content-length").parse().unwrap_or(0);
        if length > limit {
            return Err(io::Error::other("too large"));
        }
        let early = std::mem::take(&mut self.early);
        let mut done = (early.len() as u64).min(length);
        out.write_all(&early[..done as usize])?;
        self.stream.set_read_timeout(Some(Duration::from_secs(30)))?;
        let mut chunk = vec![0u8; 65_536];
        while done < length {
            let count = self.stream.read(&mut chunk)?;
            if count == 0 {
                return Err(io::ErrorKind::UnexpectedEof.into());
            }
            let count = (count as u64).min(length - done) as usize;
            out.write_all(&chunk[..count])?;
            done += count as u64;
        }
        Ok(done)
    }

    pub fn text(&mut self) -> io::Result<String> {
        let mut body = Vec::new();
        self.body_to(&mut body, 8_000_000)?;
        Ok(String::from_utf8_lossy(&body).into_owned())
    }

    pub fn reply(&mut self, status: &str, kind: &str, extra: &str, body: &[u8]) -> io::Result<()> {
        write!(
            self.stream,
            "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n{extra}\r\n",
            body.len()
        )?;
        if self.method != "HEAD" {
            self.stream.write_all(body)?;
        }
        Ok(())
    }

    /// Sends a file, or the part of it that was asked for. iPhones only play
    /// audio from servers that can do the second.
    pub fn reply_file(&mut self, mut file: File, kind: &str, extra: &str) -> io::Result<()> {
        let size = file.metadata()?.len();
        let range = self.header("range").strip_prefix("bytes=").map(str::to_owned);
        let (start, end) = match range.as_deref().and_then(|range| range.split_once('-')) {
            Some(("", tail)) => (size.saturating_sub(tail.parse().unwrap_or(0)), size - 1),
            Some((start, end)) => (
                start.parse().unwrap_or(0),
                end.parse().unwrap_or(u64::MAX).min(size.saturating_sub(1)),
            ),
            None => (0, size.saturating_sub(1)),
        };
        if size == 0 || start > end {
            let extra = format!("Content-Range: bytes */{size}\r\n");
            return self.reply("416 Range Not Satisfiable", kind, &extra, b"");
        }
        let length = end - start + 1;
        let (status, part) = match range {
            Some(_) => ("206 Partial Content", format!("Content-Range: bytes {start}-{end}/{size}\r\n")),
            None => ("200 OK", String::new()),
        };
        write!(
            self.stream,
            "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {length}\r\nAccept-Ranges: bytes\r\n{part}{extra}Connection: close\r\n\r\n"
        )?;
        if self.method != "HEAD" {
            file.seek(SeekFrom::Start(start))?;
            io::copy(&mut file.take(length), &mut self.stream)?;
        }
        Ok(())
    }
}

pub fn decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        let hex = (bytes[index] == b'%')
            .then(|| bytes.get(index + 1..index + 3))
            .flatten()
            .and_then(|digits| std::str::from_utf8(digits).ok())
            .and_then(|digits| u8::from_str_radix(digits, 16).ok());
        match hex {
            Some(byte) => {
                out.push(byte);
                index += 3;
            }
            None => {
                out.push(if bytes[index] == b'+' { b' ' } else { bytes[index] });
                index += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

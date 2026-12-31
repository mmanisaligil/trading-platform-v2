use std::io::{BufRead, BufReader, Read};

use flate2::{
    Crc, CrcReader,
    read::{DeflateDecoder, MultiGzDecoder},
};

/// The first file inside a zip, checked against its own checksum.
pub(crate) fn unzip(zip: &[u8]) -> Result<Vec<u8>, String> {
    let (packed, method, checksum) = packed(zip).ok_or("not a readable zip")?;
    let mut content = Vec::new();
    if method == 8 {
        let mut unpacked = DeflateDecoder::new(packed);
        unpacked.read_to_end(&mut content).map_err(|_| "not a readable zip")?;
    } else {
        content.extend(packed);
    }
    let mut crc = Crc::new();
    crc.update(&content);
    if crc.sum() == checksum {
        Ok(content)
    } else {
        Err("bad checksum".into())
    }
}

/// The lines of the first file inside a zip, one after the other, so that a large file is never in memory as a whole. The
/// checksum is known only at the end: what `each` has made of the lines counts only when this gives no error.
pub(crate) fn lines_in_zip(zip: &[u8], each: impl FnMut(&[u8]) -> Result<(), String>) -> Result<(), String> {
    let (packed, method, checksum) = packed(zip).ok_or("not a readable zip")?;
    let content: Box<dyn Read> = if method == 8 {
        Box::new(DeflateDecoder::new(packed))
    } else {
        Box::new(packed)
    };
    let mut content = CrcReader::new(content);
    lines(&mut content, each)?;
    if content.crc().sum() == checksum {
        Ok(())
    } else {
        Err("bad checksum".into())
    }
}

/// The lines of a text packed with gzip, or of a plain one: a server may have unpacked it already.
pub(crate) fn lines_in_gzip(gzip: &[u8], each: impl FnMut(&[u8]) -> Result<(), String>) -> Result<(), String> {
    if gzip.starts_with(&[0x1f, 0x8b]) {
        lines(MultiGzDecoder::new(gzip), each)
    } else {
        lines(gzip, each)
    }
}

fn lines(from: impl Read, mut each: impl FnMut(&[u8]) -> Result<(), String>) -> Result<(), String> {
    let mut from = BufReader::with_capacity(1 << 18, from);
    let mut line = Vec::new();
    loop {
        line.clear();
        let read = from.read_until(b'\n', &mut line);
        if read.map_err(|_| "a file that can't be unpacked")? == 0 {
            return Ok(());
        }
        let text = line.strip_suffix(b"\n").unwrap_or(&line);
        each(text.strip_suffix(b"\r").unwrap_or(text))?;
    }
}

/// The packed bytes of the first file, how they are packed, and the checksum of the content.
fn packed(zip: &[u8]) -> Option<(&[u8], usize, u32)> {
    let short = |at: usize| Some(usize::from(u16::from_le_bytes(zip.get(at..at + 2)?.try_into().ok()?)));
    let long = |at: usize| Some(u32::from_le_bytes(zip.get(at..at + 4)?.try_into().ok()?));
    // The list of files stands at the end, and it knows the sizes. The header before a file may not.
    let end = zip.windows(4).rposition(|w| w == b"PK\x05\x06")?;
    let entry = long(end + 16)? as usize;
    let (method, checksum) = (short(entry + 10)?, long(entry + 16)?);
    let (size, header) = (long(entry + 20)? as usize, long(entry + 42)? as usize);
    let from = header + 30 + short(header + 26)? + short(header + 28)?;
    Some((zip.get(from..from.checked_add(size)?)?, method, checksum))
}

/// A zip with one stored file, for tests.
#[cfg(test)]
pub(crate) fn stored(text: &[u8]) -> Vec<u8> {
    let mut crc = Crc::new();
    crc.update(text);
    let sum = crc.sum().to_le_bytes();
    let size = (text.len() as u32).to_le_bytes();
    let mut zip = b"PK\x03\x04\x14\0\0\0\0\0\0\0\0\0".to_vec();
    zip.extend(sum);
    zip.extend([size, size].concat());
    zip.extend([1, 0, 0, 0, b'a']);
    zip.extend(text);
    let list = zip.len() as u32;
    zip.extend(b"PK\x01\x02\x14\0\x14\0\0\0\0\0\0\0\0\0");
    zip.extend(sum);
    zip.extend([size, size].concat());
    zip.extend([1, 0]);
    zip.extend([0; 16]);
    zip.push(b'a');
    zip.extend(b"PK\x05\x06\0\0\0\0\x01\0\x01\0\x2f\0\0\0");
    zip.extend(list.to_le_bytes());
    zip.extend([0, 0]);
    zip
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use flate2::{Compression, write::GzEncoder};

    use super::*;

    fn joined(
        read: impl FnOnce(&mut dyn FnMut(&[u8]) -> Result<(), String>) -> Result<(), String>,
    ) -> Result<String, String> {
        let mut all = Vec::new();
        read(&mut |line| {
            all.push(String::from_utf8_lossy(line).into_owned());
            Ok(())
        })?;
        Ok(all.join("|"))
    }

    /// Cut off anywhere or with any byte changed, a zip gives an error or the right text, and never stops the program.
    #[test]
    fn a_broken_zip_is_refused() {
        let text = b"1,2\n";
        let zip = stored(text);
        let through = |zip: &[u8]| joined(|each| lines_in_zip(zip, each));
        assert_eq!(unzip(&zip).unwrap(), text);
        assert_eq!(through(&zip).unwrap(), "1,2");
        for length in 0..zip.len() - 2 {
            assert!(unzip(&zip[..length]).is_err(), "{length}");
            assert!(through(&zip[..length]).is_err(), "{length}");
        }
        for at in 0..zip.len() {
            for change in [1, 0x80, 0xff] {
                let mut broken = zip.clone();
                broken[at] ^= change;
                assert!(unzip(&broken).is_err() || unzip(&broken).unwrap() == text, "{at}");
                assert!(through(&broken).is_err() || through(&broken).unwrap() == "1,2", "{at}");
            }
        }
    }

    #[test]
    fn lines_come_out_of_a_gzip_and_a_cut_one_is_refused() {
        let mut gzip = GzEncoder::new(Vec::new(), Compression::default());
        gzip.write_all(b"a,1\r\n\nb,2").unwrap();
        let gzip = gzip.finish().unwrap();
        let through = |bytes: &[u8]| joined(|each| lines_in_gzip(bytes, each));
        assert_eq!(through(&gzip).unwrap(), "a,1||b,2");
        assert_eq!(through(b"a,1\nb,2\n").unwrap(), "a,1|b,2");
        assert!(through(&gzip[..gzip.len() - 3]).is_err());
    }
}

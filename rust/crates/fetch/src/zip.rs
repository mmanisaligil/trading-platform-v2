use std::io::Read;

use flate2::{Crc, read::DeflateDecoder};

/// The first file inside a zip, checked against its own checksum.
pub(crate) fn unzip(zip: &[u8]) -> Result<Vec<u8>, String> {
    open(zip).ok_or("not a readable zip")?
}

fn open(zip: &[u8]) -> Option<Result<Vec<u8>, String>> {
    let short = |at: usize| Some(usize::from(u16::from_le_bytes(zip.get(at..at + 2)?.try_into().ok()?)));
    let long = |at: usize| Some(u32::from_le_bytes(zip.get(at..at + 4)?.try_into().ok()?));
    // The list of files stands at the end, and it knows the sizes. The header before a file may not.
    let end = zip.windows(4).rposition(|w| w == b"PK\x05\x06")?;
    let entry = long(end + 16)? as usize;
    let (method, checksum) = (short(entry + 10)?, long(entry + 16)?);
    let (size, header) = (long(entry + 20)? as usize, long(entry + 42)? as usize);
    let from = header + 30 + short(header + 26)? + short(header + 28)?;
    let packed = zip.get(from..from.checked_add(size)?)?;
    let mut content = Vec::new();
    if method == 8 {
        DeflateDecoder::new(packed).read_to_end(&mut content).ok()?;
    } else {
        content.extend(packed);
    }
    let mut crc = Crc::new();
    crc.update(&content);
    Some(if crc.sum() == checksum {
        Ok(content)
    } else {
        Err("bad checksum".into())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Cut off anywhere or with any byte changed, a zip gives an error or the right text, and never stops the program.
    #[test]
    fn a_broken_zip_is_refused() {
        // One stored file `a` with the text "1,2\n".
        let text = b"1,2\n";
        let mut crc = Crc::new();
        crc.update(text);
        let sum = crc.sum().to_le_bytes();
        let mut zip = b"PK\x03\x04\x14\0\0\0\0\0\0\0\0\0".to_vec();
        zip.extend(sum);
        zip.extend([4, 0, 0, 0, 4, 0, 0, 0, 1, 0, 0, 0, b'a']);
        zip.extend(text);
        let list = zip.len() as u32;
        zip.extend(b"PK\x01\x02\x14\0\x14\0\0\0\0\0\0\0\0\0");
        zip.extend(sum);
        zip.extend([4, 0, 0, 0, 4, 0, 0, 0, 1, 0]);
        zip.extend([0; 16]);
        zip.push(b'a');
        zip.extend(b"PK\x05\x06\0\0\0\0\x01\0\x01\0\x2f\0\0\0");
        zip.extend(list.to_le_bytes());
        zip.extend([0, 0]);
        assert_eq!(unzip(&zip).unwrap(), text);
        for length in 0..zip.len() - 2 {
            assert!(unzip(&zip[..length]).is_err(), "{length}");
        }
        for at in 0..zip.len() {
            for change in [1, 0x80, 0xff] {
                let mut broken = zip.clone();
                broken[at] ^= change;
                assert!(unzip(&broken).is_err() || unzip(&broken).unwrap() == text, "{at}");
            }
        }
    }
}

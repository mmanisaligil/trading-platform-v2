use std::{
    fs::{self, File, TryLockError},
    io::{self, Write},
    path::{Path, PathBuf},
};

/// Files are written here first. It is a folder of its own because the lab lists the files of the others.
const PART: &str = ".part";

/// A market data folder that is written to. Only one download at a time may do so.
#[derive(Debug)]
pub struct Folder {
    root: PathBuf,
    refresh: bool,
    _lock: File,
}

impl Folder {
    /// `refresh`: replace files that exist.
    pub fn open(root: &Path, refresh: bool) -> Result<Self, String> {
        let why = |e: io::Error| format!("{}: {e}", root.display());
        fs::create_dir_all(root.join(PART)).map_err(why)?;
        let lock = File::create(root.join(PART).join("lock")).map_err(why)?;
        match lock.try_lock() {
            Ok(()) => {}
            Err(TryLockError::WouldBlock) => return Err(format!("another download is writing to {}", root.display())),
            Err(TryLockError::Error(e)) => return Err(why(e)),
        }
        Ok(Self {
            root: root.to_owned(),
            refresh,
            _lock: lock,
        })
    }

    pub fn has(&self, name: &str) -> bool {
        self.root.join(name).is_file()
    }

    /// Should this file be downloaded?
    pub fn wants(&self, name: &str) -> bool {
        self.refresh || !self.has(name)
    }

    pub(crate) fn refresh(&self) -> bool {
        self.refresh
    }

    pub(crate) fn read(&self, name: &str) -> Result<Vec<u8>, String> {
        fs::read(self.root.join(name)).map_err(|e| format!("{name}: {e}"))
    }

    /// The file appears whole or not at all.
    pub(crate) fn write(&self, name: &str, content: &[u8]) -> Result<(), String> {
        let to = self.root.join(name);
        let part = self.root.join(PART).join(name.replace('/', "~"));
        let steps = || {
            fs::create_dir_all(to.parent().expect("a file in the folder"))?;
            let mut file = File::create(&part)?;
            file.write_all(content)?;
            file.sync_all()?;
            drop(file);
            fs::rename(&part, &to)
        };
        steps().map_err(|e| format!("{name}: {e}"))
    }

    /// Names of the `.bin` files in a folder without their ending, in order. None when there is no such folder.
    pub(crate) fn names(&self, folder: &str) -> Result<Option<Vec<String>>, String> {
        let why = |e: io::Error| format!("{folder}: {e}");
        let entries = match fs::read_dir(self.root.join(folder)) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(why(e)),
        };
        let mut names = Vec::new();
        for entry in entries {
            let name = entry.map_err(why)?.file_name();
            names.extend(name.to_str().and_then(|n| n.strip_suffix(".bin")).map(str::to_owned));
        }
        names.sort();
        Ok(Some(names))
    }

    /// Rows of N numbers, as a JavaScript `Float64Array` stores them.
    pub(crate) fn rows<const N: usize>(&self, name: &str) -> Result<Vec<[f64; N]>, String> {
        let bytes = self.read(name)?;
        let (numbers, rest) = bytes.as_chunks::<8>();
        let (rows, half) = numbers.as_chunks::<N>();
        if !rest.is_empty() || !half.is_empty() {
            return Err(format!("{name} ends in the middle of a row"));
        }
        Ok(rows.iter().map(|row| row.map(f64::from_le_bytes)).collect())
    }

    pub(crate) fn write_rows<const N: usize>(&self, name: &str, rows: &[[f64; N]]) -> Result<(), String> {
        let bytes: Vec<u8> = rows.as_flattened().iter().flat_map(|x| x.to_le_bytes()).collect();
        self.write(name, &bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_replaced_only_by_a_whole_one() {
        let dir = std::env::temp_dir().join(format!("downloads folder {}", std::process::id()));
        let folder = Folder::open(&dir, true).unwrap();
        folder.write("a/b.bin", b"old").unwrap();
        // Something stands where the new file is written first.
        let part = dir.join(PART).join("a~b.bin");
        fs::create_dir(&part).unwrap();
        assert!(folder.write("a/b.bin", b"new").is_err());
        assert_eq!(folder.read("a/b.bin").unwrap(), b"old");
        fs::remove_dir(&part).unwrap();
        folder.write("a/b.bin", b"new").unwrap();
        assert_eq!(folder.read("a/b.bin").unwrap(), b"new");
        assert_eq!(fs::read_dir(dir.join(PART)).unwrap().count(), 1); // the lock
        drop(folder);
        fs::remove_dir_all(&dir).unwrap();
    }
}

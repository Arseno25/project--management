use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::time::Duration;

use tokio::io::{AsyncRead, AsyncReadExt};
use tokio::process::Command;
use tokio::time::timeout;

pub const MAX_PDF_BYTES: usize = 2 * 1024 * 1024;
const MAX_PAGES: usize = 20;
const MAX_TEXT_CHARS: usize = 40_000;
const METADATA_BYTES: usize = 16 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum PdfExtractError {
    InvalidPdf,
    Encrypted,
    NoText,
    TooLarge,
    TooManyPages,
    TooMuchText,
    Timeout,
    Unavailable,
}

pub async fn extract_pdf_text(bytes: &[u8]) -> Result<String, PdfExtractError> {
    if bytes.len() > MAX_PDF_BYTES {
        return Err(PdfExtractError::TooLarge);
    }
    if !bytes.starts_with(b"%PDF-") {
        return Err(PdfExtractError::InvalidPdf);
    }

    let folder = tempfile::tempdir().map_err(|_| PdfExtractError::Unavailable)?;
    let path = folder.path().join("brief.pdf");
    tokio::fs::write(&path, bytes)
        .await
        .map_err(|_| PdfExtractError::Unavailable)?;
    timeout(Duration::from_secs(5), read_pdf(&path))
        .await
        .map_err(|_| PdfExtractError::Timeout)?
}

async fn read_pdf(path: &Path) -> Result<String, PdfExtractError> {
    let mut info = Command::new("pdfinfo");
    info.arg(path);
    let output = run(info, METADATA_BYTES, PdfExtractError::InvalidPdf).await?;
    if output
        .stderr
        .windows(b"Incorrect password".len())
        .any(|part| part == b"Incorrect password")
    {
        return Err(PdfExtractError::Encrypted);
    }
    if !output.status.success() {
        return Err(PdfExtractError::InvalidPdf);
    }
    let info = String::from_utf8_lossy(&output.stdout);
    let fields = || info.lines().filter_map(|line| line.split_once(':'));
    if fields().any(|(key, value)| key == "Encrypted" && value.trim().starts_with("yes")) {
        return Err(PdfExtractError::Encrypted);
    }
    let pages = fields()
        .find(|(key, _)| *key == "Pages")
        .and_then(|(_, value)| value.trim().parse::<usize>().ok())
        .filter(|&pages| pages > 0)
        .ok_or(PdfExtractError::InvalidPdf)?;
    if pages > MAX_PAGES {
        return Err(PdfExtractError::TooManyPages);
    }

    let mut text = Command::new("pdftotext");
    text.args(["-enc", "UTF-8"]).arg(path).arg("-");
    let output = run(text, MAX_TEXT_CHARS * 4, PdfExtractError::TooMuchText).await?;
    if !output.status.success() {
        return Err(PdfExtractError::InvalidPdf);
    }
    let text = String::from_utf8(output.stdout).map_err(|_| PdfExtractError::InvalidPdf)?;
    let text = text.trim();
    if text.chars().count() > MAX_TEXT_CHARS {
        return Err(PdfExtractError::TooMuchText);
    }
    if !text.chars().any(char::is_alphanumeric) {
        return Err(PdfExtractError::NoText);
    }
    Ok(text.replace('\u{c}', "\n"))
}

struct Output {
    status: ExitStatus,
    stdout: Vec<u8>,
    stderr: Vec<u8>,
}

async fn run(mut command: Command, limit: usize, over_limit: PdfExtractError) -> Result<Output, PdfExtractError> {
    let mut child = command
        .env_clear()
        .env(
            "PATH",
            std::env::var_os("PATH").unwrap_or_else(|| "/usr/bin:/bin".into()),
        )
        .env("LC_ALL", "C")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| PdfExtractError::Unavailable)?;
    let stdout = child.stdout.take().ok_or(PdfExtractError::Unavailable)?;
    let stderr = child.stderr.take().ok_or(PdfExtractError::Unavailable)?;
    let wait = async { child.wait().await.map_err(|_| PdfExtractError::Unavailable) };
    let (stdout, stderr, status) = tokio::try_join!(
        read_limited(stdout, limit, over_limit),
        read_limited(stderr, METADATA_BYTES, PdfExtractError::InvalidPdf),
        wait,
    )?;
    Ok(Output { status, stdout, stderr })
}

async fn read_limited(
    pipe: impl AsyncRead + Unpin,
    limit: usize,
    over_limit: PdfExtractError,
) -> Result<Vec<u8>, PdfExtractError> {
    let mut bytes = Vec::new();
    pipe.take((limit + 1) as u64)
        .read_to_end(&mut bytes)
        .await
        .map_err(|_| PdfExtractError::Unavailable)?;
    if bytes.len() > limit {
        return Err(over_limit);
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests;

use super::{MAX_PDF_BYTES, PdfExtractError, extract_pdf_text};

pub(crate) const BRIEF: &[u8] = include_bytes!("../../../tests/fixtures/project-brief/brief.pdf");
const SCAN: &[u8] = include_bytes!("../../../tests/fixtures/project-brief/scan.pdf");
const ENCRYPTED: &[u8] = include_bytes!("../../../tests/fixtures/project-brief/encrypted.pdf");

#[tokio::test]
async fn extracts_text_and_rejects_scans_encrypted_and_corrupt_pdfs() {
    let text = extract_pdf_text(BRIEF).await.unwrap();
    assert!(text.contains("katalog produk"));
    assert!(text.contains("panduan admin"));
    assert_eq!(extract_pdf_text(SCAN).await, Err(PdfExtractError::NoText));
    assert_eq!(extract_pdf_text(ENCRYPTED).await, Err(PdfExtractError::Encrypted));
    assert_eq!(
        extract_pdf_text(b"%PDF-1.7\ninvalid").await,
        Err(PdfExtractError::InvalidPdf)
    );
}

#[tokio::test]
async fn enforces_upload_page_and_text_limits() {
    let footer = BRIEF
        .windows(b"startxref".len())
        .rposition(|part| part == b"startxref")
        .unwrap();
    let mut at_limit = BRIEF[..footer].to_vec();
    at_limit.resize(MAX_PDF_BYTES - (BRIEF.len() - footer), b'\n');
    at_limit.extend_from_slice(&BRIEF[footer..]);
    assert!(extract_pdf_text(&at_limit).await.is_ok());
    at_limit.push(b' ');
    assert_eq!(extract_pdf_text(&at_limit).await, Err(PdfExtractError::TooLarge));
    let many_pages = include_bytes!("../../../tests/fixtures/project-brief/many-pages.pdf");
    assert_eq!(extract_pdf_text(many_pages).await, Err(PdfExtractError::TooManyPages));
    let much_text = include_bytes!("../../../tests/fixtures/project-brief/long-text.pdf");
    assert_eq!(extract_pdf_text(much_text).await, Err(PdfExtractError::TooMuchText));
}

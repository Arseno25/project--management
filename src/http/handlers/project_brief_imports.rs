use std::time::Instant;

use laravel::auth::Authenticated;
use laravel::http::{HeaderValue, IntoResponse, UploadedFile, header};
use laravel::prelude::*;
use laravel::validation::ValidRequest;
use serde_json::json;

use crate::config::services::ProjectBriefAi;
use crate::models::User;
use crate::project_brief::pdf::{MAX_PDF_BYTES, PdfExtractError, extract_pdf_text};
use crate::project_brief::provider::{BriefAiError, generate_brief};

pub const MAX_MULTIPART_BYTES: usize = MAX_PDF_BYTES + 64 * 1024;

#[laravel::input]
#[validate(authenticated)]
pub struct ImportInput {
    document: Option<UploadedFile>,
}

fn config() -> Option<ProjectBriefAi> {
    laravel::config()
        .get::<ProjectBriefAi>()
        .filter(|config| config.ready())
        .cloned()
}

pub fn available() -> bool {
    config().is_some()
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<ImportInput>,
) -> laravel::Result<Response> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;

    let started = Instant::now();
    let request_id = input.request().id().map(str::to_owned);
    let fail = |status, code| {
        tracing::info!(
            request_id = request_id.as_deref().unwrap_or_default(),
            elapsed_ms = started.elapsed().as_millis() as u64,
            code,
            "Project brief import failed"
        );
        let body = if status == StatusCode::UNPROCESSABLE_ENTITY {
            // Inertia useHttp consumes validation details from errors on 422.
            json!({ "code": code, "errors": { "document": [code] } })
        } else {
            json!({ "code": code })
        };
        private_response((status, Json(body)))
    };

    let Some(document) = input.document.as_ref() else {
        return Ok(fail(StatusCode::UNPROCESSABLE_ENTITY, "invalid_pdf"));
    };
    if document.size() > MAX_PDF_BYTES as u64 {
        return Ok(fail(StatusCode::UNPROCESSABLE_ENTITY, "pdf_too_large"));
    }
    if document.extension() != Some("pdf") {
        return Ok(fail(StatusCode::UNPROCESSABLE_ENTITY, "invalid_pdf"));
    }
    let Some(config) = config() else {
        return Ok(fail(StatusCode::SERVICE_UNAVAILABLE, "ai_unavailable"));
    };

    let bytes = match document.bytes().await {
        Ok(bytes) => bytes,
        Err(_) => return Ok(fail(StatusCode::SERVICE_UNAVAILABLE, "pdf_unavailable")),
    };
    let text = match extract_pdf_text(&bytes).await {
        Ok(text) => text,
        Err(error) => {
            let (status, code) = match error {
                PdfExtractError::InvalidPdf => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_pdf"),
                PdfExtractError::Encrypted => (StatusCode::UNPROCESSABLE_ENTITY, "pdf_encrypted"),
                PdfExtractError::NoText => (StatusCode::UNPROCESSABLE_ENTITY, "pdf_no_text"),
                PdfExtractError::TooLarge => (StatusCode::UNPROCESSABLE_ENTITY, "pdf_too_large"),
                PdfExtractError::TooManyPages => (StatusCode::UNPROCESSABLE_ENTITY, "pdf_too_many_pages"),
                PdfExtractError::TooMuchText => (StatusCode::UNPROCESSABLE_ENTITY, "pdf_too_much_text"),
                PdfExtractError::Timeout => (StatusCode::GATEWAY_TIMEOUT, "pdf_timeout"),
                PdfExtractError::Unavailable => (StatusCode::SERVICE_UNAVAILABLE, "pdf_unavailable"),
            };
            return Ok(fail(status, code));
        }
    };
    drop(bytes);
    drop(input);

    match generate_brief(&config, &text).await {
        Ok(draft) if draft.is_empty() => Ok(fail(StatusCode::UNPROCESSABLE_ENTITY, "brief_empty")),
        Ok(draft) => Ok(private_response(Json(draft))),
        Err(error) => {
            let (status, code) = match error {
                BriefAiError::Unavailable => (StatusCode::SERVICE_UNAVAILABLE, "ai_unavailable"),
                BriefAiError::Busy => (StatusCode::SERVICE_UNAVAILABLE, "ai_busy"),
                BriefAiError::Timeout => (StatusCode::GATEWAY_TIMEOUT, "ai_timeout"),
                BriefAiError::Failed => (StatusCode::BAD_GATEWAY, "ai_failed"),
                BriefAiError::InvalidResponse => (StatusCode::BAD_GATEWAY, "ai_invalid_response"),
            };
            Ok(fail(status, code))
        }
    }
}

fn private_response(body: impl IntoResponse) -> Response {
    let mut response = body.into_response();
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("private, no-store"));
    response
}

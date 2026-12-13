use base64::{Engine, engine::general_purpose::STANDARD};
use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::http::UploadedFile;
use laravel::inertia;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::invoice_billing::{self, invalid};
use crate::models::{Invoice, User};

#[derive(db::FromRow, Serialize)]
pub struct Attachment {
    id: u64,
    kind: String,
    reference: String,
    state: String,
    created_at: Timestamp,
}

#[laravel::input]
#[validate(authenticated)]
pub struct Upload {
    #[validate(required, one_of("tax_invoice", "withholding", "payment_proof"))]
    kind: String,
    #[validate(required, max_length(120))]
    reference: String,
    #[validate(required, one_of("original", "replacement", "cancelled"))]
    state: String,
    #[validate(required, bail, max_kilobytes(2048), mimes("pdf"))]
    document: UploadedFile,
}

pub async fn list(invoice_id: u64) -> laravel::Result<Vec<Attachment>> {
    db::table("invoice_attachments")
        .select(["id", "kind", "reference", "state", "created_at"])
        .filter(col("invoice_id").eq(invoice_id))
        .order_by(col("id").desc())
        .get()
        .await
}

pub async fn store(
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<Upload>,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    if !matches!(invoice.status.as_str(), "issued" | "void") {
        return Err(invalid("document", "Terbitkan invoice sebelum mengarsipkan dokumen pendukung.").into());
    }
    if input.kind != "tax_invoice" && input.state != "original" {
        return Err(invalid("state", "Status pengganti dan batal hanya berlaku untuk Faktur Pajak.").into());
    }
    let pdf = input.document.bytes().await?;
    if !pdf.starts_with(b"%PDF-") {
        return Err(invalid("document", "Unggah dokumen berformat PDF.").into());
    }
    db::transaction(async |_| {
        invoice_billing::lock(invoice.id).await?;
        let invoice_id = invoice.id;
        let Upload {
            kind, reference, state, ..
        } = &input;
        let pdf_base64 = STANDARD.encode(pdf);
        let now = laravel::now().timestamp();
        let inserted = db::query!(
            "INSERT INTO invoice_attachments (invoice_id, kind, reference, state, pdf_base64, created_at)
             VALUES ({invoice_id}, {kind}, {reference}, {state}, {pdf_base64}, {now})
             ON CONFLICT (invoice_id, kind, reference, state) DO NOTHING"
        )
        .insert()
        .await?
        .rows_affected();
        if inserted == 0 {
            return Err(invalid("reference", "Dokumen dengan referensi ini sudah diarsipkan.").into());
        }
        invoice_billing::event(invoice.id, Some(&user), "attachment_added", Some(reference)).await
    })
    .await?;
    inertia::flash("message", "Dokumen pendukung diarsipkan.")?;
    Ok(redirect!(super::invoices::show, &invoice))
}

pub async fn show(
    invoice: Invoice,
    Params((_, id)): Params<(u64, u64)>,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Response> {
    invoice.require_access(&user)?;
    let data: String = db::table("invoice_attachments")
        .filter(col("invoice_id").eq(invoice.id) & col("id").eq(id))
        .value("pdf_base64")
        .await?
        .or_abort(404)?;
    let pdf = STANDARD.decode(data).map_err(std::io::Error::other)?;
    Ok((
        [
            ("content-type", "application/pdf".to_owned()),
            ("content-disposition", format!("attachment; filename=dokumen-{id}.pdf")),
            ("x-content-type-options", "nosniff".to_owned()),
        ],
        pdf,
    )
        .into_response())
}

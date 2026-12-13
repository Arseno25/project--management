use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use laravel::auth::Authenticated;
use laravel::crypt;
use laravel::db::{self, col, values};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::Span;
use serde_json::json;

use crate::invoice_billing::{self, Balance, invalid};
use crate::models::{Invoice, User};

use super::invoices;

pub fn url(invoice: &Invoice) -> laravel::Result<Option<String>> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    if invoice.status != "issued" || !invoice.portal_expires_on.is_some_and(|day| day >= today) {
        return Ok(None);
    }
    let claims = format!("invoice-portal:{}:{}", invoice.id, invoice.portal_version);
    let token = URL_SAFE_NO_PAD.encode(crypt::encrypt_string(&claims)?);
    Ok(Some(format!("/tagihan/{token}")))
}

pub async fn access(token: &str) -> laravel::Result<Invoice> {
    laravel::abort_unless(token.len() <= 1024, 404)?;
    let claims = URL_SAFE_NO_PAD
        .decode(token)
        .ok()
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .and_then(|encrypted| crypt::decrypt_string(&encrypted).ok())
        .or_abort(404)?;
    let Some((id, version)) = claims
        .strip_prefix("invoice-portal:")
        .and_then(|claims| claims.split_once(':'))
    else {
        laravel::abort!(404);
    };
    let id = id.parse::<u64>().ok().or_abort(404)?;
    let version = version.parse::<i32>().ok().or_abort(404)?;
    let invoice = Invoice::find(id).await?.or_abort(404)?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    laravel::abort_unless(
        invoice.status == "issued"
            && invoice.portal_version == version
            && invoice.portal_expires_on.is_some_and(|day| day >= today),
        404,
    )?;
    Ok(invoice)
}

pub async fn store(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        if current.status != "issued" {
            return Err(invalid("invoice", "Terbitkan invoice sebelum membuat tautan klien.").into());
        }
        let expires = laravel::now()
            .in_tz("Asia/Makassar")?
            .date()
            .checked_add(Span::new().days(14))?;
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! {
                portal_version: current.portal_version + 1, portal_expires_on: expires
            })
            .await?;
        invoice_billing::event(invoice.id, Some(&user), "portal_opened", Some(&expires.to_string())).await
    })
    .await?;
    inertia::flash("message", "Tautan klien siap dibagikan.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn destroy(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! {
                portal_version: current.portal_version + 1, portal_expires_on: None::<laravel::time::civil::Date>
            })
            .await?;
        invoice_billing::event(invoice.id, Some(&user), "portal_revoked", None).await
    })
    .await?;
    inertia::flash("message", "Tautan klien dicabut.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn show(Params(token): Params<String>) -> laravel::Result<Page> {
    let invoice = access(&token).await?;
    let entries = invoice_billing::entries(invoice.id).await?;
    let total = invoice.total();
    let balance = Balance::calculate(total, &entries);
    let receipts = entries.into_iter().filter(|entry| entry.reversed_at.is_none() && entry.kind == "payment").map(|entry| {
        json!({ "id": entry.id, "amount": entry.amount, "recorded_on": entry.recorded_on, "method": entry.method })
    }).collect::<Vec<_>>();
    let details = json!({
        "number": invoice.display_number(), "title": invoice.title, "client": invoice.project.client_name,
        "sender": invoice.sender_name, "due_on": invoice.due_on, "total": total, "currency": "IDR",
        "payment_methods": invoice.customization.as_ref().map(|customization| &customization.payments),
        "payment_note": invoice.notes,
    });
    let can_pay = crate::invoice_gateway::available() && balance.remaining > 0;
    Ok(inertia::render("Invoices/Portal", props! { details, balance, receipts, token, can_pay }).encrypt_history(true))
}

pub async fn pdf(Params(token): Params<String>) -> laravel::Result<Response> {
    let invoice = access(&token).await?;
    let pdf = invoice_billing::archived_pdf(invoice.id).await?;
    Ok((
        [
            ("content-type", "application/pdf".to_owned()),
            (
                "content-disposition",
                format!("attachment; filename=\"{}.pdf\"", invoice.display_number()),
            ),
            ("x-content-type-options", "nosniff".to_owned()),
        ],
        pdf,
    )
        .into_response())
}

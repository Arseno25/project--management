use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::prelude::*;

use crate::invoice_billing::{self, Balance, invalid};
use crate::models::{Invoice, User};

use super::invoices;

#[laravel::input]
#[validate(authenticated)]
pub struct VoidInput {
    #[validate(required, min_length(5), max_length(350))]
    reason: String,
}

pub async fn store(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "issue")?;
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        if current.status == "issued" {
            return Ok(());
        }
        if !current.editable() && current.status != "review" {
            return Err(invalid("invoice", "Invoice yang dibatalkan tidak bisa diterbitkan kembali.").into());
        }
        if user.invoice_role.as_deref() == Some("approver") && current.status != "review" {
            return Err(invalid(
                "invoice",
                "Finance perlu mengajukan invoice untuk persetujuan terlebih dahulu.",
            )
            .into());
        }
        invoice_billing::publish(current, Some(&user)).await
    })
    .await?;
    inertia::flash("message", "Invoice diterbitkan dan PDF final diarsipkan.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn destroy(
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<VoidInput>,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "issue")?;
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        if current.status == "void" {
            return Ok(());
        }
        if current.status != "issued" {
            return Err(invalid("reason", "Hanya invoice terbit yang bisa dibatalkan.").into());
        }
        let entries = invoice_billing::entries(invoice.id).await?;
        let balance = Balance::calculate(current.total(), &entries);
        if balance.paid > 0 || balance.credited > 0 {
            return Err(invalid(
                "reason",
                "Selesaikan pembayaran atau nota kredit yang tercatat sebelum membatalkan.",
            )
            .into());
        }
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! { status: "void" })
            .await?;
        invoice_billing::event(invoice.id, Some(&user), "voided", Some(&input.reason)).await
    })
    .await?;
    inertia::flash("message", "Invoice dibatalkan. Dokumen dan riwayat tersimpan.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn show(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    invoice.require_access(&user)?;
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

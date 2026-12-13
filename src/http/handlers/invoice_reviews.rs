use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::prelude::*;

use crate::invoice_billing::{self, invalid};
use crate::models::{Invoice, User};

use super::invoices;

#[laravel::input]
#[validate(authenticated)]
pub struct ReviewReturn {
    #[validate(required, min_length(5), max_length(350))]
    reason: String,
}

pub async fn store(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "edit")?;
    laravel::abort_unless(invoice.company_shared, 403)?;
    db::transaction(async |_| {
        let invoice = invoice_billing::lock(invoice.id).await?;
        if invoice.status == "review" {
            return Ok(());
        }
        if invoice.status != "draft" || invoice.due_on.is_none() {
            return Err(invalid(
                "invoice",
                "Lengkapi tanggal jatuh tempo pada draf sebelum mengajukan persetujuan.",
            )
            .into());
        }
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! { status: "review" })
            .await?;
        invoice_billing::event(invoice.id, Some(&user), "review_requested", None).await
    })
    .await?;
    inertia::flash("message", "Invoice menunggu persetujuan.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn destroy(
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ReviewReturn>,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "issue")?;
    db::transaction(async |_| {
        let invoice = invoice_billing::lock(invoice.id).await?;
        if invoice.status != "review" {
            return Err(invalid("reason", "Invoice ini sudah keluar dari antrean persetujuan.").into());
        }
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! { status: "draft" })
            .await?;
        invoice_billing::event(invoice.id, Some(&user), "review_returned", Some(&input.reason)).await
    })
    .await?;
    inertia::flash("message", "Invoice dikembalikan ke draf.")?;
    Ok(redirect!(invoices::show, &invoice))
}

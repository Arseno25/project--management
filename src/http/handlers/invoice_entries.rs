use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::prelude::*;

use crate::invoice_billing::{self, EntryInput, invalid};
use crate::models::{Invoice, User};

use super::invoices;

#[laravel::input]
#[validate(authenticated)]
pub struct ReversalInput {
    #[validate(required, min_length(5), max_length(350))]
    reason: String,
}

pub async fn store(
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<EntryInput>,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    if ["BANK-", "MIDTRANS-"]
        .iter()
        .any(|prefix| input.reference.starts_with(prefix))
    {
        return Err(invalid("reference", "Referensi ini hanya digunakan oleh integrasi.").into());
    }
    if (input.kind == "credit") != (input.method == "credit_note") {
        return Err(invalid("method", "Pilih metode yang sesuai dengan jenis transaksi.").into());
    }
    if input.recorded_on > laravel::now().in_tz("Asia/Makassar")?.date() {
        return Err(invalid("recorded_on", "Tanggal transaksi tidak boleh di masa depan.").into());
    }
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        invoice_billing::record(&current, Some(&user), &input).await?;
        Ok(())
    })
    .await?;
    inertia::flash("message", "Transaksi invoice tercatat.")?;
    Ok(redirect!(invoices::show, &invoice))
}

pub async fn destroy(
    invoice: Invoice,
    Params((_, entry)): Params<(u64, u64)>,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ReversalInput>,
) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        if current.status != "issued" {
            return Err(invalid("reason", "Koreksi hanya tersedia untuk invoice terbit.").into());
        }
        let now = laravel::now().timestamp();
        let changed = db::table("invoice_entries")
            .filter(col("invoice_id").eq(invoice.id) & col("id").eq(entry) & col("reversed_at").is_null())
            .update(values! { reversed_at: now, reversal_reason: &input.reason, updated_at: now })
            .await?;
        if changed == 0 {
            return Err(invalid("reason", "Transaksi sudah dikoreksi atau tidak ditemukan.").into());
        }
        let detail = format!("Transaksi #{entry} · {}", input.reason);
        invoice_billing::event(invoice.id, Some(&user), "entry_reversed", Some(&detail)).await
    })
    .await?;
    inertia::flash("message", "Koreksi transaksi tercatat.")?;
    Ok(redirect!(invoices::show, &invoice))
}

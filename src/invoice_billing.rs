use base64::{Engine, engine::general_purpose::STANDARD};
use laravel::db::{self, col, values};
use laravel::prelude::*;
use laravel::time::{Timestamp, civil::Date};
use laravel::validation::InvalidInput;
use serde::Serialize;

use crate::models::{Invoice, User};

#[laravel::input]
#[validate(authenticated)]
pub struct EntryInput {
    #[validate(required, one_of("payment", "credit"))]
    pub kind: String,
    #[validate(required, min_value(1), max_value(100000000000000_i64))]
    pub amount: i64,
    #[validate(required)]
    pub recorded_on: Date,
    #[validate(
        required,
        one_of("bank_transfer", "cash", "qris", "withholding", "other", "credit_note")
    )]
    pub method: String,
    #[validate(required, max_length(120))]
    pub reference: String,
    #[validate(max_length(600))]
    pub note: Option<String>,
}

#[derive(db::FromRow, Serialize)]
pub struct Entry {
    pub id: u64,
    pub kind: String,
    pub amount: i64,
    pub recorded_on: Date,
    pub method: String,
    pub reference: String,
    pub note: Option<String>,
    pub reversed_at: Option<Timestamp>,
    pub reversal_reason: Option<String>,
}

#[derive(db::FromRow, Serialize)]
pub struct Event {
    id: u64,
    actor: String,
    kind: String,
    detail: Option<String>,
    created_at: Timestamp,
}

#[derive(Default, Serialize)]
pub struct Balance {
    pub paid: i64,
    pub cash_paid: i64,
    pub credited: i64,
    pub remaining: i64,
}

impl Balance {
    pub fn calculate(total: i64, entries: &[Entry]) -> Self {
        let mut balance = Self {
            remaining: total,
            ..Self::default()
        };
        for entry in entries.iter().filter(|entry| entry.reversed_at.is_none()) {
            if entry.kind == "credit" {
                balance.credited += entry.amount;
            } else {
                balance.paid += entry.amount;
                if entry.method != "withholding" {
                    balance.cash_paid += entry.amount;
                }
            }
        }
        balance.remaining = (total - balance.credited - balance.paid).max(0);
        balance
    }
}

pub async fn lock(id: u64) -> laravel::Result<Invoice> {
    db::table("invoices")
        .filter(col("id").eq(id))
        .lock_for_update()
        .first::<Invoice>()
        .await?
        .or_abort(404)
}

pub async fn entries(invoice_id: u64) -> laravel::Result<Vec<Entry>> {
    db::table("invoice_entries")
        .filter(col("invoice_id").eq(invoice_id))
        .order_by(col("recorded_on").desc())
        .order_by(col("id").desc())
        .get()
        .await
}

pub async fn events(invoice_id: u64) -> laravel::Result<Vec<Event>> {
    db::table("invoice_events")
        .filter(col("invoice_id").eq(invoice_id))
        .order_by(col("id").desc())
        .get()
        .await
}

pub async fn event(invoice_id: u64, user: Option<&User>, kind: &str, detail: Option<&str>) -> laravel::Result<()> {
    db::table("invoice_events")
        .insert(values! {
            invoice_id: invoice_id,
            user_id: user.map(|user| user.id),
            actor: user.map_or("Sistem", |user| user.name.as_str()),
            kind: kind,
            detail: detail,
            created_at: laravel::now().timestamp(),
        })
        .await?;
    Ok(())
}

pub async fn publish(mut invoice: Invoice, user: Option<&User>) -> laravel::Result<()> {
    let due = invoice
        .due_on
        .ok_or_else(|| invalid("invoice", "Isi tanggal jatuh tempo sebelum menerbitkan."))?;
    if due < invoice.issued_on {
        return Err(invalid("invoice", "Jatuh tempo harus pada atau setelah tanggal terbit.").into());
    }
    let id = invoice.id;
    let number = invoice
        .number
        .clone()
        .unwrap_or_else(|| format!("INV-{}-{id:06}", invoice.issued_on.year()));
    let total = invoice.total();
    invoice.number = Some(number.clone());
    let pdf = crate::reminder_email::render_invoice(&invoice).await.map_err(|error| {
        tracing::error!(invoice_id = id, %error, "Could not archive issued invoice");
        invalid("invoice", "PDF final gagal dibuat. Coba terbitkan kembali.")
    })?;
    db::table("invoice_documents")
        .insert(values! { invoice_id: id, pdf_base64: STANDARD.encode(pdf) })
        .await?;
    db::table("invoices")
        .filter(col("id").eq(id))
        .update(
            values! { status: "issued", number: number, issued_total: total, published_at: laravel::now().timestamp() },
        )
        .await?;
    event(id, user, "published", None).await
}

pub async fn archived_pdf(invoice_id: u64) -> laravel::Result<Vec<u8>> {
    let data: String = db::table("invoice_documents")
        .filter(col("invoice_id").eq(invoice_id))
        .value("pdf_base64")
        .await?
        .or_abort(404)?;
    STANDARD
        .decode(data)
        .map_err(|error| std::io::Error::new(std::io::ErrorKind::InvalidData, error).into())
}

pub fn invalid(field: &str, message: &str) -> InvalidInput {
    let mut errors = InvalidInput::new();
    errors.add(field, message);
    errors
}

pub async fn record(invoice: &Invoice, user: Option<&User>, input: &EntryInput) -> laravel::Result<u64> {
    if invoice.status != "issued" {
        return Err(invalid("amount", "Terbitkan invoice sebelum mencatat transaksi.").into());
    }
    let entries = entries(invoice.id).await?;
    if let Some(existing) = entries
        .iter()
        .find(|entry| entry.reference == input.reference && entry.kind == input.kind)
    {
        if existing.reversed_at.is_none()
            && existing.amount == input.amount
            && existing.recorded_on == input.recorded_on
            && existing.method == input.method
            && existing.note == input.note
        {
            return Ok(existing.id);
        }
        return Err(invalid("reference", "Referensi ini sudah digunakan pada invoice.").into());
    }
    if input.amount > Balance::calculate(invoice.total(), &entries).remaining {
        return Err(invalid("amount", "Nominal melebihi sisa tagihan.").into());
    }
    let now = laravel::now().timestamp();
    let id = db::table("invoice_entries")
        .insert_get_id(
            values! {
                invoice_id: invoice.id,
                user_id: user.map(|user| user.id),
                kind: &input.kind,
                amount: input.amount,
                recorded_on: input.recorded_on,
                method: &input.method,
                reference: &input.reference,
                note: &input.note,
                created_at: now,
                updated_at: now,
            },
            "id",
        )
        .await?;
    let kind = if input.kind == "credit" {
        "credited"
    } else {
        "payment_recorded"
    };
    event(invoice.id, user, kind, Some(&input.reference)).await?;
    Ok(u64::try_from(id).map_err(std::io::Error::other)?)
}

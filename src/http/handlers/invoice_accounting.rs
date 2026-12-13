use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::models::User;

use super::finance::FinanceRange;

#[derive(db::FromRow, Serialize)]
struct Movement {
    invoice_id: u64,
    number: String,
    client: String,
    reference: String,
    kind: String,
    method: String,
    recorded_on: Date,
    amount: i64,
}

async fn movements(user: &User, from: Date, to: Date) -> laravel::Result<Vec<Movement>> {
    let id = user.id;
    let shared = user.invoice_role.is_some();
    db::query!(
        "SELECT i.id AS invoice_id, i.number, i.project->>'client_name' AS client,
                e.reference, e.kind, e.method, e.recorded_on, e.amount
         FROM invoice_entries e JOIN invoices i ON i.id = e.invoice_id
         WHERE (i.user_id = {id} OR ({shared} AND i.company_shared))
           AND e.reversed_at IS NULL AND e.recorded_on BETWEEN {from} AND {to}
         ORDER BY e.recorded_on DESC, e.id DESC"
    )
    .select_as()
    .await
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(range): Query<FinanceRange>,
) -> laravel::Result<Page> {
    let (from, to) = range.dates()?;
    let movements = movements(&user, from, to).await?;
    let (cash, withheld, credits) = movements
        .iter()
        .fold((0_i64, 0_i64, 0_i64), |(cash, withheld, credits), entry| {
            match (entry.kind.as_str(), entry.method.as_str()) {
                ("credit", _) => (cash, withheld, credits + entry.amount),
                (_, "withholding") => (cash, withheld + entry.amount, credits),
                _ => (cash + entry.amount, withheld, credits),
            }
        });
    Ok(inertia::render(
        "Finance/InvoicePayments",
        props! { movements, from, to, cash, withheld, credits },
    )
    .encrypt_history(true))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    Query(range): Query<FinanceRange>,
) -> laravel::Result<Response> {
    let (from, to) = range.dates()?;
    let mut csv = String::from("\u{feff}Invoice,Klien,Tanggal,Referensi,Jenis,Metode,Nominal IDR\r\n");
    use super::receivables::csv_cell;
    use std::fmt::Write;
    for row in movements(&user, from, to).await? {
        let _ = write!(
            csv,
            "{},{},{},{},{},{},{}\r\n",
            csv_cell(&row.number),
            csv_cell(&row.client),
            row.recorded_on,
            csv_cell(&row.reference),
            csv_cell(&row.kind),
            csv_cell(&row.method),
            row.amount
        );
    }
    Ok((
        [
            ("content-type", "text/csv; charset=utf-8"),
            ("content-disposition", "attachment; filename=transaksi-invoice.csv"),
            ("x-content-type-options", "nosniff"),
        ],
        csv,
    )
        .into_response())
}

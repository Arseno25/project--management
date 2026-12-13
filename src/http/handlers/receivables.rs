use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::{Span, civil::Date};

use crate::models::{Invoice, User};

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let invoices: Vec<_> = Invoice::summaries(&user)
        .await?
        .into_iter()
        .filter(|invoice| invoice.remaining > 0)
        .collect();
    let mut aging = [0_i64; 4];
    for invoice in &invoices {
        aging[bucket(today, invoice.row.due_on)?] += invoice.remaining;
    }
    Ok(inertia::render(
        "Finance/Receivables",
        props! { invoices, aging, today, canRecord => user.invoice_access("record") },
    )
    .encrypt_history(true))
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let mut csv =
        String::from("\u{feff}Nomor Invoice,Klien,Jatuh Tempo,Total,Pembayaran,Nota Kredit,Sisa,Umur Piutang\r\n");
    for invoice in Invoice::summaries(&user)
        .await?
        .into_iter()
        .filter(|invoice| invoice.remaining > 0)
    {
        let row = invoice.row;
        let age = ["Belum jatuh tempo", "1-30 hari", "31-60 hari", "61+ hari"][bucket(today, row.due_on)?];
        use std::fmt::Write;
        let _ = write!(
            csv,
            "{},{},{},{},{},{},{},{}\r\n",
            csv_cell(row.number.as_deref().unwrap_or_default()),
            csv_cell(&row.project.client_name),
            row.due_on.map(|date| date.to_string()).unwrap_or_default(),
            invoice.total,
            row.paid,
            row.credited,
            invoice.remaining,
            csv_cell(age)
        );
    }
    Ok((
        [
            ("content-type", "text/csv; charset=utf-8"),
            ("content-disposition", "attachment; filename=piutang.csv"),
            ("x-content-type-options", "nosniff"),
        ],
        csv,
    )
        .into_response())
}

fn bucket(today: Date, due: Option<Date>) -> laravel::Result<usize> {
    let Some(due) = due.filter(|&date| date < today) else {
        return Ok(0);
    };
    if today <= due.checked_add(Span::new().days(30))? {
        return Ok(1);
    }
    if today <= due.checked_add(Span::new().days(60))? {
        return Ok(2);
    }
    Ok(3)
}

pub(super) fn csv_cell(value: &str) -> String {
    let prefix = if value.starts_with(['\t', '\r', '\n'])
        || value
            .trim_start()
            .starts_with(['=', '+', '-', '@', '＝', '＋', '－', '＠'])
    {
        "'"
    } else {
        ""
    };
    format!("\"{prefix}{}\"", value.replace('"', "\"\""))
}

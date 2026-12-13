use csv::{ReaderBuilder, Trim};
use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::invoice_billing::{self, EntryInput, invalid};
use crate::models::{Invoice, User};

#[derive(db::FromRow, Serialize)]
struct BankEntry {
    id: u64,
    account: String,
    reference: String,
    amount: i64,
    recorded_on: Date,
    memo: Option<String>,
    invoice_entry_id: Option<u64>,
}

#[derive(Deserialize)]
struct BankRecord {
    tanggal: Date,
    referensi: String,
    nominal: i64,
    keterangan: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct BankImport {
    #[validate(required, max_length(64))]
    account: String,
    #[validate(required, max_kilobytes(256))]
    statement: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct MatchInput {
    #[validate(required)]
    invoice_id: u64,
}

fn scope(user: &User) -> u64 {
    if user.invoice_role.is_some() { 0 } else { user.id }
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    laravel::abort_unless(user.invoice_access("record"), 403)?;
    let entries: Vec<BankEntry> = db::table("bank_statement_entries")
        .filter(col("scope").eq(scope(&user)))
        .order_by(col("recorded_on").desc())
        .order_by(col("id").desc())
        .limit(250)
        .get()
        .await?;
    let invoices: Vec<_> = Invoice::summaries(&user)
        .await?
        .into_iter()
        .filter(|invoice| invoice.remaining > 0)
        .collect();
    Ok(inertia::render("Finance/BankImport", props! { entries, invoices }).encrypt_history(true))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<BankImport>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("record"), 403)?;
    let bytes = input.statement.bytes().await?;
    let mut csv = ReaderBuilder::new().trim(Trim::All).from_reader(bytes.as_slice());
    let columns = csv
        .headers()
        .map_err(|_| invalid("statement", "Header CSV tidak valid."))?;
    if columns.iter().ne(["tanggal", "referensi", "nominal", "keterangan"]) {
        return Err(invalid("statement", "Gunakan header tanggal,referensi,nominal,keterangan.").into());
    }
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let records = csv
        .deserialize::<BankRecord>()
        .take(1001)
        .enumerate()
        .map(|(index, row)| {
            let error = || {
                invalid(
                    "statement",
                    &format!("Periksa format dan nominal pada baris {}.", index + 2),
                )
            };
            let row = row.map_err(|_| error())?;
            if row.tanggal > today
                || !(1..=100000000000000).contains(&row.nominal)
                || row.referensi.is_empty()
                || row.referensi.chars().count() > 120
                || row.keterangan.as_ref().is_some_and(|note| note.chars().count() > 240)
            {
                return Err(error());
            }
            Ok(row)
        })
        .collect::<Result<Vec<_>, _>>()?;
    if !(1..=1000).contains(&records.len()) {
        return Err(invalid("statement", "Impor antara 1 dan 1.000 transaksi kredit per berkas.").into());
    }
    let scope = scope(&user);
    let account = input.account.trim().to_lowercase();
    let inserted = db::transaction(async |_| {
        let mut inserted = 0;
        for row in records {
            let now = laravel::now().timestamp();
            let BankRecord { tanggal, referensi, nominal, keterangan } = &row;
            inserted += db::query!(
                "INSERT INTO bank_statement_entries (scope, account, reference, amount, recorded_on, memo, created_at, updated_at)
                 VALUES ({scope}, {account}, {referensi}, {nominal}, {tanggal}, {keterangan}, {now}, {now})
                 ON CONFLICT (scope, account, reference) DO NOTHING"
            ).insert().await?.rows_affected();
            let existing: BankEntry = db::table("bank_statement_entries").filter(
                col("scope").eq(scope) & col("account").eq(&account) & col("reference").eq(referensi)
            ).first().await?.or_abort(500)?;
            if existing.amount != row.nominal || existing.recorded_on != row.tanggal {
                return Err(invalid("statement", &format!("Referensi {} sudah tercatat dengan tanggal atau nominal berbeda.", row.referensi)).into());
            }
        }
        Ok(inserted)
    }).await?;
    inertia::flash("message", format!("{inserted} transaksi bank baru berhasil diimpor."))?;
    Ok(redirect!(index))
}

pub async fn update(
    Params(id): Params<u64>,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<MatchInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("record"), 403)?;
    db::transaction(async |_| {
        let bank = db::table("bank_statement_entries")
            .filter(col("id").eq(id) & col("scope").eq(scope(&user)))
            .lock_for_update()
            .first::<BankEntry>()
            .await?
            .or_abort(404)?;
        if bank.invoice_entry_id.is_some() {
            return Err(invalid("invoice_id", "Mutasi ini sudah dicocokkan.").into());
        }
        let invoice = invoice_billing::lock(input.invoice_id).await?;
        invoice.require_permission(&user, "record")?;
        let entry = EntryInput {
            kind: "payment".into(),
            amount: bank.amount,
            recorded_on: bank.recorded_on,
            method: "bank_transfer".into(),
            reference: format!("BANK-{id}"),
            note: Some(format!("{} · {}", bank.account, bank.reference)),
        };
        let invoice_entry_id = invoice_billing::record(&invoice, Some(&user), &entry).await?;
        db::table("bank_statement_entries")
            .filter(col("id").eq(id))
            .update(values! { invoice_entry_id: invoice_entry_id, updated_at: laravel::now().timestamp() })
            .await?;
        Ok(())
    })
    .await?;
    inertia::flash("message", "Mutasi bank dicocokkan dan pembayaran dicatat.")?;
    Ok(redirect!(index))
}

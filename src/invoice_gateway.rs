use laravel::db::{self, col, values};
use laravel::http::client;
use laravel::inertia;
use laravel::prelude::*;
use laravel::time::Span;
use serde::Deserialize;
use serde_json::json;

use crate::config::services::Midtrans;
use crate::http::handlers::invoice_portal;
use crate::invoice_billing::{self, Balance, EntryInput, invalid};

#[derive(db::FromRow)]
struct Checkout {
    id: u64,
    invoice_id: u64,
    amount: i64,
    status: String,
    redirect_url: Option<String>,
    provider_status: Option<String>,
}

#[derive(Deserialize)]
struct SnapResponse {
    redirect_url: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct Notification {
    #[validate(required, max_length(50))]
    order_id: String,
}

#[derive(Deserialize)]
struct TransactionStatus {
    order_id: String,
    transaction_id: String,
    gross_amount: String,
    currency: Option<String>,
    transaction_status: String,
    fraud_status: Option<String>,
}

pub fn available() -> bool {
    config().is_some()
}

fn config() -> Option<Midtrans> {
    laravel::config().get::<Midtrans>().and_then(|config| {
        config
            .key
            .as_deref()
            .filter(|key| !key.trim().is_empty())
            .map(|_| config.clone())
    })
}

pub async fn store(Params(token): Params<String>) -> laravel::Result<Response> {
    let config = config().or_abort(404)?;
    let invoice = invoice_portal::access(&token).await?;
    let url = db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        laravel::abort_unless(current.status == "issued" && current.portal_version == invoice.portal_version, 404)?;
        let entries = invoice_billing::entries(current.id).await?;
        let amount = Balance::calculate(current.total(), &entries).remaining;
        if amount == 0 {
            return Err(invalid("payment", "Invoice sudah lunas.").into());
        }
        let now = laravel::now().timestamp();
        let active = db::table("invoice_checkouts").filter(
            col("invoice_id").eq(current.id) & col("status").eq("open") & col("expires_at").gt(now)
        ).order_by(col("id").desc()).first::<Checkout>().await?;
        if let Some(active) = active {
            if active.amount != amount {
                return Err(invalid("payment", "Sisa tagihan berubah. Tunggu sesi pembayaran sebelumnya berakhir atau hubungi tim finance.").into());
            }
            return active.redirect_url.or_abort(500);
        }
        let expires = now.checked_add(Span::new().hours(1))?;
        let id = db::table("invoice_checkouts").insert_get_id(values! {
            invoice_id: current.id, amount: amount, status: "open", expires_at: expires, created_at: now, updated_at: now
        }, "id").await?;
        let prefix = config.order_prefix.as_deref().filter(|prefix| !prefix.is_empty() && prefix.len() <= 20
            && prefix.bytes().all(|ch| ch.is_ascii_alphanumeric() || ch == b'-')).unwrap_or("RS");
        let order = format!("{prefix}-INV-{}-{id}", current.id);
        let host = if config.production { "app.midtrans.com" } else { "app.sandbox.midtrans.com" };
        let result: SnapResponse = client::post(format!("https://{host}/snap/v1/transactions"))
            .basic_auth(config.key.as_deref().unwrap_or_default(), "")
            .accept_json().timeout(10.seconds())
            .json(json!({
                "transaction_details": { "order_id": order, "gross_amount": amount },
                "credit_card": { "secure": true },
                "expiry": { "duration": 60, "unit": "minutes" },
                "page_expiry": { "duration": 60, "unit": "minutes" }
            })).ensure_successful()
            .await.map_err(|_| invalid("payment", "Penyedia pembayaran belum dapat dihubungi."))?
            .json().map_err(|_| invalid("payment", "Penyedia tidak mengembalikan tautan pembayaran."))?;
        if !result.redirect_url.starts_with(&format!("https://{host}/snap/")) {
            return Err(invalid("payment", "Tautan pembayaran penyedia tidak valid.").into());
        }
        db::table("invoice_checkouts").filter(col("id").eq(id)).update(values! {
            order_id: order, redirect_url: &result.redirect_url
        }).await?;
        Ok(result.redirect_url)
    }).await?;
    Ok(inertia::location(&url)?.into_response())
}

pub async fn notification(Valid(input): Valid<Notification>) -> laravel::Result<Response> {
    laravel::abort_unless(
        !input.order_id.is_empty()
            && input.order_id.len() <= 50
            && input
                .order_id
                .bytes()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == b'-'),
        400,
    )?;
    let config = config().or_abort(404)?;
    let Some(checkout) = db::table("invoice_checkouts")
        .filter(col("order_id").eq(&input.order_id))
        .first::<Checkout>()
        .await?
    else {
        return Ok(StatusCode::OK.into_response());
    };
    let host = if config.production {
        "api.midtrans.com"
    } else {
        "api.sandbox.midtrans.com"
    };
    let status: TransactionStatus = client::get(format!("https://{host}/v2/{}/status", input.order_id))
        .basic_auth(config.key.as_deref().unwrap_or_default(), "")
        .accept_json()
        .timeout(10.seconds())
        .ensure_successful()
        .await?
        .json()?;
    if status.order_id != input.order_id || status.currency.as_deref().is_some_and(|currency| currency != "IDR") {
        return Ok(StatusCode::BAD_REQUEST.into_response());
    }
    db::transaction(async |_| {
        let invoice = invoice_billing::lock(checkout.invoice_id).await?;
        let current: Checkout = db::table("invoice_checkouts")
            .filter(col("id").eq(checkout.id))
            .lock_for_update()
            .first()
            .await?
            .or_abort(404)?;
        let successful = matches!(status.transaction_status.as_str(), "settlement" | "capture")
            && status.fraud_status.as_deref().is_none_or(|fraud| fraud == "accept");
        let provider_status = status.transaction_status.as_str();
        let refunded = matches!(
            provider_status,
            "refund" | "partial_refund" | "chargeback" | "partial_chargeback"
        );
        let now = laravel::now().timestamp();
        let checkout_query = || db::table("invoice_checkouts").filter(col("id").eq(current.id));
        if successful && current.status != "paid" && current.status != "needs_review" {
            let amount = whole_rupiah(&status.gross_amount);
            let entries = invoice_billing::entries(invoice.id).await?;
            let balance = Balance::calculate(invoice.total(), &entries);
            if amount != Some(current.amount)
                || current.amount > balance.remaining
                || invoice.status != "issued"
                || status.transaction_id.len() > 100
                || status.transaction_id.is_empty()
            {
                checkout_query()
                    .update(values! { status: "needs_review", provider_status: provider_status, updated_at: now })
                    .await?;
                invoice_billing::event(invoice.id, None, "gateway_review", Some(&input.order_id)).await?;
            } else {
                let entry = EntryInput {
                    kind: "payment".into(),
                    method: "midtrans".into(),
                    amount: current.amount,
                    recorded_on: laravel::now().in_tz("Asia/Makassar")?.date(),
                    reference: format!("MIDTRANS-{}", input.order_id),
                    note: Some(status.transaction_id.clone()),
                };
                let entry_id = invoice_billing::record(&invoice, None, &entry).await?;
                checkout_query()
                    .update(
                        values! { status: "paid", provider_status: provider_status, updated_at: now,
                        provider_transaction: &status.transaction_id, invoice_entry_id: entry_id },
                    )
                    .await?;
            }
        } else if refunded && current.provider_status.as_deref() != Some(provider_status) {
            checkout_query()
                .update(values! { status: "needs_review", provider_status: provider_status, updated_at: now })
                .await?;
            invoice_billing::event(
                invoice.id,
                None,
                "gateway_review",
                Some(&format!("{} · {}", input.order_id, provider_status)),
            )
            .await?;
        } else if current.status == "open" && matches!(provider_status, "cancel" | "deny" | "expire") {
            checkout_query()
                .update(values! { status: "closed", provider_status: provider_status, updated_at: now })
                .await?;
        }
        Ok(())
    })
    .await?;
    Ok(StatusCode::OK.into_response())
}

fn whole_rupiah(value: &str) -> Option<i64> {
    let (integer, fraction) = value.split_once('.').unwrap_or((value, ""));
    if integer.is_empty()
        || !integer.bytes().all(|byte| byte.is_ascii_digit())
        || !fraction.bytes().all(|byte| byte == b'0')
    {
        return None;
    }
    integer.parse().ok()
}

use laravel::db::{self, col, values};
use laravel::prelude::OrAbort;
use laravel::time::{Span, Timestamp, civil::Date};
use serde::Serialize;

use crate::invoice_billing::{self, Balance};
use crate::models::{BusinessSettings, Client, Invoice, Subscription};

pub const MAX_ATTEMPTS: i32 = 6;
const INTERRUPTED: &str =
    "Pengiriman terputus sebelum hasil diterima. Periksa riwayat penyedia jika pesan mungkin sudah diterima.";

#[derive(db::FromRow, Serialize)]
pub struct Delivery {
    pub id: u64,
    #[serde(skip)]
    pub subscription_id: Option<u64>,
    #[serde(skip)]
    pub invoice_id: Option<u64>,
    #[serde(skip)]
    pub client_id: Option<u64>,
    #[serde(skip)]
    pub generation: i32,
    pub project_name: String,
    pub client_name: String,
    pub due_on: Date,
    pub channel: String,
    pub provider: Option<String>,
    pub stage: String,
    pub status: String,
    pub attempts: i32,
    pub created_at: Timestamp,
    pub last_attempt_at: Option<Timestamp>,
    pub next_attempt_at: Option<Timestamp>,
    pub failure_reason: Option<String>,
    pub replacement_id: Option<u64>,
}

pub struct Bill {
    pub project_name: String,
    pub domain: String,
    pub amount: i64,
    pub invoice: Option<Invoice>,
}

impl Delivery {
    pub fn provider_for<'a>(&self, settings: &'a BusinessSettings) -> &'a str {
        if self.channel == "email" {
            "resend"
        } else {
            &settings.whatsapp_provider
        }
    }

    pub fn permitted(&self, settings: &BusinessSettings) -> bool {
        settings.reminder_channel == "both" || settings.reminder_channel == self.channel
    }

    pub async fn recipient(&self, today: Date) -> laravel::Result<Result<(Bill, Client), &'static str>> {
        if let Some(id) = self.invoice_id {
            let Some(invoice) = Invoice::find(id).await? else {
                return Ok(Err("Invoice tidak ditemukan."));
            };
            if invoice.status != "issued" || invoice.due_on != Some(self.due_on) {
                return Ok(Err("Invoice sudah dibatalkan atau jadwalnya berubah."));
            }
            let balance = Balance::calculate(invoice.total(), &invoice_billing::entries(id).await?);
            if balance.remaining == 0 {
                return Ok(Err("Invoice sudah lunas."));
            }
            let Some(contact) = self.contact(invoice.client_id).await? else {
                return Ok(Err("Klien atau izin pengingat sudah berubah."));
            };
            return Ok(Ok((
                Bill {
                    project_name: invoice.project.project_name.clone(),
                    domain: invoice.project.domain.clone(),
                    amount: balance.remaining,
                    invoice: Some(invoice),
                },
                contact,
            )));
        }
        let Some(project_id) = self.subscription_id else {
            return Ok(Err("Proyek sudah dihapus."));
        };
        let Some(project) = Subscription::find(project_id).await? else {
            return Ok(Err("Proyek sudah dihapus."));
        };
        if project.payment_schedule(today).next_payment_on != Some(self.due_on) {
            return Ok(Err("Periode tagihan berubah atau pembayaran sudah tercatat."));
        }
        let Some(contact) = self.contact(project.client_id).await? else {
            return Ok(Err("Klien yang terhubung atau izin pengingat sudah berubah."));
        };
        let invoice = Invoice::for_reminder(project.id, contact.id, self.due_on).await?;
        if project.next_invoice_on.is_some() || invoice.as_ref().is_some_and(|document| document.status != "legacy") {
            return Ok(Err("Penagihan periode ini sudah mengikuti invoice."));
        }
        let amount = invoice.as_ref().map_or_else(|| project.total(), Invoice::total);
        Ok(Ok((
            Bill {
                project_name: project.project_name,
                domain: project.domain,
                amount,
                invoice,
            },
            contact,
        )))
    }

    async fn contact(&self, client_id: Option<u64>) -> laravel::Result<Option<Client>> {
        let Some(client_id) = client_id else {
            return Ok(None);
        };
        let Some(contact) = Client::find(client_id).await? else {
            return Ok(None);
        };
        if self
            .client_id
            .map_or(self.client_name != contact.name, |original| original != client_id)
        {
            return Ok(None);
        }
        if !contact.reminders_enabled || (self.channel == "whatsapp" && !contact.whatsapp_opt_in) {
            return Ok(None);
        }
        Ok(Some(contact))
    }
}

pub async fn recover(now: Timestamp) -> laravel::Result<()> {
    let expired = now.checked_sub(Span::new().hours(1))?;
    let stale =
        || db::table("reminder_deliveries").filter(col("status").eq("processing") & col("last_attempt_at").le(expired));
    stale()
        .filter(col("attempts").lt(MAX_ATTEMPTS))
        .update(values! { status: "retrying", failure_reason: INTERRUPTED, next_attempt_at: now })
        .await?;
    stale()
        .filter(col("attempts").ge(MAX_ATTEMPTS))
        .update(values! { status: "unknown", failure_reason: INTERRUPTED, next_attempt_at: None::<Timestamp> })
        .await?;
    Ok(())
}

pub async fn ready(now: Timestamp) -> laravel::Result<Vec<Delivery>> {
    db::table("reminder_deliveries")
        .filter(col("status").is_in(["queued", "retrying"]) & col("next_attempt_at").le(now))
        .order_by(col("id").asc())
        .get()
        .await
}

pub async fn claim(delivery: &Delivery, provider: &str, now: Timestamp) -> laravel::Result<bool> {
    let id = delivery.id;
    let attempts = delivery.attempts;
    Ok(db::query!(
        "UPDATE reminder_deliveries SET status = 'processing', attempts = attempts + 1,
         provider = {provider}, last_attempt_at = {now}, next_attempt_at = NULL
         WHERE id = {id} AND status IN ('queued', 'retrying')
           AND attempts = {attempts} AND next_attempt_at <= {now}"
    )
    .update()
    .await?
        == 1)
}

pub async fn finish(delivery: &Delivery, state: &str, reason: Option<&str>) -> laravel::Result<()> {
    let mut status = state;
    let mut next_attempt_at = None;
    if state == "failed" && delivery.attempts + 1 < MAX_ATTEMPTS {
        status = "retrying";
        next_attempt_at = Some(laravel::now().timestamp().checked_add(Span::new().minutes(15))?);
    }
    let attempts = delivery.attempts + i32::from(state != "cancelled");
    db::table("reminder_deliveries")
        .filter(col("id").eq(delivery.id) & col("status").eq("processing") & col("attempts").eq(delivery.attempts + 1))
        .update(
            values! { status: status, attempts: attempts, failure_reason: reason, next_attempt_at: next_attempt_at },
        )
        .await?;
    Ok(())
}

pub async fn replace(id: u64, today: Date) -> laravel::Result<Result<(), &'static str>> {
    db::transaction(async |_| {
        let delivery = db::table("reminder_deliveries")
            .filter(col("id").eq(id))
            .lock_for_update()
            .first::<Delivery>()
            .await?
            .or_abort(404)?;
        if delivery.replacement_id.is_some() {
            return Ok(Err("Pengingat pengganti sudah dibuat."));
        }
        if !matches!(delivery.status.as_str(), "failed" | "unknown") {
            return Ok(Err("Pengingat pengganti hanya dapat dibuat setelah percobaan selesai."));
        }
        let settings = BusinessSettings::load().await?;
        if !settings.reminders_enabled || !delivery.permitted(&settings) {
            return Ok(Err("Aktifkan pengingat dan kanal ini sebelum membuat pengganti."));
        }
        let (project, contact) = match delivery.recipient(today).await? {
            Ok(recipient) => recipient,
            Err(reason) => return Ok(Err(reason)),
        };
        let provider = delivery.provider_for(&settings);
        let connections = crate::reminder_connections::IntegrationSettings::load()
            .await?
            .connections()
            .status();
        if (delivery.channel == "email" && (!connections.email || contact.email.is_none()))
            || (delivery.channel == "whatsapp" && (!connections.whatsapp(provider) || contact.whatsapp.is_none()))
        {
            return Ok(Err(
                "Lengkapi konfigurasi kanal dan kontak klien sebelum membuat pengganti.",
            ));
        }
        let now = laravel::now().timestamp();
        let replacement_id = db::table("reminder_deliveries")
            .insert_get_id(values! {
                subscription_id: delivery.subscription_id, invoice_id: delivery.invoice_id, client_id: contact.id, project_name: &project.project_name,
                client_name: &contact.name, due_on: delivery.due_on, stage: &delivery.stage, channel: &delivery.channel,
                provider: provider, generation: delivery.generation + 1, status: "queued", created_at: now, next_attempt_at: now,
            }, "id")
            .await?;
        db::table("reminder_deliveries")
            .filter(col("id").eq(id))
            .update(values! { replacement_id: replacement_id })
            .await?;
        Ok(Ok(()))
    })
    .await
}

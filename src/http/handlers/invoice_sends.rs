use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia;
use laravel::prelude::*;
use laravel::time::Span;

use crate::invoice_billing::{self, Balance, invalid};
use crate::models::{BusinessSettings, Client, Invoice, User};
use crate::reminder_connections::IntegrationSettings;
use crate::reminder_deliveries::Bill;

use super::invoices;

pub async fn store(invoice: Invoice, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    invoice.require_permission(&user, "record")?;
    let outcome = db::transaction(async |_| {
        let current = invoice_billing::lock(invoice.id).await?;
        let due = current
            .due_on
            .ok_or_else(|| invalid("invoice", "Tanggal jatuh tempo belum tersedia."))?;
        if current.status != "issued" {
            return Err(invalid("invoice", "Terbitkan invoice sebelum mengirim.").into());
        }
        let client = if let Some(id) = current.client_id {
            Client::find(id).await?
        } else {
            None
        }
        .ok_or_else(|| invalid("invoice", "Invoice belum memiliki kontak klien."))?;
        let email = client
            .email
            .as_deref()
            .ok_or_else(|| invalid("invoice", "Alamat email klien belum tersedia."))?;
        let recent = laravel::now().timestamp().checked_sub(Span::new().minutes(1))?;
        if db::table("invoice_events")
            .filter(col("invoice_id").eq(invoice.id) & col("kind").eq("sent") & col("created_at").ge(recent))
            .exists()
            .await?
        {
            return Ok(Ok(()));
        }
        let connections = IntegrationSettings::load().await?.connections();
        if !connections.status().email {
            return Err(invalid("invoice", "Lengkapi konfigurasi email pada menu Pengingat.").into());
        }
        let amount = Balance::calculate(current.total(), &invoice_billing::entries(current.id).await?).remaining;
        let bill = Bill {
            project_name: current.project.project_name.clone(),
            domain: current.project.domain.clone(),
            amount,
            invoice: Some(current),
        };
        let settings = BusinessSettings::load().await?;
        let message = crate::reminder_email::prepare(&settings, &client, &bill, due).await?;
        match connections.email.send(email, message).await {
            Ok(()) => {
                invoice_billing::event(invoice.id, Some(&user), "sent", Some(email)).await?;
                Ok(Ok(()))
            }
            Err(error) => {
                let reason = crate::reminders::failure_reason("resend", &error);
                invoice_billing::event(invoice.id, Some(&user), "send_failed", Some(&reason)).await?;
                Ok(Err(reason))
            }
        }
    })
    .await?;
    match outcome {
        Ok(()) => inertia::flash("message", "Invoice diterima penyedia email.")?,
        Err(reason) => inertia::flash("warning", reason)?,
    }
    Ok(redirect!(invoices::show, &invoice))
}

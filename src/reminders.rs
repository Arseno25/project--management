use laravel::db;
use laravel::http::client;
use laravel::time::{Span, civil::Date};
use serde_json::{Value, json};

use crate::config::services::WhatsApp;
use crate::models::{BusinessSettings, Client, Invoice, Subscription};
use crate::reminder_connections::{Connections, IntegrationSettings, require_id};
use crate::reminder_deliveries::{self, Bill, Delivery};
use crate::reminder_email;

pub async fn send_due(today: Date) -> laravel::Result<()> {
    let now = laravel::now().timestamp();
    reminder_deliveries::recover(now).await?;
    let settings = BusinessSettings::load().await?;
    if !settings.reminders_enabled {
        return Ok(());
    }

    let connections = IntegrationSettings::load().await?.connections();
    let whatsapp = settings.whatsapp_provider.as_str();
    let clients = Client::query()
        .filter(Client::reminders_enabled.eq(true))
        .get()
        .await?
        .into_iter()
        .map(|client| (client.id, client))
        .collect::<std::collections::HashMap<_, _>>();

    for project in Subscription::query()
        .filter(Subscription::live_on.is_not_null() & Subscription::client_id.is_not_null())
        .order_by(Subscription::id.asc())
        .get()
        .await?
    {
        let Some(contact) = project.client_id.and_then(|id| clients.get(&id)) else {
            continue;
        };
        let Some(due) = project.payment_schedule(today).next_payment_on else {
            continue;
        };
        if project.next_invoice_on.is_some()
            || Invoice::for_reminder(project.id, contact.id, due)
                .await?
                .is_some_and(|invoice| invoice.status != "legacy")
        {
            continue;
        }
        let Some(stage) = stage(today, due, &settings)? else {
            continue;
        };

        if settings.reminder_channel != "whatsapp" && contact.email.is_some() {
            enqueue(&project, contact, due, stage, "email", "resend").await?;
        }

        if settings.reminder_channel != "email" && contact.whatsapp_opt_in && contact.whatsapp.is_some() {
            enqueue(&project, contact, due, stage, "whatsapp", whatsapp).await?;
        }
    }

    let first = today.checked_sub(Span::new().days(30))?;
    let last = today.checked_add(Span::new().days(settings.reminder_days))?;
    let invoices = Invoice::query()
        .filter(
            Invoice::status.eq("issued")
                & Invoice::due_on.ge(first)
                & Invoice::due_on.le(last)
                & Invoice::client_id.is_not_null(),
        )
        .order_by(Invoice::id.asc())
        .get()
        .await?;
    for invoice in invoices {
        let Some(due) = invoice.due_on else { continue };
        let Some(contact) = invoice.client_id.and_then(|id| clients.get(&id)) else {
            continue;
        };
        let reminder_stage = if due <= today.checked_sub(Span::new().days(7))? {
            Some("overdue")
        } else {
            stage(today, due, &settings)?
        };
        let Some(stage) = reminder_stage else { continue };
        let balance = crate::invoice_billing::Balance::calculate(
            invoice.total(),
            &crate::invoice_billing::entries(invoice.id).await?,
        );
        if balance.remaining == 0 {
            continue;
        }
        if settings.reminder_channel != "whatsapp" && contact.email.is_some() {
            enqueue_invoice(&invoice, contact, due, stage, "email", "resend").await?;
        }
        if settings.reminder_channel != "email" && contact.whatsapp_opt_in && contact.whatsapp.is_some() {
            enqueue_invoice(&invoice, contact, due, stage, "whatsapp", whatsapp).await?;
        }
    }

    for delivery in reminder_deliveries::ready(laravel::now().timestamp()).await? {
        let provider = delivery.provider_for(&settings);
        if !reminder_deliveries::claim(&delivery, provider, laravel::now().timestamp()).await? {
            continue;
        }
        if !delivery.permitted(&settings) {
            reminder_deliveries::finish(&delivery, "cancelled", Some("Kanal pengingat sudah dinonaktifkan.")).await?;
            continue;
        }
        match delivery.recipient(today).await? {
            Ok((project, contact)) => {
                match send(&connections, &settings, &delivery, &contact, &project, provider).await {
                    Ok(()) => reminder_deliveries::finish(&delivery, "sent", None).await?,
                    Err(reason) => reminder_deliveries::finish(&delivery, "failed", Some(&reason)).await?,
                }
            }
            Err(reason) => reminder_deliveries::finish(&delivery, "cancelled", Some(reason)).await?,
        }
    }

    Ok(())
}

async fn send(
    connections: &Connections,
    settings: &BusinessSettings,
    delivery: &Delivery,
    contact: &Client,
    project: &Bill,
    provider: &str,
) -> Result<(), String> {
    let channels = connections.status();
    let due = delivery.due_on;
    let result = if delivery.channel == "email" {
        if !channels.email {
            return Err("Konfigurasi Resend belum lengkap. Periksa API key dan alamat pengirim.".to_owned());
        }
        let email = contact.email.as_deref().ok_or("Alamat email klien belum diisi.")?;
        let message = reminder_email::prepare(settings, contact, project, due)
            .await
            .map_err(|_| {
                "Email atau PDF invoice gagal disiapkan. Periksa data invoice dan layanan pembuat PDF.".to_owned()
            })?;
        connections.email.send(email, message).await
    } else {
        if !channels.whatsapp(provider) {
            return Err("Konfigurasi penyedia WhatsApp belum lengkap. Periksa akses dan pengaturan kanal.".to_owned());
        }
        let phone = contact.whatsapp.as_deref().ok_or("Nomor WhatsApp klien belum diisi.")?;
        if provider == "waha" {
            connections
                .waha
                .send(phone, reminder_text(settings, contact, project, due))
                .await
        } else {
            send_whatsapp(&connections.meta, phone, &contact.name, project, due).await
        }
    };
    result.map_err(|error| failure_reason(provider, &error))
}

pub(crate) fn failure_reason(provider: &str, error: &laravel::Error) -> String {
    let provider = match provider {
        "resend" => "Resend",
        "meta" => "WhatsApp Meta",
        _ => "WAHA",
    };
    if let Some(http) = error.chain().find_map(|cause| cause.downcast_ref::<client::Error>()) {
        if http.is_timeout() {
            return format!("{provider} tidak merespons tepat waktu. Hasil pengiriman belum terkonfirmasi.");
        }
        if let Some(response) = http.response() {
            let status = response.status().as_u16();
            let hint = match status {
                400 | 422 => "Periksa isi pesan, alamat penerima, atau template kanal.",
                401 | 403 => "Periksa kredensial dan izin pengiriman.",
                404 => "Periksa endpoint, sesi, atau template kanal.",
                408 | 504 => "Penyedia melewati batas waktu.",
                429 => "Batas pengiriman penyedia tercapai.",
                500..=599 => "Layanan penyedia sedang bermasalah.",
                _ => "Periksa riwayat pengiriman pada penyedia.",
            };
            return format!("{provider} mengembalikan HTTP {status}. {hint}");
        }
        let hint = match http {
            client::Error::Connection(_) => "tidak dapat dihubungi. Periksa koneksi layanan.",
            client::Error::Decode(_) => "mengirim respons yang tidak dapat dibaca.",
            _ => "gagal menerima permintaan. Periksa konfigurasi kanal.",
        };
        return format!("{provider} {hint}");
    }
    if error.is::<std::io::Error>() {
        return format!("{provider} tidak memberikan ID pesan. Hasil pengiriman belum terkonfirmasi.");
    }
    format!("{provider} gagal mengirim pesan. Periksa status layanan dan riwayat pengiriman penyedia.")
}

fn reminder_text(settings: &BusinessSettings, contact: &Client, project: &Bill, due: Date) -> String {
    let business = settings.name.as_deref().unwrap_or("Ruang Situs");
    let notes = settings
        .payment_note
        .as_deref()
        .unwrap_or("Silakan hubungi kami untuk informasi pembayaran.");
    let project_name = if project.domain.is_empty() {
        project.project_name.clone()
    } else {
        format!("{} ({})", project.project_name, project.domain)
    };
    format!(
        "Halo {},\n\nPembayaran {} dijadwalkan pada {}.\nSisa tagihan: {}.\n\n{}\n\nTerima kasih,\n{}",
        contact.name,
        project_name,
        due,
        rupiah(project.amount),
        notes,
        business
    )
}

fn stage(today: Date, due: Date, settings: &BusinessSettings) -> laravel::Result<Option<&'static str>> {
    if today == due && settings.reminder_on_due {
        return Ok(Some("due"));
    }
    let last_upcoming = today.checked_add(Span::new().days(settings.reminder_days))?;
    Ok((due > today && due <= last_upcoming).then_some("upcoming"))
}

async fn enqueue_invoice(
    invoice: &Invoice,
    contact: &Client,
    due: Date,
    stage: &str,
    channel: &str,
    provider: &str,
) -> laravel::Result<()> {
    let invoice_id = invoice.id;
    let client_id = contact.id;
    let timestamp = laravel::now().timestamp();
    let project_name = &invoice.project.project_name;
    let client_name = &contact.name;
    db::query!(
        "INSERT INTO reminder_deliveries (invoice_id, client_id, project_name, client_name, due_on, stage, channel, provider, status, created_at, next_attempt_at)
         VALUES ({invoice_id}, {client_id}, {project_name}, {client_name}, {due}, {stage}, {channel}, {provider}, 'queued', {timestamp}, {timestamp})
         ON CONFLICT (invoice_id, stage, channel, generation) DO NOTHING"
    ).insert().await?;
    Ok(())
}

async fn enqueue(
    project: &Subscription,
    contact: &Client,
    due: Date,
    stage: &str,
    channel: &str,
    provider: &str,
) -> laravel::Result<()> {
    let project_id = project.id;
    let client_id = contact.id;
    let project_version = project.updated_at;
    let client_version = contact.updated_at;
    let timestamp = laravel::now().timestamp();
    db::query!(
        "INSERT INTO reminder_deliveries (subscription_id, client_id, project_name, client_name, due_on, stage, channel, provider, status, created_at, next_attempt_at)
         SELECT project.id, contact.id, project.project_name, contact.name, {due}, {stage}, {channel}, {provider}, 'queued', {timestamp}, {timestamp}
         FROM subscriptions AS project
         JOIN clients AS contact ON contact.id = project.client_id
         JOIN business_settings AS settings ON settings.id = 1
         WHERE project.id = {project_id} AND project.updated_at = {project_version}
           AND contact.id = {client_id} AND contact.updated_at = {client_version} AND contact.reminders_enabled
           AND settings.reminders_enabled AND settings.reminder_channel IN ({channel}, 'both')
           AND ({stage} <> 'due' OR settings.reminder_on_due)
           AND ({channel} <> 'whatsapp' OR (contact.whatsapp_opt_in AND settings.whatsapp_provider = {provider}))
         ON CONFLICT (subscription_id, due_on, stage, channel, generation) DO NOTHING"
    )
    .insert()
    .await?;
    Ok(())
}

async fn send_whatsapp(config: &WhatsApp, phone: &str, name: &str, project: &Bill, due: Date) -> laravel::Result<()> {
    let url = format!(
        "https://graph.facebook.com/{}/{}/messages",
        config.version.as_deref().unwrap_or_default(),
        config.phone_number_id.as_deref().unwrap_or_default()
    );
    let parameters = [
        name.to_owned(),
        project.project_name.clone(),
        due.to_string(),
        rupiah(project.amount),
    ]
    .map(|text| json!({ "type": "text", "text": text.split_whitespace().collect::<Vec<_>>().join(" ") }));
    let result: Value = client::post(url)
        .token(config.token.as_deref().unwrap_or_default())
        .json(json!({
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": phone.trim_start_matches('+'),
            "type": "template",
            "template": {
                "name": config.template,
                "language": { "code": config.language.as_deref().filter(|code| !code.is_empty()).unwrap_or("id") },
                "components": [{ "type": "body", "parameters": parameters }],
            },
        }))
        .ensure_successful()
        .await?
        .json()?;

    require_id(&result, "/messages/0/id")
}

pub(crate) fn rupiah(amount: i64) -> String {
    let digits = amount.unsigned_abs().to_string();
    let mut result = String::from(if amount < 0 { "-Rp " } else { "Rp " });
    for (index, digit) in digits.bytes().enumerate() {
        if index != 0 && (digits.len() - index).is_multiple_of(3) {
            result.push('.');
        }
        result.push(char::from(digit));
    }
    result
}

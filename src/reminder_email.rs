use std::process::Stdio;
use std::time::Duration;

use laravel::time::civil::Date;
use serde_json::{Value, json};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

use crate::models::{BusinessSettings, Client, Invoice};
use crate::reminder_deliveries::Bill;
use crate::reminder_email_content::{self, EmailBody, escape_html};
use crate::reminders::rupiah;

const DEFAULT_SUBJECT: &str = "Pengingat pembayaran {{nama_proyek}}";
const DEFAULT_BODY: &str = "Halo {{nama_klien}},\n\nKami ingin mengingatkan bahwa pembayaran langganan {{nama_proyek}} ({{domain}}) jatuh tempo pada {{jatuh_tempo}}. Mohon lakukan pembayaran sesuai rincian tagihan di bawah.\n\n{{instruksi_pembayaran}}\n\nTerima kasih,\n{{nama_bisnis}}";
const PAYMENT_HELP: &str = "Silakan balas email ini jika memerlukan bantuan pembayaran.";
const SUBJECT_LENGTH: usize = 160;

struct Variable {
    key: &'static str,
    label: &'static str,
    sample: &'static str,
}

const VARIABLES: [Variable; 8] = [
    Variable {
        key: "nama_klien",
        label: "Nama klien",
        sample: "Studio Karya",
    },
    Variable {
        key: "nama_proyek",
        label: "Nama proyek",
        sample: "Website Studio Karya",
    },
    Variable {
        key: "domain",
        label: "Domain",
        sample: "studiokarya.example",
    },
    Variable {
        key: "jatuh_tempo",
        label: "Jatuh tempo",
        sample: "17 Desember 2026",
    },
    Variable {
        key: "nominal",
        label: "Sisa tagihan",
        sample: "Rp 1.250.000",
    },
    Variable {
        key: "nama_bisnis",
        label: "Nama bisnis",
        sample: "Ruang Situs",
    },
    Variable {
        key: "instruksi_pembayaran",
        label: "Instruksi pembayaran",
        sample: PAYMENT_HELP,
    },
    Variable {
        key: "nomor_invoice",
        label: "Nomor invoice",
        sample: "INV-000024",
    },
];

pub struct ReminderEmail {
    pub subject: String,
    pub text: String,
    pub html: String,
    pub attachment: Option<InvoiceAttachment>,
}

pub struct InvoiceAttachment {
    pub filename: String,
    pub bytes: Vec<u8>,
}

pub fn editor(settings: &BusinessSettings) -> Value {
    let (subject, body) = templates(settings);
    let variables: Vec<_> = VARIABLES
        .iter()
        .map(|variable| {
            let sample = match variable.key {
                "nama_bisnis" => settings.name.as_deref().unwrap_or(variable.sample),
                "instruksi_pembayaran" => settings.payment_note.as_deref().unwrap_or(variable.sample),
                _ => variable.sample,
            };
            json!({ "key": variable.key, "label": variable.label, "sample": sample })
        })
        .collect();

    json!({
        "subject": subject,
        "body": body,
        "body_document": settings.reminder_email_body_document.as_deref().and_then(|value| serde_json::from_str::<Value>(value).ok()),
        "defaults": { "subject": DEFAULT_SUBJECT, "body": DEFAULT_BODY },
        "variables": variables,
    })
}

pub fn valid_template(template: &str) -> bool {
    substitute(template, |_| String::new()).is_some()
}

pub fn valid_body_document(document: &str) -> bool {
    reminder_email_content::render(document, |text| substitute(text, |name| format!("{{{{{name}}}}}")))
        .is_some_and(|body| body.plain.chars().count() <= 3000)
}

pub async fn prepare(
    settings: &BusinessSettings,
    contact: &Client,
    project: &Bill,
    due: Date,
) -> laravel::Result<ReminderEmail> {
    let invoice = project.invoice.as_ref();
    let number = invoice.map(Invoice::display_number);
    let attachment = match (invoice, &number) {
        (Some(invoice), Some(number)) => Some(InvoiceAttachment {
            filename: format!("{number}.pdf"),
            bytes: if invoice.status == "issued" {
                crate::invoice_billing::archived_pdf(invoice.id).await?
            } else {
                render_invoice(invoice).await?
            },
        }),
        _ => None,
    };
    let business = settings.name.as_deref().unwrap_or("Ruang Situs");
    let payment = settings.payment_note.as_deref().unwrap_or(PAYMENT_HELP);
    let amount = rupiah(project.amount);
    let date = date_label(due);
    let values = |key: &str| {
        match key {
            "nama_klien" => &contact.name,
            "nama_proyek" => &project.project_name,
            "domain" => &project.domain,
            "jatuh_tempo" => &date,
            "nominal" => &amount,
            "nama_bisnis" => business,
            "instruksi_pembayaran" => payment,
            "nomor_invoice" => number.as_deref().unwrap_or("belum tersedia"),
            _ => unreachable!("template variables are validated"),
        }
        .to_owned()
    };
    let (subject, body) = templates(settings);
    let subject = substitute(subject, values)
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| format!("Pengingat pembayaran {}", project.project_name))
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(SUBJECT_LENGTH)
        .collect();
    let body = settings
        .reminder_email_body_document
        .as_deref()
        .and_then(|document| reminder_email_content::render(document, |text| substitute(text, values)))
        .unwrap_or_else(|| {
            let plain =
                substitute(body, values).unwrap_or_else(|| substitute(DEFAULT_BODY, values).unwrap_or_default());
            let html = escape_html(&plain).replace("\r\n", "\n").replace(['\r', '\n'], "<br>");
            EmailBody { plain, html }
        });
    let file = attachment.as_ref().map(|file| file.filename.as_str());
    let lines = invoice.map_or_else(Vec::new, Invoice::billing_lines);
    let mut terms = String::new();
    for (label, amount) in &lines {
        terms.push_str(&format!("\n{label}: {}", rupiah(*amount)));
    }
    if let Some(file) = file {
        terms.push_str(&format!("\nLampiran invoice: {file}"));
    }
    let text = format!(
        "{}\n\nRincian tagihan\nProyek: {}\nJatuh tempo: {date}\nSisa tagihan: {amount}{terms}",
        body.plain, project.project_name
    );
    let html = html_email(
        business,
        &body.html,
        &project.project_name,
        &date,
        &amount,
        file,
        &lines,
    );
    Ok(ReminderEmail {
        subject,
        text,
        html,
        attachment,
    })
}

fn templates(settings: &BusinessSettings) -> (&str, &str) {
    (
        settings.reminder_email_subject.as_deref().unwrap_or(DEFAULT_SUBJECT),
        settings.reminder_email_body.as_deref().unwrap_or(DEFAULT_BODY),
    )
}

fn substitute(mut text: &str, value: impl Fn(&str) -> String) -> Option<String> {
    let mut rendered = String::new();
    while let Some((before, after)) = text.split_once("{{") {
        let (key, rest) = after.split_once("}}")?;
        if before.contains("}}") || !VARIABLES.iter().any(|variable| variable.key == key) {
            return None;
        }
        rendered.push_str(before);
        rendered.push_str(&value(key));
        text = rest;
    }
    if text.contains("}}") {
        return None;
    }
    rendered.push_str(text);
    Some(rendered)
}

fn date_label(date: Date) -> String {
    let months = [
        "Januari",
        "Februari",
        "Maret",
        "April",
        "Mei",
        "Juni",
        "Juli",
        "Agustus",
        "September",
        "Oktober",
        "November",
        "Desember",
    ];
    format!("{} {} {}", date.day(), months[date.month() as usize - 1], date.year())
}

fn html_email(
    business: &str,
    body: &str,
    project: &str,
    due: &str,
    amount: &str,
    file: Option<&str>,
    lines: &[(String, i64)],
) -> String {
    let [business, project, due, amount] = [business, project, due, amount].map(escape_html);
    let attachment = file
        .map(|name| {
            format!(
                r#"<p style="margin:20px 0 0;color:#475569">Lampiran invoice: <strong>{}</strong></p>"#,
                escape_html(name)
            )
        })
        .unwrap_or_default();
    let rows = lines.iter().map(|(label, price)| {
        format!(
            r#"<tr><th scope="row" style="padding:4px 14px;text-align:left;font-weight:normal">{}</th><td align="right" style="padding:4px 14px">{}</td></tr>"#,
            escape_html(label),
            rupiah(*price)
        )
    }).collect::<String>();
    format!(
        r##"<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f1f5f9;color:#172033;font:15px/1.6 Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#fff;border:1px solid #dbe3ef;border-radius:14px;overflow:hidden;text-align:left">
<tr><td bgcolor="#17274a" style="padding:20px 24px;color:#fff;font-weight:bold">{business}</td></tr>
<tr><td style="padding:24px">
<h1 style="font-size:24px;line-height:1.25;margin:0 0 18px">Pengingat pembayaran</h1>
<div style="margin:0 0 24px;overflow-wrap:anywhere">{body}</div>
<table width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fc;border:1px solid #dbe3ef;border-radius:10px;font-size:14px">
<tr><th colspan="2" scope="colgroup" style="padding:12px 14px 4px;text-align:left">Rincian tagihan</th></tr>
<tr><th scope="row" style="padding:4px 14px;text-align:left;font-weight:normal">Proyek</th><td align="right" style="padding:4px 14px">{project}</td></tr>
<tr><th scope="row" style="padding:4px 14px;text-align:left;font-weight:normal">Jatuh tempo</th><td align="right" style="padding:4px 14px">{due}</td></tr>{rows}
<tr><th scope="row" style="padding:4px 14px 12px;text-align:left">Sisa tagihan</th><td align="right" style="padding:4px 14px 12px;font-weight:bold">{amount}</td></tr>
</table>{attachment}
</td></tr></table>
</td></tr></table></body></html>"##
    )
}

pub(crate) async fn render_invoice(invoice: &Invoice) -> laravel::Result<Vec<u8>> {
    let data = serde_json::to_vec(invoice)?;
    let mut command = Command::new("node");
    if let Some(base) = std::env::var_os("APP_BASE_PATH") {
        command.current_dir(base);
    }
    let mut child = command
        .arg("resources/js/invoices/email-pdf.ts")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;
    let mut input = child.stdin.take().expect("piped stdin");
    let output = tokio::time::timeout(Duration::from_secs(20), async {
        input.write_all(&data).await?;
        drop(input);
        child.wait_with_output().await
    })
    .await
    .map_err(std::io::Error::other)??;
    if !output.status.success() || !output.stdout.starts_with(b"%PDF-") {
        return Err(std::io::Error::other("Invoice PDF rendering failed").into());
    }
    Ok(output.stdout)
}

use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::InvalidInput;
use serde::Serialize;

use crate::models::{Client, Invoice, InvoiceSummary, Project, Subscription, User};

#[laravel::input(fills = Client)]
#[validate(authenticated)]
pub struct ClientInput {
    #[validate(required, max_length(120), label = "nama klien")]
    pub name: String,
    #[validate(max_length(120))]
    pub company: Option<String>,
    #[validate(email, max_length(254))]
    pub email: Option<String>,
    #[validate(regex(r"\A\+[1-9][0-9]{7,14}\z").message("Gunakan nomor internasional, misalnya +6281234567890."))]
    pub whatsapp: Option<String>,
    #[validate(max_length(350))]
    pub billing_address: Option<String>,
    pub reminders_enabled: bool,
    pub whatsapp_opt_in: bool,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let clients = Client::query()
        .order_by(Client::name.asc())
        .order_by(Client::id.asc())
        .get()
        .await?;
    let mut billing = HashMap::<u64, ClientBilling>::new();
    for invoice in Invoice::summaries(&user).await? {
        if let Some(id) = invoice.row.client_id {
            billing.entry(id).or_default().add(&invoice);
        }
    }
    Ok(inertia::render("Clients/Index", props! { clients, billing }))
}

pub async fn create() -> laravel::Result<Page> {
    Ok(inertia::render("Clients/Form", props! { client => None::<Client> }))
}

pub async fn store(Valid(input): Valid<ClientInput>) -> laravel::Result<Redirect> {
    validate_contacts(&input)?;
    let client = create!(Client { ..input }).await?;
    inertia::flash("message", "Klien berhasil ditambahkan.")?;
    Ok(redirect!(show, &client))
}

pub async fn show(client: Client, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let projects = Subscription::query()
        .filter(Subscription::client_id.eq(client.id))
        .order_by(Subscription::id.desc())
        .get()
        .await?;
    let work_projects = Project::query()
        .filter(Project::user_id.eq(user.id) & Project::client_id.eq(client.id))
        .order_by(Project::id.desc())
        .get()
        .await?
        .into_iter()
        .map(|project| serde_json::json!({ "id": project.id, "name": project.name, "status": project.status }))
        .collect::<Vec<_>>();
    let invoices = Invoice::summaries_for(&user, Some(client.id)).await?;
    let mut billing = ClientBilling::default();
    for invoice in &invoices {
        billing.add(invoice);
    }
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    Ok(inertia::render(
        "Clients/Show",
        props! { client, projects, work_projects, invoices, billing, today, canInvoice => user.invoice_access("edit") },
    ))
}

#[derive(Default, Serialize)]
struct ClientBilling {
    issued: usize,
    open: usize,
    with_deposit: usize,
    cash_paid: i64,
    remaining: i64,
}

impl ClientBilling {
    fn add(&mut self, invoice: &InvoiceSummary) {
        if invoice.row.status == "issued" {
            self.issued += 1;
            self.cash_paid += invoice.row.cash_paid;
            self.remaining += invoice.remaining;
            if invoice.remaining > 0 {
                self.open += 1;
                self.with_deposit += usize::from(invoice.row.cash_paid > 0);
            }
        }
    }
}

pub async fn edit(client: Client) -> laravel::Result<Page> {
    Ok(inertia::render("Clients/Form", props! { client }))
}

pub async fn update(mut client: Client, Valid(input): Valid<ClientInput>) -> laravel::Result<Redirect> {
    validate_contacts(&input)?;
    update!(client { ..input }).await?;
    inertia::flash("message", "Data klien diperbarui.")?;
    Ok(redirect!(show, &client))
}

pub async fn destroy(client: Client) -> laravel::Result<Redirect> {
    client.delete().await?;
    inertia::flash("message", "Klien dihapus.")?;
    Ok(redirect!(index))
}

fn validate_contacts(input: &ClientInput) -> laravel::Result<()> {
    let mut errors = InvalidInput::new();
    if input.whatsapp_opt_in && input.whatsapp.is_none() {
        errors.add("whatsapp", "Isi nomor WhatsApp yang mendapat persetujuan klien.");
    }
    if input.reminders_enabled && input.email.is_none() && !input.whatsapp_opt_in {
        errors.add("email", "Tambahkan email atau nomor WhatsApp yang disetujui klien.");
    }

    if !errors.is_empty() {
        return Err(errors.into());
    }
    Ok(())
}

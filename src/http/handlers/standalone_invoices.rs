use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::{Span, civil::Date};

use crate::invoice_billing;
use crate::models::{BusinessSettings, Client, Invoice, InvoiceProject, Project, User};

use super::{invoices, project_invoices};
use crate::invoice_billing::invalid;

#[laravel::input]
#[validate(authenticated)]
pub struct StandaloneInput {
    #[validate(required, exists(Client::id))]
    client_id: u64,
    project_id: Option<u64>,
    project_task_id: Option<u64>,
    #[validate(required, max_length(80))]
    title: String,
    #[validate(required, min_value(1), max_value(999999999999_i64))]
    amount: i64,
    #[validate(required)]
    issued_on: Date,
    #[validate(required, after_or_equal(issued_on))]
    due_on: Date,
}

#[laravel::query]
pub struct ClientQuery {
    client: Option<u64>,
    project: Option<u64>,
    milestone: Option<u64>,
}

pub async fn create(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ClientQuery>,
) -> laravel::Result<Page> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    let clients = Client::query().order_by(Client::name.asc()).get().await?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let due = today.checked_add(Span::new().days(14))?;
    let (client, project_context) = if let Some(id) = query.project {
        let project = Project::find_or_fail(id).await?;
        project.require_owner(&user)?;
        project.require_open()?;
        let client_id = project
            .client_id
            .ok_or_else(|| invalid("client_id", "Tetapkan klien pada proyek sebelum membuat invoice."))?;
        let milestone = project_invoices::milestone(&project, query.milestone).await?;
        (
            Some(client_id),
            Some(serde_json::json!({
                "id": project.id, "name": project.name,
                "milestone_id": milestone.as_ref().map(|item| item.id),
                "milestone_name": milestone.as_ref().map(|item| &item.title),
            })),
        )
    } else {
        laravel::abort_unless(query.milestone.is_none(), 404)?;
        (query.client, None)
    };
    let selected = client.filter(|id| clients.iter().any(|client| client.id == *id));
    Ok(inertia::render(
        "Invoices/Create",
        props! { clients, today, due, selected, project_context },
    )
    .encrypt_history(true))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StandaloneInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    let client = Client::find_or_fail(input.client_id).await?;
    let settings = BusinessSettings::load().await?;
    let invoice = db::transaction(async |_| {
        let linked_project = if let Some(id) = input.project_id {
            let project = Project::lock(id).await?;
            project.require_owner(&user)?;
            project.require_open()?;
            if project.client_id != Some(client.id) {
                return Err(invalid("client_id", "Gunakan klien yang terdaftar pada proyek.").into());
            }
            project_invoices::milestone(&project, input.project_task_id).await?;
            Some(project)
        } else {
            if input.project_task_id.is_some() {
                return Err(invalid("project_task_id", "Pilih proyek untuk milestone ini.").into());
            }
            None
        };
        let project = InvoiceProject::one_off(client.name, input.title.clone(), input.amount);
        let invoice = create!(Invoice {
            user_id: user.id,
            subscription_id: None::<u64>,
            client_id: Some(client.id),
            project_id: input.project_id,
            project_task_id: input.project_task_id,
            project,
            title: input.title,
            sender_name: settings.name.unwrap_or_else(|| user.name.clone()),
            sender_details: settings.billing_address,
            client_details: client.billing_address,
            issued_on: input.issued_on,
            due_on: Some(input.due_on),
            notes: settings.payment_note,
            layout: "modern",
            accent: "#3f4bd6",
            status: "draft",
            company_shared: user.invoice_role.is_some(),
        })
        .await?;
        invoice_billing::event(invoice.id, Some(&user), "draft_created", None).await?;
        if let Some(project) = linked_project {
            project.record(&user, "invoice_linked", &invoice.title, None).await?;
        }
        Ok(invoice)
    })
    .await?;
    inertia::flash("message", "Draf invoice dibuat.")?;
    Ok(redirect!(invoices::edit, &invoice))
}

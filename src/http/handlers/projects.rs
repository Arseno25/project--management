use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::invoice_billing::invalid;
use crate::models::{Client, Invoice, Project, ProjectMember, ProjectTask, Subscription, User};

#[laravel::input(fills = Project)]
#[validate(authenticated)]
pub struct ProjectInput {
    #[validate(required, max_length(120))]
    name: String,
    #[validate(exists(Client::id))]
    client_id: Option<u64>,
    subscription_id: Option<u64>,
    #[validate(required, one_of("planning", "active", "paused", "completed", "archived"))]
    status: String,
    starts_on: Option<Date>,
    due_on: Option<Date>,
    #[validate(max_length(5000))]
    brief: Option<String>,
    #[validate(max_length(5000))]
    scope: Option<String>,
    #[validate(max_length(5000))]
    deliverables: Option<String>,
    #[validate(max_length(4000))]
    references: Option<String>,
    #[validate(min_value(0), max_value(100))]
    revision_limit: Option<i32>,
}

#[laravel::query]
pub struct ClientQuery {
    client: Option<u64>,
}

#[derive(db::FromRow, Serialize)]
struct ProjectRow {
    id: u64,
    name: String,
    client_name: Option<String>,
    status: String,
    due_on: Option<Date>,
    tasks: i64,
    done: i64,
    next_due: Option<Date>,
}

#[derive(db::FromRow, Serialize)]
struct ClientOption {
    id: u64,
    name: String,
}

#[derive(db::FromRow, Serialize)]
struct SubscriptionOption {
    id: u64,
    client_id: u64,
    project_name: String,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let user_id = user.id;
    let projects: Vec<ProjectRow> = db::query!(
        "SELECT p.id, p.name, c.name AS client_name, p.status, p.due_on,
                count(t.id) AS tasks, count(t.id) FILTER (WHERE t.status = 'done') AS done,
                min(t.due_on) FILTER (WHERE t.status <> 'done') AS next_due
         FROM projects p LEFT JOIN clients c ON c.id = p.client_id
         LEFT JOIN project_tasks t ON t.project_id = p.id
         WHERE p.user_id = {user_id} GROUP BY p.id, c.name ORDER BY p.id DESC"
    )
    .select_as()
    .await?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    Ok(inertia::render(
        "Projects/Index",
        props! { projects, today, canCreate => user.invoice_access("edit") },
    )
    .encrypt_history(true))
}

pub async fn create(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<ClientQuery>,
) -> laravel::Result<Page> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    form(None, query.client).await
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ProjectInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    if input.client_id.is_none() {
        return Err(invalid("client_id", "Pilih klien untuk proyek ini.").into());
    }
    validate_project(&input).await?;
    let project = db::transaction(async |_| {
        let project = create!(Project {
            user_id: user.id,
            ..input
        })
        .await?;
        project.record(&user, "project_created", &project.name, None).await?;
        Ok(project)
    })
    .await?;
    inertia::flash("message", "Proyek dibuat.")?;
    Ok(redirect!(show, &project))
}

pub async fn show(project: Project, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    project.require_owner(&user)?;
    let client = match project.client_id {
        Some(id) => Client::find(id).await?,
        None => None,
    };
    let subscription = match project.subscription_id {
        Some(id) => Subscription::find(id)
            .await?
            .filter(|subscription| subscription.client_id == project.client_id)
            .map(|subscription| serde_json::json!({ "id": subscription.id, "name": subscription.project_name })),
        None => None,
    };
    let tasks = ProjectTask::query()
        .filter(ProjectTask::project_id.eq(project.id))
        .order_by(ProjectTask::id.asc())
        .get()
        .await?;
    let members = ProjectMember::query()
        .filter(ProjectMember::project_id.eq(project.id))
        .order_by(ProjectMember::name.asc())
        .order_by(ProjectMember::id.asc())
        .get()
        .await?;
    let activity = project.activity().await?;
    let invoices = Invoice::project_summaries(&user, project.id).await?;
    let available_invoices = if let Some(client_id) = project
        .client_id
        .filter(|_| user.invoice_access("edit") && project.status != "archived")
    {
        Invoice::summaries_for(&user, Some(client_id))
            .await?
            .into_iter()
            .filter(|invoice| invoice.row.user_id == user.id && invoice.row.project_id.is_none())
            .collect::<Vec<_>>()
    } else {
        Vec::new()
    };
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let editable = user.invoice_access("edit") && project.status != "archived";
    Ok(inertia::render("Projects/Show", props! {
        project, client, subscription, tasks, members, activity, invoices, available_invoices, today, editable, canEditProject => user.invoice_access("edit")
    }).encrypt_history(true))
}

pub async fn edit(project: Project, Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    project.require_owner(&user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    form(Some(project), None).await
}

pub async fn update(
    project: Project,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ProjectInput>,
) -> laravel::Result<Redirect> {
    project.require_owner(&user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    validate_project(&input).await?;
    db::transaction(async |_| {
        let mut current = Project::lock(project.id).await?;
        if current.client_id != input.client_id
            && Invoice::query()
                .filter(Invoice::project_id.eq(project.id))
                .exists()
                .await?
        {
            return Err(invalid(
                "client_id",
                "Klien pada proyek dengan invoice tertaut tidak bisa diubah.",
            )
            .into());
        }
        if current.status == input.status
            && current.name == input.name
            && current.client_id == input.client_id
            && current.subscription_id == input.subscription_id
            && current.starts_on == input.starts_on
            && current.due_on == input.due_on
            && current.brief == input.brief
            && current.scope == input.scope
            && current.deliverables == input.deliverables
            && current.references == input.references
            && current.revision_limit == input.revision_limit
        {
            return Ok(());
        }
        current.update().fill(&input).await?;
        current.record(&user, "project_updated", &input.name, None).await
    })
    .await?;
    inertia::flash("message", "Proyek diperbarui.")?;
    Ok(redirect!(show, &project))
}

async fn form(project: Option<Project>, selected: Option<u64>) -> laravel::Result<Page> {
    let clients: Vec<ClientOption> = db::table("clients")
        .select(["id", "name"])
        .order_by(db::col("name").asc())
        .get()
        .await?;
    let subscriptions: Vec<SubscriptionOption> = db::table("subscriptions")
        .select(["id", "client_id", "project_name"])
        .filter(db::col("client_id").is_not_null())
        .order_by(db::col("project_name").asc())
        .get()
        .await?;
    let today = laravel::now().in_tz("Asia/Makassar")?.date();
    let selected = selected.filter(|id| clients.iter().any(|client| client.id == *id));
    let can_import_brief = project.is_none() && super::project_brief_imports::available();
    Ok(inertia::render(
        "Projects/Form",
        props! { project, clients, subscriptions, today, selected, canImportBrief => can_import_brief },
    )
    .encrypt_history(true))
}

async fn validate_project(input: &ProjectInput) -> laravel::Result<()> {
    if matches!((input.starts_on, input.due_on), (Some(start), Some(due)) if start > due) {
        return Err(invalid("due_on", "Tenggat harus pada atau setelah tanggal mulai.").into());
    }
    if let Some(id) = input.subscription_id {
        let valid = match input.client_id {
            Some(client_id) => {
                Subscription::query()
                    .filter(Subscription::id.eq(id) & Subscription::client_id.eq(client_id))
                    .exists()
                    .await?
            }
            None => false,
        };
        if !valid {
            return Err(invalid("subscription_id", "Pilih langganan milik klien proyek.").into());
        }
    }
    Ok(())
}

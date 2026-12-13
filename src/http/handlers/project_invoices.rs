use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::prelude::*;

use crate::invoice_billing::{self, invalid};
use crate::models::{Invoice, Project, ProjectTask, User};

#[laravel::input]
#[validate(authenticated)]
pub struct LinkInput {
    #[validate(required)]
    invoice_id: u64,
    project_task_id: Option<u64>,
}

pub async fn store(
    project: Project,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<LinkInput>,
) -> laravel::Result<Redirect> {
    project.require_owner(&user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let invoice = invoice_billing::lock(input.invoice_id).await?;
        invoice.require_owner(user.id)?;
        if invoice.project_id.is_some_and(|id| id != current.id) {
            return Err(invalid("invoice_id", "Invoice sudah terhubung ke proyek lain.").into());
        }
        if current.client_id.is_none() || current.client_id != invoice.client_id {
            return Err(invalid("invoice_id", "Pilih invoice dengan klien yang sama.").into());
        }
        milestone(&current, input.project_task_id).await?;
        if invoice.project_id != Some(current.id) || invoice.project_task_id != input.project_task_id {
            db::table("invoices")
                .filter(col("id").eq(invoice.id))
                .update(values! { project_id: current.id, project_task_id: input.project_task_id })
                .await?;
            current
                .record(&user, "invoice_linked", &invoice.title, invoice.number.as_deref())
                .await?;
        }
        Ok(())
    })
    .await?;
    inertia::flash("message", "Invoice terhubung ke proyek.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn destroy(
    project: Project,
    invoice: Invoice,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    project.require_owner(&user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let invoice = invoice_billing::lock(invoice.id).await?;
        invoice.require_owner(user.id)?;
        laravel::abort_unless(invoice.project_id == Some(current.id), 404)?;
        db::table("invoices")
            .filter(col("id").eq(invoice.id))
            .update(values! { project_id: None::<u64>, project_task_id: None::<u64> })
            .await?;
        current
            .record(&user, "invoice_unlinked", &invoice.title, invoice.number.as_deref())
            .await
    })
    .await?;
    inertia::flash("message", "Tautan ke invoice dilepas.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub(super) async fn milestone(project: &Project, id: Option<u64>) -> laravel::Result<Option<ProjectTask>> {
    let Some(id) = id else {
        return Ok(None);
    };
    let item = ProjectTask::query()
        .filter(ProjectTask::project_id.eq(project.id) & ProjectTask::id.eq(id) & ProjectTask::kind.eq("milestone"))
        .first()
        .await?
        .ok_or_else(|| invalid("project_task_id", "Pilih milestone dari proyek ini."))?;
    Ok(Some(item))
}

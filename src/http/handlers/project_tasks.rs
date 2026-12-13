use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia;
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::{Timestamp, civil::Date};

use crate::invoice_billing::invalid;
use crate::models::{Invoice, Project, ProjectMember, ProjectTask, User};

#[laravel::input(fills = ProjectTask)]
#[validate(authenticated)]
pub struct TaskInput {
    #[validate(required, max_length(120))]
    title: String,
    #[validate(max_length(4000))]
    details: Option<String>,
    #[validate(required, one_of("task", "milestone"))]
    kind: String,
    #[validate(required, one_of("todo", "doing", "review", "done"))]
    status: String,
    assignee_id: Option<u64>,
    depends_on_id: Option<u64>,
    starts_on: Option<Date>,
    due_on: Option<Date>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct MoveInput {
    #[validate(required, one_of("todo", "doing", "review", "done"))]
    status: String,
    #[validate(required, one_of("todo", "doing", "review", "done"))]
    previous_status: String,
}

pub async fn store(
    project: Project,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<TaskInput>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        validate_task(&current, &input, None).await?;
        let completed_at = completed_at(&input.status, None);
        let task = create!(ProjectTask {
            project_id: current.id,
            completed_at,
            ..input
        })
        .await?;
        current
            .record(&user, "task_created", &task.title, Some(status_label(&task.status)))
            .await
    })
    .await?;
    inertia::flash("message", "Item proyek ditambahkan.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn update(
    project: Project,
    project_task: ProjectTask,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<TaskInput>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    laravel::abort_unless(project_task.project_id == project.id, 404)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let mut task = task_in(&current, project_task.id).await?;
        validate_task(&current, &input, Some(task.id)).await?;
        if task.kind == "milestone" && input.kind != "milestone" && has_invoice(task.id).await? {
            return Err(invalid(
                "kind",
                "Milestone yang terhubung ke invoice tetap perlu disimpan sebagai milestone.",
            )
            .into());
        }
        let completed_at = completed_at(&input.status, task.completed_at);
        let previous = task.status.clone();
        task.update().fill(&input).completed_at(completed_at).await?;
        if previous != input.status {
            record_move(&current, &user, &input.title, &previous, &input.status).await
        } else {
            current.record(&user, "task_updated", &input.title, None).await
        }
    })
    .await?;
    inertia::flash("message", "Item proyek diperbarui.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn move_status(
    project: Project,
    project_task: ProjectTask,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<MoveInput>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    laravel::abort_unless(project_task.project_id == project.id, 404)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let task = task_in(&current, project_task.id).await?;
        if task.status == input.status {
            return Ok(());
        }
        if task.status != input.previous_status {
            return Err(invalid("status", "Status baru saja berubah. Coba lagi dari kolom terbaru.").into());
        }
        db::table("project_tasks")
            .filter(col("id").eq(task.id))
            .update(values! {
                status: &input.status,
                completed_at: completed_at(&input.status, task.completed_at),
                updated_at: laravel::now().timestamp(),
            })
            .await?;
        record_move(&current, &user, &task.title, &task.status, &input.status).await
    })
    .await?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn destroy(
    project: Project,
    project_task: ProjectTask,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    laravel::abort_unless(project_task.project_id == project.id, 404)?;
    let removed = db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let task = task_in(&current, project_task.id).await?;
        if has_invoice(task.id).await? {
            return Ok(false);
        }
        current.record(&user, "task_removed", &task.title, None).await?;
        task.delete().await?;
        Ok(true)
    })
    .await?;
    if removed {
        inertia::flash("message", "Item proyek dihapus.")?;
    } else {
        inertia::flash(
            "warning",
            "Milestone ini terhubung ke invoice dan masih dipakai dalam riwayat proyek.",
        )?;
    }
    Ok(redirect!(super::projects::show, &project))
}

fn authorize(project: &Project, user: &User) -> laravel::Result<()> {
    project.require_owner(user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)
}

async fn task_in(project: &Project, id: u64) -> laravel::Result<ProjectTask> {
    ProjectTask::query()
        .filter(ProjectTask::id.eq(id) & ProjectTask::project_id.eq(project.id))
        .first()
        .await?
        .or_abort(404)
}

async fn has_invoice(id: u64) -> laravel::Result<bool> {
    Invoice::query().filter(Invoice::project_task_id.eq(id)).exists().await
}

fn completed_at(status: &str, previous: Option<Timestamp>) -> Option<Timestamp> {
    (status == "done").then(|| previous.unwrap_or_else(|| laravel::now().timestamp()))
}

async fn validate_task(project: &Project, input: &TaskInput, editing: Option<u64>) -> laravel::Result<()> {
    if input.kind == "milestone" && input.due_on.is_none() {
        return Err(invalid("due_on", "Pilih tanggal target milestone.").into());
    }
    if matches!((input.starts_on, input.due_on), (Some(start), Some(due)) if start > due) {
        return Err(invalid("due_on", "Tenggat harus pada atau setelah tanggal mulai.").into());
    }
    if let Some(id) = input.assignee_id {
        if !ProjectMember::query()
            .filter(ProjectMember::id.eq(id) & ProjectMember::project_id.eq(project.id))
            .exists()
            .await?
        {
            return Err(invalid("assignee_id", "Pilih PIC dari tim proyek ini.").into());
        }
    }
    if let Some(id) = input.depends_on_id {
        let links = ProjectTask::query()
            .filter(ProjectTask::project_id.eq(project.id))
            .get()
            .await?
            .into_iter()
            .map(|task| (task.id, task.depends_on_id))
            .collect::<HashMap<_, _>>();
        let mut link = Some(id);
        for _ in 0..=links.len() {
            let Some(id) = link else {
                return Ok(());
            };
            if editing == Some(id) {
                return Err(invalid("depends_on_id", "Ketergantungan membentuk siklus. Pilih item lain.").into());
            }
            link = *links
                .get(&id)
                .ok_or_else(|| invalid("depends_on_id", "Pilih item dari proyek ini."))?;
        }
        return Err(invalid("depends_on_id", "Ketergantungan membentuk siklus.").into());
    }
    Ok(())
}

async fn record_move(project: &Project, user: &User, title: &str, previous: &str, status: &str) -> laravel::Result<()> {
    project
        .record(
            user,
            "task_moved",
            title,
            Some(&format!("{} → {}", status_label(previous), status_label(status))),
        )
        .await
}

fn status_label(status: &str) -> &str {
    match status {
        "doing" => "Dikerjakan",
        "review" => "Review",
        "done" => "Selesai",
        _ => "Belum mulai",
    }
}

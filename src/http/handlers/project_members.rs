use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia;
use laravel::model::create;
use laravel::prelude::*;

use crate::models::{Project, ProjectMember, User};

#[laravel::input(fills = ProjectMember)]
#[validate(authenticated)]
pub struct MemberInput {
    #[validate(required, max_length(100))]
    name: String,
    #[validate(required, max_length(80))]
    role: String,
}

pub async fn store(
    project: Project,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<MemberInput>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        let member = create!(ProjectMember {
            project_id: current.id,
            ..input
        })
        .await?;
        current
            .record(&user, "member_added", &member.name, Some(&member.role))
            .await
    })
    .await?;
    inertia::flash("message", "Anggota ditambahkan.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn update(
    project: Project,
    mut project_member: ProjectMember,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<MemberInput>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    laravel::abort_unless(project_member.project_id == project.id, 404)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        project_member = ProjectMember::query()
            .filter(ProjectMember::id.eq(project_member.id) & ProjectMember::project_id.eq(current.id))
            .first()
            .await?
            .or_abort(404)?;
        project_member.update().fill(&input).await?;
        current
            .record(&user, "member_updated", &input.name, Some(&input.role))
            .await
    })
    .await?;
    inertia::flash("message", "Anggota diperbarui.")?;
    Ok(redirect!(super::projects::show, &project))
}

pub async fn destroy(
    project: Project,
    project_member: ProjectMember,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    authorize(&project, &user)?;
    laravel::abort_unless(project_member.project_id == project.id, 404)?;
    db::transaction(async |_| {
        let current = Project::lock(project.id).await?;
        current.require_open()?;
        if let Some(member) = ProjectMember::query()
            .filter(ProjectMember::id.eq(project_member.id) & ProjectMember::project_id.eq(current.id))
            .first()
            .await?
        {
            current.record(&user, "member_removed", &member.name, None).await?;
            member.delete().await?;
        }
        Ok(())
    })
    .await?;
    inertia::flash("message", "Anggota dihapus.")?;
    Ok(redirect!(super::projects::show, &project))
}

fn authorize(project: &Project, user: &User) -> laravel::Result<()> {
    project.require_owner(user)?;
    laravel::abort_unless(user.invoice_access("edit"), 403)
}
